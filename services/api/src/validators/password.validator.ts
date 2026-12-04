import { z } from "zod";

import { AUTH_PASSWORD_POLICY } from "../constants/auth.constants";

/** Validates new passwords by Unicode code-point length and preserves the input. */
export const passwordSchema = z.string()
  .refine((password) => !/[\uD800-\uDFFF]/u.test(password), "Password must contain valid Unicode")
  .superRefine((password, context) => {
    const length = Array.from(password).length;
    const { MIN_LENGTH, MAX_LENGTH } = AUTH_PASSWORD_POLICY;

    if (length < MIN_LENGTH) {
      context.addIssue({
        code: "custom",
        message: `Password must contain at least ${MIN_LENGTH} characters`,
      });
    }

    if (length > MAX_LENGTH) {
      context.addIssue({
        code: "custom",
        message: `Password must not exceed ${MAX_LENGTH} characters`,
      });
    }
  });

export function isValidPassword(password: unknown): password is string {
  return passwordSchema.safeParse(password).success;
}
