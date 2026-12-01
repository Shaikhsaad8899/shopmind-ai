
import "../setup.js";

import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test, before, after, afterEach } from "node:test";
import { setTimeout as delay } from "node:timers/promises";

import {
  redisClient,
  connectRedis,
  disconnectRedis,
  checkRedisHealth,
} from "../../src/config/redis.js";

import {
  getCache,
  setCache,
  deleteCache,
  getCacheTTL,
} from "../../src/services/cache.service.js";

const PREFIX = "shopmind:cache:";
const testKeys = new Set<string>();

const createTestKey = (): string => {
  const key = `integration:${randomUUID()}`;
  testKeys.add(key);
  return key;
};

const product = {
  id: "product-001",
  name: "Wireless Headphones",
  price: 2499,
  currency: "INR",
};

before(async () => {
  assert.equal(
    await connectRedis(),
    true,
    "Redis must be available for integration tests"
  );
});

afterEach(async () => {
  for (const key of testKeys) {
    await redisClient.del(`${PREFIX}${key}`);
  }

  testKeys.clear();
});

after(async () => {
  await disconnectRedis();
});

test("Redis health check returns healthy", async () => {
  assert.equal(await checkRedisHealth(), true);
});

test("cache stores and retrieves JSON data", async () => {
  const key = createTestKey();

  assert.equal(await setCache(key, product), true);

  assert.deepEqual(
    await getCache<typeof product>(key),
    product
  );
});

test("cache returns null for a missing key", async () => {
  const key = createTestKey();

  assert.equal(await getCache(key), null);
});

test("cache applies default TTL", async () => {
  const key = createTestKey();

  assert.equal(await setCache(key, product), true);

  const ttl = await getCacheTTL(key);

  assert.ok(ttl !== null && ttl > 0 && ttl <= 300);
});

test("cache applies custom TTL", async () => {
  const key = createTestKey();

  assert.equal(await setCache(key, product, 60), true);

  const ttl = await getCacheTTL(key);

  assert.ok(ttl !== null && ttl > 0 && ttl <= 60);
});

test("cache automatically expires", async () => {
  const key = createTestKey();

  assert.equal(await setCache(key, product, 1), true);

  await delay(1500);

  assert.equal(await getCache(key), null);
  assert.equal(await getCacheTTL(key), -2);
});

test("cache deletes an existing key", async () => {
  const key = createTestKey();

  assert.equal(await setCache(key, product), true);
  assert.equal(await deleteCache(key), true);
  assert.equal(await getCache(key), null);
  assert.equal(await getCacheTTL(key), -2);
});

test("cache deletion is idempotent", async () => {
  const key = createTestKey();

  assert.equal(await deleteCache(key), true);
  assert.equal(await deleteCache(key), true);
});

test("cache overwrites existing data", async () => {
  const key = createTestKey();

  const updatedProduct = {
    ...product,
    price: 1999,
  };

  assert.equal(await setCache(key, product), true);
  assert.equal(await setCache(key, updatedProduct), true);

  assert.deepEqual(
    await getCache(key),
    updatedProduct
  );
});

test("cache handles malformed JSON from Redis", async () => {
  const key = createTestKey();

  await redisClient.set(
    `${PREFIX}${key}`,
    "invalid-json"
  );

  assert.equal(await getCache(key), null);
});

test("cache uses the correct Redis key namespace", async () => {
  const key = createTestKey();

  assert.equal(await setCache(key, product), true);

  const rawValue = await redisClient.get(
    `${PREFIX}${key}`
  );

  assert.equal(rawValue, JSON.stringify(product));
});
