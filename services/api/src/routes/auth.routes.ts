import { createHmac, randomUUID } from "node:crypto";
import cookieParser from "cookie-parser";
import { Router, type Request, type Response } from "express";
import { ipKeyGenerator } from "express-rate-limit";
import { z } from "zod";
import { authConfig, getRateLimitSecret } from "../config/auth.config";
import { redisClient } from "../config/redis";
import { AUTH_ERROR_CODES, AUTH_HEADERS, AUTH_RATE_LIMITS } from "../constants/auth.constants";
import { clientOf, cookie, requestSession, requireAuth } from "../middleware/auth.middleware";
import { AuthSession } from "../models/auth-session.model";
import { createUser } from "../repositories/user.repository";
import { hashPassword } from "../services/password.service";
import { authenticateSession, login, refreshSession, revokeAllSessions, revokeSession } from "../services/session.service";
import { refreshDigest, sessionCsrfToken, signAccessToken, validCsrfToken, type AuthClient } from "../services/token.service";
import type { PublicUser } from "../types/user.types";
import { toPublicUser } from "../utils/user.util";
import { passwordSchema } from "../validators/password.validator";

const router = Router();
const email = z.string().trim().toLowerCase().max(254).pipe(z.email());
const credentials = z.object({ email, password: z.string().min(1).max(1024) }).strict();
const registration = credentials.extend({
  firstName: z.string().trim().min(1).max(100),
  lastName: z.string().trim().min(1).max(100),
  password: passwordSchema,
});

type ErrorCode = keyof typeof AUTH_ERROR_CODES;
type RateLimit = { WINDOW_MS: number; MAX_REQUESTS: number };

function fail(res: Response, status: number, code: ErrorCode, message: string) {
  return res.status(status).json({ success: false, code: AUTH_ERROR_CODES[code], message });
}

function unauthenticated(res: Response) {
  return fail(res, 401, "UNAUTHENTICATED", "Authentication required");
}

async function rateAllowed(req: Request, res: Response, scope: string, rule: RateLimit) {
  const ip = ipKeyGenerator(req.ip ?? req.socket.remoteAddress ?? "unknown");
  const bucket = createHmac("sha256", getRateLimitSecret()).update(ip).digest("hex");
  const key = `${authConfig.redis.prefixes.RATE_LIMIT}${scope}:${bucket}`;
  try {
    const count = await redisClient.eval(
      "local n = redis.call('INCR', KEYS[1]); if n == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]); end; return n",
      { keys: [key], arguments: [String(rule.WINDOW_MS)] },
    );
    if (typeof count === "number" && count <= rule.MAX_REQUESTS) return true;
  } catch {
    fail(res, 503, "SERVICE_UNAVAILABLE", "Authentication temporarily unavailable");
    return false;
  }
  fail(res, 429, "RATE_LIMIT_EXCEEDED", "Too many requests. Try again later.");
  return false;
}

async function reserveLoginAttempt(res: Response, client: AuthClient, emailAddress: string) {
  const digest = createHmac("sha256", getRateLimitSecret()).update(emailAddress).digest("hex");
  const key = `${authConfig.redis.prefixes.LOGIN_ATTEMPTS}${client}:${digest}`;
  const attempt = randomUUID();
  const rule = AUTH_RATE_LIMITS.FAILED_LOGIN_ATTEMPTS;
  try {
    const accepted = await redisClient.eval(
      `
      local clock = redis.call('TIME')
      local now = tonumber(clock[1]) * 1000 + math.floor(tonumber(clock[2]) / 1000)
      redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', now - tonumber(ARGV[1]))
      if redis.call('ZCARD', KEYS[1]) >= tonumber(ARGV[2]) then return 0 end
      redis.call('ZADD', KEYS[1], now, ARGV[3])
      redis.call('PEXPIRE', KEYS[1], ARGV[1])
      return 1
      `,
      { keys: [key], arguments: [String(rule.WINDOW_MS), String(rule.MAX_REQUESTS), attempt] },
    );
    if (accepted === 1) return { key, attempt };
    fail(res, 429, "RATE_LIMIT_EXCEEDED", "Too many requests. Try again later.");
  } catch {
    fail(res, 503, "SERVICE_UNAVAILABLE", "Authentication temporarily unavailable");
  }
}

const cookies = { httpOnly: true, secure: authConfig.cookies.secure, sameSite: authConfig.cookies.sameSite };

async function sendSession(res: Response, client: AuthClient, result: {
  user: PublicUser;
  session: { id: string; expiresAt: Date };
  refreshToken: string;
}) {
  const { user, session, refreshToken } = result;
  const access = await signAccessToken(client, user.id, session.id);
  const names = authConfig.clients[client].cookies;
  const remaining = Math.max(0, session.expiresAt.getTime() - Date.now());
  res.cookie(names.ACCESS, access, {
    ...cookies, path: authConfig.cookies.paths.access,
    maxAge: Math.min(remaining, authConfig.jwt.accessTokenTtlSeconds * 1000),
  });
  res.cookie(names.REFRESH, refreshToken, {
    ...cookies, path: authConfig.cookies.paths.refresh, maxAge: remaining,
  });
  res.json({ success: true, user, csrfToken: sessionCsrfToken(client, session.id) });
}

