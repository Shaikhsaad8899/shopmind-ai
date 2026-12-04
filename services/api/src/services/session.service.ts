import mongoose, { type Types } from "mongoose";
import { authConfig } from "../config/auth.config";
import { AUTH_SESSION_REVOKE_REASONS } from "../constants/auth.constants";
import { USER_ROLES, USER_STATUSES } from "../constants/user.constants";
import { AuthSession, RefreshHistory } from "../models/auth-session.model";
import { User } from "../models/user.model";
import { findUserByEmailWithPassword } from "../repositories/user.repository";
import { toPublicUser } from "../utils/user.util";
import { hashCredential, passwordNeedsRehash, verifyPassword } from "./password.service";
import { newRefreshToken, refreshDigest, validCsrfToken, type AuthClient } from "./token.service";

function eligible(user: { role: string; status: string }, client: AuthClient): boolean {
  return user.status === USER_STATUSES.ACTIVE &&
    (client === "STOREFRONT" ? user.role === USER_ROLES.CUSTOMER :
      user.role === USER_ROLES.ADMIN || user.role === USER_ROLES.SUPER_ADMIN);
}

function activeSession(client: AuthClient, now: Date) {
  return { client, revokedAt: null, expiresAt: { $gt: now } };
}

export async function login(client: AuthClient, email: string, password: string) {
  const user = await findUserByEmailWithPassword(email);
  const verified = await verifyPassword(password, user?.passwordHash);
  if (!verified || !user || !eligible(user, client)) return null;

  const refreshToken = newRefreshToken();
  const policy = authConfig.clients[client];
  const nextHash = passwordNeedsRehash(user.passwordHash) ? await hashCredential(password) : undefined;
  return mongoose.connection.transaction(async (transaction) => {
    const now = new Date();
    // All session creations and logout-all operations for a user serialize on this write.
    const currentUser = await User.findOneAndUpdate({
      _id: user._id, passwordHash: user.passwordHash, role: user.role, status: USER_STATUSES.ACTIVE,
    }, {
      $inc: { authSessionVersion: 1 },
      $set: { lastLoginAt: now, ...(nextHash ? { passwordHash: nextHash } : {}) },
    }, { session: transaction, returnDocument: "after" });
    if (!currentUser) return null;

    const excess = await AuthSession.find({ userId: user._id, ...activeSession(client, now) })
      .sort({ createdAt: -1, _id: -1 }).skip(policy.maxSessions - 1)
      .select("_id").session(transaction);
    if (excess.length > 0) {
      await AuthSession.updateMany({ _id: { $in: excess.map(({ _id }) => _id) } },
        { $set: { revokedAt: now, revokeReason: AUTH_SESSION_REVOKE_REASONS.SESSION_LIMIT_EXCEEDED } },
        { session: transaction });
    }
    const [created] = await AuthSession.create([{
      userId: user._id, client, refreshHash: refreshDigest(refreshToken),
      expiresAt: new Date(now.getTime() + policy.sessionTtlSeconds * 1000),
    }], { session: transaction });
    return { user: toPublicUser(currentUser), session: created, refreshToken };
  });
}

export async function authenticateSession(client: AuthClient, userId: string, sessionId: string) {
  const session = await AuthSession.findOne({ _id: sessionId, userId, ...activeSession(client, new Date()) });
  if (!session) return null;
  const user = await User.findById(userId);
  return user && eligible(user, client) ? { session, user: toPublicUser(user) } : null;
}

export async function refreshSession(client: AuthClient, token: string, csrf: string) {
  const hash = refreshDigest(token);
  const refreshToken = newRefreshToken();
  return mongoose.connection.transaction(async (transaction) => {
    const now = new Date();
    const active = activeSession(client, now);
    const session = await AuthSession.findOne({ refreshHash: hash, ...active }).session(transaction);
    if (!session) {
      const previous = await RefreshHistory.findOne({ hash, client, expiresAt: { $gt: now } })
        .session(transaction);
      if (previous && validCsrfToken(client, previous.sessionId.toString(), csrf)) {
        await AuthSession.updateOne({ _id: previous.sessionId, ...active },
          { $set: { revokedAt: now, revokeReason: AUTH_SESSION_REVOKE_REASONS.TOKEN_REUSE_DETECTED } },
          { session: transaction });
      }
      return null;
    }
    if (!validCsrfToken(client, session.id, csrf)) return null;
    const user = await User.findById(session.userId).session(transaction);
    if (!user || !eligible(user, client)) return null;
    await RefreshHistory.create([{ hash, client, sessionId: session._id, expiresAt: session.expiresAt }],
      { session: transaction });
    session.refreshHash = refreshDigest(refreshToken);
    await session.save({ session: transaction });
    return { user: toPublicUser(user), session, refreshToken };
  });
}

export async function revokeSession(sessionId: Types.ObjectId) {
  await AuthSession.updateOne({ _id: sessionId, revokedAt: null },
    { $set: { revokedAt: new Date(), revokeReason: AUTH_SESSION_REVOKE_REASONS.LOGOUT } });
}

export async function revokeAllSessions(userId: string) {
  await mongoose.connection.transaction(async (transaction) => {
    const user = await User.updateOne({ _id: userId }, { $inc: { authSessionVersion: 1 } },
      { session: transaction });
    if (user.matchedCount) {
      await AuthSession.updateMany({ userId, revokedAt: null },
        { $set: { revokedAt: new Date(), revokeReason: AUTH_SESSION_REVOKE_REASONS.LOGOUT_ALL } },
        { session: transaction });
    }
  });
}
