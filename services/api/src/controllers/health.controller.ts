import { randomUUID } from "node:crypto";
import type { Request, Response } from "express";
import mongoose from "mongoose";
import { checkAiService } from "../services/ai.service.js";
import { checkRedisHealth } from "../config/redis.js";
export const getHealth = (req: Request, res: Response): void => {
  res.status(200).json({
    success: true,
    message: "ShopMind AI Backend is running",
    service: "shopmind-api",
    status: "healthy",
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  });
};

export const getReadiness = async (
  req: Request,
  res: Response,
): Promise<void> => {
  let databaseReady = false;

  try {
    if (mongoose.connection.readyState === 1 && mongoose.connection.db) {
      await mongoose.connection.db.admin().ping();
      databaseReady = true;
    }
  } catch {
    databaseReady = false;
  }

  const redisReady = await checkRedisHealth();

  const status = !databaseReady
    ? "unavailable"
    : !redisReady
      ? "degraded"
      : "ready";

  res.set("Cache-Control", "no-store");

  res.status(databaseReady ? 200 : 503).json({
    success: databaseReady,
    status,
    dependencies: {
      mongodb: databaseReady ? "connected" : "unavailable",
      redis: redisReady ? "connected" : "unavailable",
    },
    timestamp: new Date().toISOString(),
  });
};

export const getAiHealth = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const requestId = randomUUID();
  const status = await checkAiService(requestId);
  if (status === "timeout" || status === "unavailable") {
    req.log.warn({ requestId, status }, "AI service health check failed");
  }

  const statusCode = {
    healthy: 200,
    disabled: 503,
    timeout: 504,
    unavailable: 502,
  }[status];

  res.set("X-Request-ID", requestId).set("Cache-Control", "no-store");
  res
    .status(statusCode)
    .json({ success: status === "healthy", status, requestId });
};