router.use(cookieParser());
router.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  const client = clientOf(req);
  if (!client) return fail(res, 400, "VALIDATION_ERROR", "Invalid authentication client");
  const origin = req.get("origin");
  if (origin !== authConfig.clients[client].origin && (origin || req.method !== "GET")) {
    return fail(res, 403, "FORBIDDEN", "Origin is not allowed");
  }
  next();
});

router.post("/register", async (req, res) => {
  if (clientOf(req) !== "STOREFRONT") return fail(res, 403, "FORBIDDEN", "Customer registration only");
  if (!await rateAllowed(req, res, "register", AUTH_RATE_LIMITS.REGISTER)) return;
  const parsed = registration.safeParse(req.body);
  if (!parsed.success) return fail(res, 400, "VALIDATION_ERROR", "Invalid registration details");
  const { password, ...fields } = parsed.data;
  try {
    const user = await createUser({ ...fields, passwordHash: await hashPassword(password) });
    res.status(201).json({ success: true, user: toPublicUser(user) });
  } catch (error) {
    if (typeof error === "object" && error && "code" in error && error.code === 11000) {
      return fail(res, 409, "EMAIL_ALREADY_EXISTS", "Email is already registered");
    }
    throw error;
  }
});

router.post("/login", async (req, res) => {
  const client = clientOf(req)!;
  const policy = client === "ADMIN" ? AUTH_RATE_LIMITS.ADMIN_LOGIN : AUTH_RATE_LIMITS.CUSTOMER_LOGIN;
  if (!await rateAllowed(req, res, `login:${client}`, policy)) return;
  const parsed = credentials.safeParse(req.body);
  if (!parsed.success) return fail(res, 400, "VALIDATION_ERROR", "Invalid login details");
  const reservation = await reserveLoginAttempt(res, client, parsed.data.email);
  if (!reservation) return;
  const result = await login(client, parsed.data.email, parsed.data.password);
  if (!result) return fail(res, 401, "INVALID_CREDENTIALS", "Invalid credentials");
  await redisClient.zRem(reservation.key, reservation.attempt).catch(() => undefined);
  await sendSession(res, client, result);
});

router.post("/refresh", async (req, res) => {
  const client = clientOf(req)!;
  if (!await rateAllowed(req, res, `refresh:${client}`, AUTH_RATE_LIMITS.REFRESH)) return;
  const token = cookie(req, authConfig.clients[client].cookies.REFRESH);
  const csrf = req.get(AUTH_HEADERS.CSRF_TOKEN) ?? "";
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return unauthenticated(res);
  if (!/^[a-f0-9]{64}$/.test(csrf)) return fail(res, 403, "CSRF_INVALID", "Invalid CSRF token");
  const result = await refreshSession(client, token, csrf);
  if (!result) return unauthenticated(res);
  await sendSession(res, client, result);
});

const storefrontAuth = requireAuth("STOREFRONT", "CUSTOMER");
const adminAuth = requireAuth("ADMIN", "ADMIN", "SUPER_ADMIN");
router.get("/me",
  (req, res, next) => (clientOf(req) === "ADMIN" ? adminAuth : storefrontAuth)(req, res, next),
  (_req, res) => res.json({ success: true, user: res.locals.user }),
);

async function sessionFromRefreshCookie(req: Request, client: AuthClient) {
  const refresh = cookie(req, authConfig.clients[client].cookies.REFRESH);
  const session = /^[A-Za-z0-9_-]{43}$/.test(refresh) && await AuthSession.findOne({
    client, refreshHash: refreshDigest(refresh), revokedAt: null, expiresAt: { $gt: new Date() },
  });
  return session ? authenticateSession(client, session.userId.toString(), session.id) : null;
}

router.get("/csrf", async (req, res) => {
  const client = clientOf(req)!;
  const auth = await sessionFromRefreshCookie(req, client);
  if (!auth) return unauthenticated(res);
  res.json({ success: true, csrfToken: sessionCsrfToken(client, auth.session.id) });
});

for (const all of [false, true]) {
  router.post(all ? "/logout-all" : "/logout", async (req, res) => {
    const client = clientOf(req)!;
    if (!await rateAllowed(req, res, `logout:${client}`, AUTH_RATE_LIMITS.LOGOUT)) return;
    const auth = await requestSession(req, client) ?? await sessionFromRefreshCookie(req, client);
    if (!auth) return unauthenticated(res);
    if (!validCsrfToken(client, auth.session.id, req.get(AUTH_HEADERS.CSRF_TOKEN) ?? "")) {
      return fail(res, 403, "CSRF_INVALID", "Invalid CSRF token");
    }
    if (all) await revokeAllSessions(auth.user.id);
    else await revokeSession(auth.session._id);
    const names = authConfig.clients[client].cookies;
    res.clearCookie(names.ACCESS, { ...cookies, path: authConfig.cookies.paths.access });
    res.clearCookie(names.REFRESH, { ...cookies, path: authConfig.cookies.paths.refresh });
    res.status(204).end();
  });
}

export default router;
