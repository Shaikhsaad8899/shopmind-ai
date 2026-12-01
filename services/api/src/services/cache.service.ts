import { redisClient } from "../config/redis.js";
import { logger } from "../config/logger.js";

const CACHE_PREFIX = "shopmind:cache:";
const DEFAULT_TTL_SECONDS = 300;
const CACHE_COMMAND_TIMEOUT_MS = 1000;

const buildCacheKey = (key: string): string => {
  return `${CACHE_PREFIX}${key}`;
};

const withCacheTimeout = async <T>(
  operation: () => Promise<T>,
): Promise<T> => {
  let timeout: ReturnType<typeof setTimeout> | undefined;

  try {
    const deadline = new Promise<never>((_, reject) => {
      timeout = setTimeout(() => {
        reject(new Error("Redis cache command timed out"));
      }, CACHE_COMMAND_TIMEOUT_MS);
    });

    return await Promise.race([
      operation(),
      deadline,
    ]);
  } finally {
    clearTimeout(timeout);
  }
};

export const getCache = async <T>(
  key: string,
): Promise<T | null> => {
  if (!redisClient.isReady) {
    return null;
  }

  try {
    const value = await withCacheTimeout(() =>
      redisClient.get(buildCacheKey(key)),
    );

    return value === null
      ? null
      : (JSON.parse(value) as T);
  } catch (error) {
    logger.warn({ err: error }, "Cache read failed");

    return null;
  }
};

export const setCache = async <T>(
  key: string,
  value: T,
  ttlSeconds: number = DEFAULT_TTL_SECONDS,
): Promise<boolean> => {
  if (
    !Number.isSafeInteger(ttlSeconds) ||
    ttlSeconds <= 0
  ) {
    throw new RangeError(
      "Cache TTL must be a positive integer",
    );
  }

  if (!redisClient.isReady) {
    return false;
  }

  try {
    const serialized = JSON.stringify(value);

    if (serialized === undefined) {
      return false;
    }

    await withCacheTimeout(() =>
      redisClient.set(
        buildCacheKey(key),
        serialized,
        {
          expiration: {
            type: "EX",
            value: ttlSeconds,
          },
        },
      ),
    );

    return true;
  } catch (error) {
    logger.warn({ err: error }, "Cache write failed");

    return false;
  }
};

export const deleteCache = async (
  key: string,
): Promise<boolean> => {
  if (!redisClient.isReady) {
    return false;
  }

  try {
    await withCacheTimeout(() =>
      redisClient.del(buildCacheKey(key)),
    );

    return true;
  } catch (error) {
    logger.warn({ err: error }, "Cache deletion failed");

    return false;
  }
};

export const getCacheTTL = async (
  key: string,
): Promise<number | null> => {
  if (!redisClient.isReady) {
    return null;
  }

  try {
    return await withCacheTimeout(() =>
      redisClient.ttl(buildCacheKey(key)),
    );
  } catch (error) {
    logger.warn({ err: error }, "Cache TTL check failed");

    return null;
  }
};