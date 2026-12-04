import "../setup";
import assert from "node:assert/strict";
import { test } from "node:test";
import argon2 from "argon2";
import { hashPassword, passwordNeedsRehash, verifyPassword } from "../../src/services/password.service";
import { newRefreshToken, readAccessToken, refreshDigest, sessionCsrfToken, signAccessToken, validCsrfToken } from "../../src/services/token.service";

test("password hashing preserves Unicode and spaces, validates input, and uses random salts", async () => {
  const password = "  A Unicode 🔐 password  ";
  const hash = await hashPassword(password);
  assert.match(hash, /^\$argon2id\$v=19\$m=65536,t=3,p=1\$/);
  assert.notEqual(hash.split("$")[4], (await hashPassword(password)).split("$")[4]);
  assert.equal(await verifyPassword(password, hash), true);
  assert.equal(await verifyPassword(password.trim(), hash), false);
  assert.equal(await verifyPassword(password), false);
  assert.equal(passwordNeedsRehash(hash), false);
  const older = await argon2.hash("short legacy", { memoryCost: 1024, timeCost: 2, parallelism: 1 });
  assert.equal(await verifyPassword("short legacy", older), true);
  assert.equal(passwordNeedsRehash(older), true);
  await assert.rejects(hashPassword("short legacy"));
  await assert.rejects(hashPassword("a".repeat(15) + String.fromCharCode(0xd800)));
});

test("access tokens and CSRF tokens are bound to their intended client and session", async () => {
  const userId = "a".repeat(24);
  const sessionId = "b".repeat(24);
  const token = await signAccessToken("STOREFRONT", userId, sessionId);
  assert.deepEqual(await readAccessToken("STOREFRONT", token), { userId, sessionId });
  await assert.rejects(readAccessToken("ADMIN", token));
  await assert.rejects(readAccessToken("STOREFRONT", token + "x"));
  const csrf = sessionCsrfToken("STOREFRONT", sessionId);
  assert.equal(validCsrfToken("STOREFRONT", sessionId, csrf), true);
  assert.equal(validCsrfToken("ADMIN", sessionId, csrf), false);
  assert.equal(validCsrfToken("STOREFRONT", userId, csrf), false);

  const refresh = newRefreshToken();
  assert.match(refresh, /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(refresh, newRefreshToken());
  assert.match(refreshDigest(refresh), /^[a-f0-9]{64}$/);
});
