
import "../setup";

import assert from "node:assert/strict";
import { test } from "node:test";
import { spawnSync } from "node:child_process";

import { env } from "../../src/config/env";

import {
  authConfig,
  getJwtSecret,
  getCsrfSecret,
  getRateLimitSecret,
} from "../../src/config/auth.config";

function runConfiguration(
  overrides: Record<string, string>,
  script = 'require("./src/config/env.ts")',
) {
  return spawnSync(
    process.execPath,
    ["--import", "tsx", "-e", script],
    {
      cwd: process.cwd(),
      env: {
        ...process.env,
        ...overrides,
      },
      encoding: "utf8",
      timeout: 15000,
    },
  );
}

function expectInvalidConfiguration(
  overrides: Record<string, string>,
  expectedField: string,
): void {
  const result = runConfiguration(overrides);

  assert.ifError(result.error);
  assert.equal(result.status, 1);

  assert.ok(
    result.stderr.includes("Invalid environment configuration"),
  );

  assert.ok(
    result.stderr.includes(expectedField),
    `Expected validation error for ${expectedField}`,
  );

  // Validation errors must not expose authentication secrets.
  const output = result.stdout + result.stderr;

  for (const secret of [
    env.AUTH_JWT_SECRET,
    env.AUTH_CSRF_SECRET,
    env.AUTH_RATE_LIMIT_SECRET,
  ]) {
    assert.ok(
      !output.includes(secret),
      "Authentication secret exposed in validation output",
    );
  }
}

// Valid configuration tests

test("authentication configuration uses the test environment", () => {
  assert.equal(env.NODE_ENV, "test");
});

test("JWT configuration uses HS256 and a 15-minute access token", () => {
  assert.equal(authConfig.jwt.algorithm, "HS256");
  assert.equal(authConfig.jwt.issuer, "shopmind-ai-api");
  assert.equal(authConfig.jwt.accessTokenTtlSeconds, 900);
});

test("storefront and admin use separate JWT audiences", () => {
  assert.notEqual(
    authConfig.clients.STOREFRONT.audience,
    authConfig.clients.ADMIN.audience,
  );
});

test("storefront uses the configured customer session policy", () => {
  assert.equal(
    authConfig.clients.STOREFRONT.sessionTtlSeconds,
    604800,
  );

  assert.equal(
    authConfig.clients.STOREFRONT.maxSessions,
    5,
  );
});

test("admin uses the configured admin session policy", () => {
  assert.equal(
    authConfig.clients.ADMIN.sessionTtlSeconds,
    28800,
  );

  assert.equal(
    authConfig.clients.ADMIN.maxSessions,
    3,
  );
});

test("authentication cookies have unique names", () => {
  const names = [
    authConfig.clients.STOREFRONT.cookies.ACCESS,
    authConfig.clients.STOREFRONT.cookies.REFRESH,
    authConfig.clients.ADMIN.cookies.ACCESS,
    authConfig.clients.ADMIN.cookies.REFRESH,
  ];

  assert.equal(new Set(names).size, 4);
});

test("authentication cookies use the configured security policy", () => {
  assert.equal(authConfig.cookies.httpOnly, true);
  assert.equal(authConfig.cookies.secure, false);
  assert.equal(authConfig.cookies.sameSite, "lax");

  assert.equal(authConfig.cookies.paths.access, "/api/v1");
  assert.equal(authConfig.cookies.paths.refresh, "/api/v1/auth");
});

test("production enables secure authentication cookies", () => {
  const result = runConfiguration(
    {
      NODE_ENV: "production",
    },
    `
      const assert = require("node:assert/strict");
      const { authConfig } = require("./src/config/auth.config.ts");

      assert.equal(authConfig.cookies.secure, true);
      assert.equal(authConfig.cookies.httpOnly, true);
    `,
  );

  assert.ifError(result.error);
  assert.equal(result.status, 0);
});

test("authentication secrets decode to independent 32-byte buffers", () => {
  const secrets = [
    getJwtSecret(),
    getCsrfSecret(),
    getRateLimitSecret(),
  ];

  for (const secret of secrets) {
    assert.ok(Buffer.isBuffer(secret));
    assert.equal(secret.length, 32);
  }

  assert.ok(!secrets[0].equals(secrets[1]));
  assert.ok(!secrets[0].equals(secrets[2]));
  assert.ok(!secrets[1].equals(secrets[2]));
});

test("secret getters return independent buffer copies", () => {
  for (const getter of [
    getJwtSecret,
    getCsrfSecret,
    getRateLimitSecret,
  ]) {
    const original = getter();
    const copy = getter();

    copy.fill(0);

    assert.ok(getter().equals(original));
  }
});

