import type { Request, RequestHandler } from "express";
import { authConfig } from "../config/auth.config";
import { AUTH_CLIENT_TYPES, AUTH_HEADERS } from "../constants/auth.constants";
import { authenticateSession } from "../services/session.service";
import { readAccessToken, type AuthClient } from "../services/token.service";
import type { PublicUser, UserRole } from "../types/user.types";

export function clientOf(req: Request): AuthClient | undefined {
  const value = req.get(AUTH_HEADERS.CLIENT_TYPE);
  if (value === AUTH_CLIENT_TYPES.STOREFRONT || value === AUTH_CLIENT_TYPES.ADMIN) return value;
}

export function cookie(req: Request, name: string): string {
  const value: unknown = req.cookies?.[name];
  return typeof value === "string" ? value : "";
}

export async function requestSession(req: Request, client: AuthClient) {
  const token = cookie(req, authConfig.clients[client].cookies.ACCESS);
  if (!token) return null;
  const claims = await readAccessToken(client, token).catch(() => null);
  return claims && authenticateSession(client, claims.userId, claims.sessionId);
}

export function requireAuth(client: AuthClient, ...roles: UserRole[]): RequestHandler {
  return async (req, res, next) => {
    const auth = clientOf(req) === client && await requestSession(req, client);
    if (!auth) {
      res.status(401).json({ success: false, code: "UNAUTHENTICATED", message: "Authentication required" });
      return;
    }
    if (roles.length && !roles.includes(auth.user.role)) {
      res.status(403).json({ success: false, code: "FORBIDDEN", message: "Insufficient permissions" });
      return;
    }
    res.locals.user = auth.user satisfies PublicUser;
    next();
  };
}
