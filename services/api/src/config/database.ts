import mongoose from "mongoose";
import { env } from "./env.js";
import { logger } from "./logger.js";
import { AuthSession, RefreshHistory } from "../models/auth-session.model.js";
import { User } from "../models/user.model.js";

export const connectDatabase = async (): Promise<void> => {
  await mongoose.connect(env.MONGODB_URI, {
    maxPoolSize: 10,
    minPoolSize: 0,
    serverSelectionTimeoutMS: 5000,
    autoIndex: env.NODE_ENV !== "production",
  });

  // Provision the uniqueness and expiration indexes before serving auth traffic.
  await Promise.all([User, AuthSession, RefreshHistory].map(async (model) => {
    await model.init();
    if (env.NODE_ENV === "production") await model.createIndexes();
  }));

  logger.info(
    {
      database: mongoose.connection.name,
    },
    "MongoDB connected successfully"
  );
};

export const disconnectDatabase = async (): Promise<void> => {
  await mongoose.disconnect();
  logger.info("MongoDB disconnected");
};

mongoose.connection.on("disconnected", () => {
  logger.warn("MongoDB disconnected");
});

mongoose.connection.on("reconnected", () => {
  logger.info("MongoDB reconnected");
});