test("public configuration object does not contain authentication secrets", () => {
  const serialized = JSON.stringify(authConfig);

  for (const secret of [
    env.AUTH_JWT_SECRET,
    env.AUTH_CSRF_SECRET,
    env.AUTH_RATE_LIMIT_SECRET,
  ]) {
    assert.ok(
      !serialized.includes(secret),
      "Authentication secret exposed in configuration",
    );
  }
});

test("CSRF configuration uses the approved application origins", () => {
  assert.equal(authConfig.csrf.headerName, "x-csrf-token");

  assert.deepEqual(
    authConfig.csrf.allowedOrigins,
    [env.STOREFRONT_URL, env.ADMIN_URL],
  );
});

// Invalid configuration tests

test("environment rejects an empty JWT secret", () => {
  expectInvalidConfiguration(
    { AUTH_JWT_SECRET: "" },
    "AUTH_JWT_SECRET",
  );
});

test("environment rejects a short CSRF secret", () => {
  expectInvalidConfiguration(
    { AUTH_CSRF_SECRET: "a".repeat(32) },
    "AUTH_CSRF_SECRET",
  );
});

test("environment rejects a non-hexadecimal rate limit secret", () => {
  expectInvalidConfiguration(
    { AUTH_RATE_LIMIT_SECRET: "z".repeat(64) },
    "AUTH_RATE_LIMIT_SECRET",
  );
});

test("environment rejects duplicate authentication secrets", () => {
  expectInvalidConfiguration(
    { AUTH_CSRF_SECRET: env.AUTH_JWT_SECRET },
    "AUTH_JWT_SECRET",
  );
});

test("environment rejects duplicate JWT audiences", () => {
  expectInvalidConfiguration(
    {
      AUTH_ADMIN_AUDIENCE: env.AUTH_STOREFRONT_AUDIENCE,
    },
    "AUTH_ADMIN_AUDIENCE",
  );
});

test("environment rejects excessive access token lifetime", () => {
  expectInvalidConfiguration(
    { AUTH_ACCESS_TOKEN_TTL_SECONDS: "3600" },
    "AUTH_ACCESS_TOKEN_TTL_SECONDS",
  );
});

test("environment rejects access token lifetime below the minimum", () => {
  expectInvalidConfiguration(
    { AUTH_ACCESS_TOKEN_TTL_SECONDS: "30" },
    "AUTH_ACCESS_TOKEN_TTL_SECONDS",
  );
});

test("environment rejects non-integer access token lifetime", () => {
  expectInvalidConfiguration(
    { AUTH_ACCESS_TOKEN_TTL_SECONDS: "120.5" },
    "AUTH_ACCESS_TOKEN_TTL_SECONDS",
  );
});

test("environment rejects customer sessions shorter than access tokens", () => {
  expectInvalidConfiguration(
    { AUTH_CUSTOMER_SESSION_TTL_SECONDS: "600" },
    "AUTH_CUSTOMER_SESSION_TTL_SECONDS",
  );
});

test("environment rejects admin sessions shorter than access tokens", () => {
  expectInvalidConfiguration(
    { AUTH_ADMIN_SESSION_TTL_SECONDS: "600" },
    "AUTH_ADMIN_SESSION_TTL_SECONDS",
  );
});

test("environment rejects admin sessions longer than customer sessions", () => {
  expectInvalidConfiguration(
    { AUTH_CUSTOMER_SESSION_TTL_SECONDS: "3600" },
    "AUTH_ADMIN_SESSION_TTL_SECONDS",
  );
});

test("environment rejects excessive customer session lifetime", () => {
  expectInvalidConfiguration(
    { AUTH_CUSTOMER_SESSION_TTL_SECONDS: "604801" },
    "AUTH_CUSTOMER_SESSION_TTL_SECONDS",
  );
});

test("environment rejects excessive admin session lifetime", () => {
  expectInvalidConfiguration(
    { AUTH_ADMIN_SESSION_TTL_SECONDS: "28801" },
    "AUTH_ADMIN_SESSION_TTL_SECONDS",
  );
});

test("environment rejects excessive customer session limits", () => {
  expectInvalidConfiguration(
    { AUTH_CUSTOMER_MAX_SESSIONS: "6" },
    "AUTH_CUSTOMER_MAX_SESSIONS",
  );
});

test("environment rejects excessive admin session limits", () => {
  expectInvalidConfiguration(
    { AUTH_ADMIN_MAX_SESSIONS: "4" },
    "AUTH_ADMIN_MAX_SESSIONS",
  );
});

test("environment rejects zero concurrent sessions", () => {
  expectInvalidConfiguration(
    { AUTH_CUSTOMER_MAX_SESSIONS: "0" },
    "AUTH_CUSTOMER_MAX_SESSIONS",
  );
});

test("environment rejects admin session limits above customer limits", () => {
  expectInvalidConfiguration(
    { AUTH_CUSTOMER_MAX_SESSIONS: "2" },
    "AUTH_ADMIN_MAX_SESSIONS",
  );
});
