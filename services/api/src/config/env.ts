import "dotenv/config";
import { z } from "zod";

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
  })
  .refine(
    (config) =>
      Boolean(config.AI_SERVICE_URL) === Boolean(config.INTERNAL_API_KEY),
    {
      path: ["AI_SERVICE_URL"],
      message: "Configure AI_SERVICE_URL and INTERNAL_API_KEY together",
    },
  );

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
