import argon2 from "argon2";
import { randomBytes } from "node:crypto";

import { authConfig } from "../config/auth.config";
import { passwordSchema } from "../validators/password.validator";

/** Validate a new password and return its encoded, independently salted hash. */
export async function hashPassword(password: unknown): Promise<string> {
  return hashCredential(passwordSchema.parse(password));
}

export function hashCredential(password: string): Promise<string> {
  return argon2.hash(password, {
    ...authConfig.password.argon2,
    type: argon2.argon2id,
  });
}

let dummyHash: Promise<string> | undefined;

export async function verifyPassword(password: string, hash?: string): Promise<boolean> {
  dummyHash ??= hashCredential(randomBytes(32).toString("hex")).catch((error) => {
    dummyHash = undefined;
    throw error;
  });
  const fallback = await dummyHash;
  const matches = await argon2.verify(hash ?? fallback, password);
  return hash !== undefined && matches;
}

export function passwordNeedsRehash(hash: string): boolean {
  return !hash.startsWith("$argon2id$") ||
    argon2.needsRehash(hash, authConfig.password.argon2) ||
    Buffer.from(hash.split("$").at(-1) ?? "", "base64").length !==
      authConfig.password.argon2.hashLength;
}
