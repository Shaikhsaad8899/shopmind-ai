import "../setup.js";

import assert from "node:assert/strict";
import { test, mock, afterEach } from "node:test";

import { redisClient } from "../../src/config/redis.js";

import {
  getCache,
  setCache,
  deleteCache,
  getCacheTTL,
} from "../../src/services/cache.service.js";

const PREFIX = "shopmind:cache:";

const product = {
  id: "product-001",
  name: "Wireless Headphones",
  price: 2499,
};

const mockRedisReady = (ready: boolean): void => {
  mock.getter(redisClient, "isReady", () => ready);
};

afterEach(() => {
  mock.restoreAll();
});

test("getCache returns cached JSON data", async () => {
  mockRedisReady(true);

  const get = mock.method(redisClient, "get", async () =>
    JSON.stringify(product),
  );

  const result = await getCache<typeof product>("product:001");

  assert.deepEqual(result, product);
  assert.equal(get.mock.callCount(), 1);
  assert.deepEqual(get.mock.calls[0].arguments, [`${PREFIX}product:001`]);
});

test("getCache returns null for a cache miss", async () => {
  mockRedisReady(true);

  mock.method(redisClient, "get", async () => null);

  assert.equal(await getCache("missing"), null);
});

test("getCache handles malformed JSON", async () => {
  mockRedisReady(true);

  mock.method(redisClient, "get", async () => "invalid-json");

  assert.equal(await getCache("invalid"), null);
});

test("setCache stores JSON with default TTL", async () => {
  mockRedisReady(true);

  const set = mock.method(redisClient, "set", async () => "OK");

  assert.equal(await setCache("product:001", product), true);

  assert.deepEqual(set.mock.calls[0].arguments, [
    `${PREFIX}product:001`,
    JSON.stringify(product),
    {
      expiration: {
        type: "EX",
        value: 300,
      },
    },
  ]);
});

test("setCache supports custom TTL", async () => {
  mockRedisReady(true);

  const set = mock.method(redisClient, "set", async () => "OK");

  assert.equal(await setCache("product:001", product, 600), true);

  assert.deepEqual(set.mock.calls[0].arguments, [
    `${PREFIX}product:001`,
    JSON.stringify(product),
    {
      expiration: {
        type: "EX",
        value: 600,
      },
    },
  ]);
});

test("setCache rejects invalid TTL values", async () => {
  mockRedisReady(true);

  for (const ttl of [0, -1, 1.5, NaN, Infinity]) {
    await assert.rejects(
      () => setCache("product:001", product, ttl),
      RangeError,
    );
  }
});

test("setCache handles undefined values", async () => {
  mockRedisReady(true);

  const set = mock.method(redisClient, "set", async () => "OK");

  assert.equal(await setCache("invalid", undefined), false);
  assert.equal(set.mock.callCount(), 0);
});

test("setCache handles circular JSON objects", async () => {
  mockRedisReady(true);

  const circular: Record<string, unknown> = {};
  circular.self = circular;

  assert.equal(await setCache("circular", circular), false);
});

test("deleteCache removes a namespaced key", async () => {
  mockRedisReady(true);

  const del = mock.method(redisClient, "del", async () => 1);

  assert.equal(await deleteCache("product:001"), true);

  assert.deepEqual(del.mock.calls[0].arguments, [`${PREFIX}product:001`]);
});

test("deleteCache succeeds when key is already missing", async () => {
  mockRedisReady(true);

  mock.method(redisClient, "del", async () => 0);

  assert.equal(await deleteCache("missing"), true);
});

test("getCacheTTL returns remaining expiration", async () => {
  mockRedisReady(true);

  mock.method(redisClient, "ttl", async () => 120);

  assert.equal(await getCacheTTL("product:001"), 120);
});

test("cache operations fail safely when Redis is unavailable", async () => {
  mockRedisReady(false);

  assert.equal(await getCache("product:001"), null);
  assert.equal(await setCache("product:001", product), false);
  assert.equal(await deleteCache("product:001"), false);
  assert.equal(await getCacheTTL("product:001"), null);
});

test("cache operations handle Redis command failures", async () => {
  mockRedisReady(true);

  const fail = async (): Promise<never> => {
    throw new Error("Simulated Redis failure");
  };

  mock.method(redisClient, "get", fail);
  mock.method(redisClient, "set", fail);
  mock.method(redisClient, "del", fail);
  mock.method(redisClient, "ttl", fail);

  assert.equal(await getCache("product:001"), null);
  assert.equal(await setCache("product:001", product), false);
  assert.equal(await deleteCache("product:001"), false);
  assert.equal(await getCacheTTL("product:001"), null);
});

test("getCache returns null when Redis command times out", async () => {
  mockRedisReady(true);

  mock.method(redisClient, "get", () => new Promise<string | null>(() => {}));

  assert.equal(await getCache("timeout-read"), null);
});

test("setCache returns false when Redis command times out", async () => {
  mockRedisReady(true);

  mock.method(redisClient, "set", () => new Promise<string>(() => {}));

  assert.equal(await setCache("timeout-write", product), false);
});

test("deleteCache returns false when Redis command times out", async () => {
  mockRedisReady(true);

  mock.method(redisClient, "del", () => new Promise<number>(() => {}));

  assert.equal(await deleteCache("timeout-delete"), false);
});

test("getCacheTTL returns null when Redis command times out", async () => {
  mockRedisReady(true);

  mock.method(redisClient, "ttl", () => new Promise<number>(() => {}));

  assert.equal(await getCacheTTL("timeout-ttl"), null);
});
