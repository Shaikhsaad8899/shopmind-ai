
/**
 * Test environment configuration.
 *
 * Authentication secrets defined here are deterministic test fixtures.
 * Never use these values in development or production.
 */

process.env.NODE_ENV = "test";
process.env.PORT = "4000";

// Application origins
process.env.STOREFRONT_URL = "http://localhost:3000";
process.env.ADMIN_URL = "http://localhost:3001";

// Database configuration
process.env.MONGODB_URI =
  process.env.TEST_MONGODB_URI ??
  "mongodb://127.0.0.1:27017/shopmind_ai_test?replicaSet=rs0&directConnection=true";

// Redis configuration
process.env.REDIS_URL =
  process.env.TEST_REDIS_URL ?? "redis://127.0.0.1:6379/15";

// AI service configuration
process.env.AI_SERVICE_URL = "";
process.env.INTERNAL_API_KEY = "";
process.env.AI_SERVICE_TIMEOUT_MS = "3000";

// Test-only authentication secrets
process.env.AUTH_JWT_SECRET = "a".repeat(64);
process.env.AUTH_CSRF_SECRET = "b".repeat(64);
process.env.AUTH_RATE_LIMIT_SECRET = "c".repeat(64);

// JWT configuration
process.env.AUTH_JWT_ISSUER = "shopmind-ai-api";
process.env.AUTH_STOREFRONT_AUDIENCE = "shopmind-ai-storefront";
process.env.AUTH_ADMIN_AUDIENCE = "shopmind-ai-admin";

// Token and session lifetimes
process.env.AUTH_ACCESS_TOKEN_TTL_SECONDS = "900";
process.env.AUTH_CUSTOMER_SESSION_TTL_SECONDS = "604800";
process.env.AUTH_ADMIN_SESSION_TTL_SECONDS = "28800";

// Maximum concurrent sessions
process.env.AUTH_CUSTOMER_MAX_SESSIONS = "5";
process.env.AUTH_ADMIN_MAX_SESSIONS = "3";
