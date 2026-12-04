import { env } from "./env";

import {
  AUTH_CLIENT_TYPES,
  AUTH_JWT_ALGORITHM,
  AUTH_COOKIE_NAMES,
  AUTH_COOKIE_PATHS,
  AUTH_COOKIE_SAME_SITE,
  AUTH_PASSWORD_POLICY,
  AUTH_ARGON2_OPTIONS,
  AUTH_CRYPTO,
  AUTH_HEADERS,
  AUTH_RATE_LIMITS,
  AUTH_REDIS_PREFIXES,
} from "../constants/auth.constants";

/**
 * Centralized authentication configuration.
 *
 * Environment variables are validated before this module is loaded.
 * Secret values must never be logged or returned in API responses.
 */

export const authConfig = {
  jwt: {
    algorithm: AUTH_JWT_ALGORITHM,
    issuer: env.AUTH_JWT_ISSUER,
    accessTokenTtlSeconds: env.AUTH_ACCESS_TOKEN_TTL_SECONDS,
  },

  clients: {
    [AUTH_CLIENT_TYPES.STOREFRONT]: {
      audience: env.AUTH_STOREFRONT_AUDIENCE,
      origin: env.STOREFRONT_URL,
      sessionTtlSeconds: env.AUTH_CUSTOMER_SESSION_TTL_SECONDS,
      maxSessions: env.AUTH_CUSTOMER_MAX_SESSIONS,
      cookies: AUTH_COOKIE_NAMES.STOREFRONT,
    },

    [AUTH_CLIENT_TYPES.ADMIN]: {
      audience: env.AUTH_ADMIN_AUDIENCE,
      origin: env.ADMIN_URL,
      sessionTtlSeconds: env.AUTH_ADMIN_SESSION_TTL_SECONDS,
      maxSessions: env.AUTH_ADMIN_MAX_SESSIONS,
      cookies: AUTH_COOKIE_NAMES.ADMIN,
    },
  },

  cookies: {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: AUTH_COOKIE_SAME_SITE,

    paths: {
      access: AUTH_COOKIE_PATHS.ACCESS,
      refresh: AUTH_COOKIE_PATHS.REFRESH,
    },
  },

  password: {
    minLength: AUTH_PASSWORD_POLICY.MIN_LENGTH,
    maxLength: AUTH_PASSWORD_POLICY.MAX_LENGTH,

    argon2: {
      memoryCost: AUTH_ARGON2_OPTIONS.MEMORY_COST,
      timeCost: AUTH_ARGON2_OPTIONS.TIME_COST,
      parallelism: AUTH_ARGON2_OPTIONS.PARALLELISM,
      hashLength: AUTH_ARGON2_OPTIONS.HASH_LENGTH,
    },
  },

  crypto: {
    refreshTokenBytes: AUTH_CRYPTO.REFRESH_TOKEN_BYTES,
    secretBytes: AUTH_CRYPTO.SECRET_BYTES,
    hashAlgorithm: AUTH_CRYPTO.HASH_ALGORITHM,
    tokenEncoding: AUTH_CRYPTO.TOKEN_ENCODING,
  },

  csrf: {
    headerName: AUTH_HEADERS.CSRF_TOKEN,
    allowedOrigins: [env.STOREFRONT_URL, env.ADMIN_URL],
  },

  rateLimits: AUTH_RATE_LIMITS,

  redis: {
    prefixes: AUTH_REDIS_PREFIXES,
  },
} as const;

/**
 * Return independent copies of the decoded authentication secrets.
 *
 * Keeping secrets outside authConfig reduces the risk of accidental
 * exposure when inspecting non-secret configuration.
 */

export function getJwtSecret(): Buffer {
  return Buffer.from(env.AUTH_JWT_SECRET, "hex");
}

export function getCsrfSecret(): Buffer {
  return Buffer.from(env.AUTH_CSRF_SECRET, "hex");
}

export function getRateLimitSecret(): Buffer {
  return Buffer.from(env.AUTH_RATE_LIMIT_SECRET, "hex");
}
