process.env.NODE_ENV = "test";
process.env.PORT = "4000";

process.env.STOREFRONT_URL = "http://localhost:3000";
process.env.ADMIN_URL = "http://localhost:3001";

process.env.MONGODB_URI =
  process.env.TEST_MONGODB_URI ??
  "mongodb://127.0.0.1:27017/shopmind_ai_test?replicaSet=rs0&directConnection=true";

process.env.REDIS_URL =
  process.env.TEST_REDIS_URL ?? "redis://127.0.0.1:6379/15";

process.env.AI_SERVICE_URL = "";
process.env.INTERNAL_API_KEY = "";
