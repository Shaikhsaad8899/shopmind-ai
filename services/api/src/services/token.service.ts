import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { jwtVerify, SignJWT } from "jose";
import { authConfig, getCsrfSecret, getJwtSecret } from "../config/auth.config";
import { AUTH_CLIENT_TYPES, AUTH_CRYPTO } from "../constants/auth.constants";

export type AuthClient = keyof typeof AUTH_CLIENT_TYPES;

export function newRefreshToken(): string {
  return randomBytes(AUTH_CRYPTO.REFRESH_TOKEN_BYTES).toString("base64url");
}

export function refreshDigest(token: string): string {
  return createHash(AUTH_CRYPTO.HASH_ALGORITHM).update(token).digest("hex");
}

export function signAccessToken(client: AuthClient, userId: string, sessionId: string) {
  return new SignJWT({ sid: sessionId, tokenType: "ACCESS" })
    .setProtectedHeader({ alg: authConfig.jwt.algorithm, typ: "JWT" })
    .setIssuer(authConfig.jwt.issuer)
    .setAudience(authConfig.clients[client].audience)
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(`${authConfig.jwt.accessTokenTtlSeconds}s`)
    .sign(getJwtSecret());
}

export async function readAccessToken(client: AuthClient, token: string) {
  const { payload } = await jwtVerify(token, getJwtSecret(), {
    algorithms: [authConfig.jwt.algorithm],
    issuer: authConfig.jwt.issuer,
    audience: authConfig.clients[client].audience,
    typ: "JWT",
    requiredClaims: ["sub", "iat", "exp", "sid", "tokenType"],
  });
  const objectId = /^[a-f0-9]{24}$/;
  if (payload.tokenType !== "ACCESS" || !objectId.test(payload.sub ?? "") ||
      typeof payload.sid !== "string" || !objectId.test(payload.sid)) {
    throw new Error("Invalid access token claims");
  }
  return { userId: payload.sub!, sessionId: payload.sid };
}

export function sessionCsrfToken(client: AuthClient, sessionId: string): string {
  return createHmac(AUTH_CRYPTO.HASH_ALGORITHM, getCsrfSecret())
    .update(`${client}:${sessionId}`).digest("hex");
}

export function validCsrfToken(client: AuthClient, sessionId: string, token: string): boolean {
  return /^[a-f0-9]{64}$/.test(token) &&
    timingSafeEqual(Buffer.from(token, "hex"), Buffer.from(sessionCsrfToken(client, sessionId), "hex"));
}
