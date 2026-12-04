
/**
 * Authentication and authorization constants.
 *
 * Environment-dependent values are managed in auth.config.ts.
 * Static authentication policies are defined here.
 */

export const AUTH_CLIENT_TYPES = {
  STOREFRONT: "STOREFRONT",
  ADMIN: "ADMIN",
} as const;

export const AUTH_TOKEN_TYPES = {
  ACCESS: "ACCESS",
  REFRESH: "REFRESH",
} as const;

export const AUTH_JWT_ALGORITHM = "HS256" as const;

export const AUTH_COOKIE_NAMES = {
  STOREFRONT: {
    ACCESS: "sm_store_access",
    REFRESH: "sm_store_refresh",
  },
  ADMIN: {
    ACCESS: "sm_admin_access",
    REFRESH: "sm_admin_refresh",
  },
} as const;

export const AUTH_COOKIE_PATHS = {
  ACCESS: "/api/v1",
  REFRESH: "/api/v1/auth",
} as const;

export const AUTH_COOKIE_SAME_SITE = "lax" as const;

export const AUTH_HEADERS = {
  CLIENT_TYPE: "x-client-type",
  CSRF_TOKEN: "x-csrf-token",
} as const;

export const AUTH_PASSWORD_POLICY = {
  MIN_LENGTH: 15,
  MAX_LENGTH: 128,
} as const;

export const AUTH_ARGON2_OPTIONS = {
  MEMORY_COST: 65536,
  TIME_COST: 3,
  PARALLELISM: 1,
  HASH_LENGTH: 32,
} as const;

export const AUTH_CRYPTO = {
  REFRESH_TOKEN_BYTES: 32,
  SECRET_BYTES: 32,
  HASH_ALGORITHM: "sha256",
  TOKEN_ENCODING: "hex",
} as const;

export const AUTH_SESSION_REVOKE_REASONS = {
  LOGOUT: "LOGOUT",
  LOGOUT_ALL: "LOGOUT_ALL",
  SESSION_LIMIT_EXCEEDED: "SESSION_LIMIT_EXCEEDED",
  TOKEN_REUSE_DETECTED: "TOKEN_REUSE_DETECTED",
  PASSWORD_CHANGED: "PASSWORD_CHANGED",
  ACCOUNT_SUSPENDED: "ACCOUNT_SUSPENDED",
  ACCOUNT_DEACTIVATED: "ACCOUNT_DEACTIVATED",
  ROLE_CHANGED: "ROLE_CHANGED",
  MANUAL_REVOCATION: "MANUAL_REVOCATION",
} as const;

export const AUTH_ERROR_CODES = {
  VALIDATION_ERROR: "VALIDATION_ERROR",
  INVALID_CREDENTIALS: "INVALID_CREDENTIALS",
  UNAUTHENTICATED: "UNAUTHENTICATED",
  TOKEN_EXPIRED: "TOKEN_EXPIRED",
  SESSION_INVALID: "SESSION_INVALID",
  FORBIDDEN: "FORBIDDEN",
  CSRF_INVALID: "CSRF_INVALID",
  SESSION_NOT_FOUND: "SESSION_NOT_FOUND",
  EMAIL_ALREADY_EXISTS: "EMAIL_ALREADY_EXISTS",
  RATE_LIMIT_EXCEEDED: "RATE_LIMIT_EXCEEDED",
  INTERNAL_SERVER_ERROR: "INTERNAL_SERVER_ERROR",
  SERVICE_UNAVAILABLE: "SERVICE_UNAVAILABLE",
} as const;

export const AUTH_REDIS_PREFIXES = {
  RATE_LIMIT: "shopmind:security:rate-limit:",
  LOGIN_ATTEMPTS: "shopmind:security:login-attempts:",
} as const;

export const AUTH_RATE_LIMITS = {
  GLOBAL: {
    WINDOW_MS: 15 * 60 * 1000,
    MAX_REQUESTS: 100,
  },
  REGISTER: {
    WINDOW_MS: 60 * 60 * 1000,
    MAX_REQUESTS: 5,
  },
  CUSTOMER_LOGIN: {
    WINDOW_MS: 15 * 60 * 1000,
    MAX_REQUESTS: 10,
  },
  ADMIN_LOGIN: {
    WINDOW_MS: 15 * 60 * 1000,
    MAX_REQUESTS: 5,
  },
  FAILED_LOGIN_ATTEMPTS: {
    WINDOW_MS: 15 * 60 * 1000,
    MAX_REQUESTS: 5,
  },
  REFRESH: {
    WINDOW_MS: 15 * 60 * 1000,
    MAX_REQUESTS: 30,
  },
  LOGOUT: {
    WINDOW_MS: 15 * 60 * 1000,
    MAX_REQUESTS: 20,
  },
} as const;
