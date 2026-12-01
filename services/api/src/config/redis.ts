import { createClient } from "redis";
import { env } from "./env.js";
import { logger } from "./logger.js";
const REDIS_RECOVERY_INTERVAL_MS = 5000;

let recoveryTimer: ReturnType<typeof setInterval> | undefined;
let connectionPromise: Promise<boolean> | undefined;
let stoppingRedis = false;
export const redisClient = createClient({
  url: env.REDIS_URL,

  socket: {
    connectTimeout: 5000,

    reconnectStrategy: (retries) => {
      if (retries >= 5) {
        return new Error("Redis reconnection limit reached");
      }

      return Math.min(100 * 2 ** retries, 3000);
    },
  },

  disableOfflineQueue: true,
});

redisClient.on("error", (error) => {
  logger.error({ err: error }, "Redis client error");
});

redisClient.on("ready", () => {
  logger.info("Redis client ready");
});

redisClient.on("reconnecting", () => {
  logger.warn("Redis reconnecting");
});

redisClient.on("end", () => {
  logger.info("Redis connection closed");
});

export const connectRedis = async (): Promise<boolean> => {
  if (stoppingRedis) {
    return false;
  }

  if (redisClient.isReady) {
    return true;
  }

  if (connectionPromise) {
    return connectionPromise;
  }

  if (redisClient.isOpen) {
    return false;
  }

  connectionPromise = (async (): Promise<boolean> => {
    try {
      await redisClient.connect();

      return redisClient.isReady;
    } catch (error) {
      if (!stoppingRedis) {
        logger.warn(
          { err: error },
          "Redis connection failed; continuing without cache",
        );
      }

      return false;
    }
  })();

  try {
    return await connectionPromise;
  } finally {
    connectionPromise = undefined;
  }
};

export const startRedisRecovery = (): void => {
  if (recoveryTimer || stoppingRedis) {
    return;
  }

  void connectRedis();

  recoveryTimer = setInterval(() => {
    if (!stoppingRedis && !redisClient.isOpen && !connectionPromise) {
      logger.info("Attempting background Redis recovery");

      void connectRedis();
    }
  }, REDIS_RECOVERY_INTERVAL_MS);

  recoveryTimer.unref();
};

export const stopRedisRecovery = (): void => {
  stoppingRedis = true;

  if (recoveryTimer) {
    clearInterval(recoveryTimer);
    recoveryTimer = undefined;
  }
};

export const disconnectRedis = async (): Promise<void> => {
  stopRedisRecovery();

  if (!redisClient.isOpen) {
    return;
  }

  try {
    if (redisClient.isReady) {
      await redisClient.close();
    } else {
      redisClient.destroy();
    }

    logger.info("Redis disconnected successfully");
  } catch (error) {
    logger.error({ err: error }, "Redis disconnection failed");

    if (redisClient.isOpen) {
      redisClient.destroy();
    }

    throw error;
  }
};

export const checkRedisHealth = async (): Promise<boolean> => {
  if (!redisClient.isReady) {
    return false;
  }

  const controller = new AbortController();

  let timeout: ReturnType<typeof setTimeout> | undefined;

  try {
    const deadline = new Promise<boolean>((resolve) => {
      timeout = setTimeout(() => {
        controller.abort();
        resolve(false);
      }, 2000);
    });

    const healthCheck = redisClient
      .withCommandOptions({
        abortSignal: controller.signal,
      })
      .ping()
      .then((response) => response === "PONG");

    return await Promise.race([healthCheck, deadline]);
  } catch {
    return false;
  } finally {
    clearTimeout(timeout);
  }
};
