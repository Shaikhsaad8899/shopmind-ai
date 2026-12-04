import { model, Schema } from "mongoose";
import { AUTH_CLIENT_TYPES, AUTH_SESSION_REVOKE_REASONS } from "../constants/auth.constants";

const sessionSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, required: true },
  client: { type: String, enum: Object.values(AUTH_CLIENT_TYPES), required: true },
  refreshHash: { type: String, required: true },
  expiresAt: { type: Date, required: true },
  revokedAt: Date,
  revokeReason: { type: String, enum: Object.values(AUTH_SESSION_REVOKE_REASONS) },
}, { timestamps: true });

sessionSchema.index({ refreshHash: 1 }, { unique: true });
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
sessionSchema.index({ userId: 1, client: 1, revokedAt: 1, createdAt: 1 });

const refreshHistorySchema = new Schema({
  hash: { type: String, required: true },
  sessionId: { type: Schema.Types.ObjectId, required: true },
  client: { type: String, enum: Object.values(AUTH_CLIENT_TYPES), required: true },
  expiresAt: { type: Date, required: true },
});

refreshHistorySchema.index({ hash: 1 }, { unique: true });
refreshHistorySchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const AuthSession = model("AuthSession", sessionSchema);
export const RefreshHistory = model("RefreshHistory", refreshHistorySchema);
