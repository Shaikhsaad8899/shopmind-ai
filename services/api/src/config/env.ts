
import "dotenv/config";
import { z } from "zod";

const authSecretSchema = z
  .string()
  .regex(/^[a-f0-9]{64}$/, "Use a 64-character hexadecimal secret");

const envSchema = z
  .object({
    NODE_ENV: z
      .enum(["development", "production", "test"])
      .default("development"),

    PORT: z.coerce.number().int().min(1).max(65535).default(4000),

    STOREFRONT_URL: z.string().url(),

    ADMIN_URL: z.string().url(),

    MONGODB_URI: z.string().min(1),

    REDIS_URL: z.url({
      protocol: /^rediss?$/,
    }),

    // AI service configuration
    AI_SERVICE_URL: z.preprocess(
      (value) => (value === "" ? undefined : value),
      z
        .url({ protocol: /^https?$/ })
        .refine((value) => {
          const url = new URL(value);

          return (
            !url.username &&
            !url.password &&
            url.pathname === "/" &&
            !url.search &&
            !url.hash
          );
        }, "Use an HTTP(S) origin without credentials, a path, query, or fragment")
        .optional(),
    ),

    INTERNAL_API_KEY: z.preprocess(
      (value) => (value === "" ? undefined : value),
      z
        .string()
        .min(64)
        .regex(/^[!-~]+$/, "Use visible ASCII characters")
        .optional(),
    ),

    AI_SERVICE_TIMEOUT_MS: z.coerce
      .number()
      .int()
      .min(1)
      .max(30000)
      .default(3000),

    // Authentication secrets
    AUTH_JWT_SECRET: authSecretSchema,

    AUTH_CSRF_SECRET: authSecretSchema,

    AUTH_RATE_LIMIT_SECRET: authSecretSchema,

    // JWT configuration
    AUTH_JWT_ISSUER: z.string().trim().min(1),

    AUTH_STOREFRONT_AUDIENCE: z.string().trim().min(1),

    AUTH_ADMIN_AUDIENCE: z.string().trim().min(1),

    // Token and session lifetimes
    AUTH_ACCESS_TOKEN_TTL_SECONDS: z.coerce
      .number()
      .int()
      .min(60)
      .max(900),

    AUTH_CUSTOMER_SESSION_TTL_SECONDS: z.coerce
      .number()
      .int()
      .positive()
      .max(604800),

    AUTH_ADMIN_SESSION_TTL_SECONDS: z.coerce
      .number()
      .int()
      .positive()
      .max(28800),

    // Maximum concurrent sessions
    AUTH_CUSTOMER_MAX_SESSIONS: z.coerce
      .number()
      .int()
      .min(1)
      .max(5),

    AUTH_ADMIN_MAX_SESSIONS: z.coerce
      .number()
      .int()
      .min(1)
      .max(3),
  })
  .refine(
    (config) =>
      Boolean(config.AI_SERVICE_URL) === Boolean(config.INTERNAL_API_KEY),
    {
      path: ["AI_SERVICE_URL"],
      message: "Configure AI_SERVICE_URL and INTERNAL_API_KEY together",
    },
  )
  .superRefine((config, ctx) => {
    // Authentication secrets must be independent.
    const secrets = [
      config.AUTH_JWT_SECRET,
      config.AUTH_CSRF_SECRET,
      config.AUTH_RATE_LIMIT_SECRET,
    ];

    if (new Set(secrets).size !== secrets.length) {
      ctx.addIssue({
        code: "custom",
        path: ["AUTH_JWT_SECRET"],
        message: "Authentication secrets must be different",
      });
    }

    // Storefront and admin tokens must have separate audiences.
    if (
      config.AUTH_STOREFRONT_AUDIENCE === config.AUTH_ADMIN_AUDIENCE
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["AUTH_ADMIN_AUDIENCE"],
        message: "Storefront and admin audiences must be different",
      });
    }

    // Customer sessions must outlive access tokens.
    if (
      config.AUTH_CUSTOMER_SESSION_TTL_SECONDS <=
      config.AUTH_ACCESS_TOKEN_TTL_SECONDS
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["AUTH_CUSTOMER_SESSION_TTL_SECONDS"],
        message: "Customer session lifetime must exceed access token lifetime",
      });
    }

    // Admin sessions must outlive access tokens.
    if (
      config.AUTH_ADMIN_SESSION_TTL_SECONDS <=
      config.AUTH_ACCESS_TOKEN_TTL_SECONDS
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["AUTH_ADMIN_SESSION_TTL_SECONDS"],
        message: "Admin session lifetime must exceed access token lifetime",
      });
    }

    // Admin sessions must not exceed customer session lifetime.
    if (
      config.AUTH_ADMIN_SESSION_TTL_SECONDS >
      config.AUTH_CUSTOMER_SESSION_TTL_SECONDS
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["AUTH_ADMIN_SESSION_TTL_SECONDS"],
        message: "Admin session lifetime must not exceed customer session lifetime",
      });
    }

    // Admin session limits must not exceed customer session limits.
    if (
      config.AUTH_ADMIN_MAX_SESSIONS >
      config.AUTH_CUSTOMER_MAX_SESSIONS
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["AUTH_ADMIN_MAX_SESSIONS"],
        message: "Admin session limit must not exceed customer session limit",
      });
    }
  });

const result = envSchema.safeParse(process.env);

if (!result.success) {
  console.error(
    "Invalid environment configuration:",
    result.error.issues.map(({ path, message }) => ({
      path,
      message,
    })),
  );

  process.exit(1);
}

export const env = result.data;
