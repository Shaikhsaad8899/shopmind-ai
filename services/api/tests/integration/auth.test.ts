import "../setup";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { test } from "node:test";
import mongoose from "mongoose";
import supertest from "supertest";
import app from "../../src/app";
import { env } from "../../src/config/env";
import { redisClient } from "../../src/config/redis";
import { User } from "../../src/models/user.model";
import { AuthSession, RefreshHistory } from "../../src/models/auth-session.model";
import { login } from "../../src/services/session.service";
import { hashPassword } from "../../src/services/password.service";

test("authentication routes rotate refresh tokens and enforce session and client boundaries", async () => {
  const dbName = `shopmind_ai_test_auth_${randomUUID().replaceAll("-", "")}`;
  await mongoose.connect(env.MONGODB_URI, { dbName, serverSelectionTimeoutMS: 5000 });
  try {
    await Promise.all([User.init(), AuthSession.init(), RefreshHistory.init()]);
    await redisClient.connect();
    app.set("trust proxy", "loopback");
    const server = supertest(app);
    const agent = supertest.agent(app);
    const address = [10, ...randomBytes(3)].join(".");
    const storefront = { "x-client-type": "STOREFRONT", Origin: env.STOREFRONT_URL, "x-forwarded-for": address };
    const admin = { ...storefront, "x-client-type": "ADMIN", Origin: env.ADMIN_URL };
    const email = `${randomUUID()}@example.com`;
    const password = "My development-only password";
    const credentials = { email, password };
    const registration = { ...credentials, firstName: "Test", lastName: "Customer" };
    const base = "/api/v1/auth";
    await server.post(`${base}/register`).set(admin).send(registration).expect(403);
    await server.post(`${base}/register`).set(storefront).send(registration).expect(201);
    await server.post(`${base}/register`).set(storefront).send(registration).expect(409);
    await server.post(`${base}/login`).set(admin).send(credentials).expect(401);
    await server.post(`${base}/login`).set(storefront).set("Origin", "https://example.com")
      .send(credentials).expect(403);
    const signedIn = await agent.post(`${base}/login`).set(storefront).send(credentials).expect(200);
    assert.equal(signedIn.body.user.role, "CUSTOMER");
    assert.equal(signedIn.body.user.passwordHash, undefined);
    const csrf = signedIn.body.csrfToken as string;
    const originalCookies = signedIn.get("set-cookie") as unknown as string[];
    const originalRefresh = originalCookies.find((value) => value.startsWith("sm_store_refresh="));
    assert.ok(originalRefresh?.includes("HttpOnly"));
    assert.ok(originalRefresh);
    await agent.get(`${base}/me`).set(storefront).expect(200);
    await agent.get(`${base}/me`).set(admin).expect(401);
    const restored = await agent.get(`${base}/csrf`).set(storefront).expect(200);
    assert.equal(restored.body.csrfToken, csrf);
    await agent.post(`${base}/refresh`).set(storefront).expect(403);
    await agent.post(`${base}/refresh`).set(storefront).set("x-csrf-token", "0".repeat(64)).expect(401);
    await agent.post(`${base}/refresh`).set(storefront).set("x-csrf-token", csrf).expect(200);
    await server.post(`${base}/refresh`).set(storefront).set("x-csrf-token", csrf)
      .set("Cookie", originalRefresh.split(";")[0]).expect(401);
    await agent.get(`${base}/me`).set(storefront).expect(401);
    assert.equal(await AuthSession.countDocuments({ revokeReason: "TOKEN_REUSE_DETECTED" }), 1);

    const sessions = await Promise.all(Array.from({ length: 6 }, () => login("STOREFRONT", email, password)));
    assert.ok(sessions.every(Boolean));
    assert.equal(await AuthSession.countDocuments({ revokedAt: null }), 5);
    const relogin = await agent.post(`${base}/login`).set(storefront).send(credentials).expect(200);
    await agent.post(`${base}/logout-all`).set(storefront)
      .set("x-csrf-token", relogin.body.csrfToken).expect(204);
    assert.equal(await AuthSession.countDocuments({ revokedAt: null }), 0);

    const adminEmail = `${randomUUID()}@example.com`;
    await User.create({
      email: adminEmail, firstName: "Test", lastName: "Admin",
      role: "ADMIN", passwordHash: await hashPassword(password),
    });
    const adminLogin = await agent.post(`${base}/login`).set(admin)
      .send({ email: adminEmail, password }).expect(200);
    await agent.get(`${base}/me`).set(admin).expect(200);
    await agent.post(`${base}/logout`).set(admin).set("x-csrf-token", adminLogin.body.csrfToken).expect(204);
    await agent.get(`${base}/me`).set(admin).expect(401);

    const unknown = { email: `${randomUUID()}@example.com`, password };
    for (let attempt = 0; attempt < 5; attempt++) {
      await server.post(`${base}/login`).set(storefront).send(unknown).expect(401);
    }
    await server.post(`${base}/login`).set(storefront).send(unknown).expect(429);
  } finally {
    app.set("trust proxy", false);
    if (redisClient.isOpen) redisClient.destroy();
    try {
      if (mongoose.connection.name === dbName) await mongoose.connection.dropDatabase();
    } finally {
      await mongoose.disconnect();
    }
  }
});
