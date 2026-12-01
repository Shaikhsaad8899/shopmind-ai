
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";

import {
  connectRedis,
  disconnectRedis,
} from "../src/config/redis.js";

import {
  getCache,
  setCache,
  deleteCache,
  getCacheTTL,
} from "../src/services/cache.service.js";

const run = async (): Promise<void> => {
  const key = `test:${randomUUID()}`;

  const product = {
    id: "product-001",
    name: "Wireless Headphones",
    price: 2499,
    currency: "INR",
  };

  try {
    assert.equal(await connectRedis(), true);
    console.log("PASS: Redis connection");

    assert.equal(await getCache(key), null);
    console.log("PASS: Cache miss");

    assert.equal(await setCache(key, product, 60), true);
    console.log("PASS: SET operation");

    const cachedProduct = await getCache<typeof product>(key);

    assert.deepEqual(cachedProduct, product);
    console.log("PASS: GET operation");

    const ttl = await getCacheTTL(key);

    assert.ok(ttl !== null && ttl > 0 && ttl <= 60);
    console.log("PASS: TTL operation", ttl);

    assert.equal(await deleteCache(key), true);
    assert.equal(await getCache(key), null);
    assert.equal(await getCacheTTL(key), -2);
    console.log("PASS: DEL operation");

    assert.equal(await setCache(key, product, 2), true);

    await delay(2500);

    assert.equal(await getCache(key), null);
    assert.equal(await getCacheTTL(key), -2);
    console.log("PASS: Automatic expiration");

    await assert.rejects(
      () => setCache(key, product, 0),
      RangeError
    );
    console.log("PASS: Invalid TTL validation");

    console.log("All Redis cache smoke tests passed");
  } finally {
    await deleteCache(key);
    await disconnectRedis();
  }
};

run().catch((error) => {
  console.error("Redis cache smoke test failed", error);
  process.exitCode = 1;
});
