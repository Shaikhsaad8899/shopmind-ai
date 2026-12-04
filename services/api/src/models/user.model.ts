import { Schema, model } from "mongoose";

import {
  USER_ROLES,
  USER_STATUSES,
  USER_DEFAULTS,
} from "../constants/user.constants";

import type { IUser } from "../types/user.types";

/**
 * User database schema.
 *
 * Password hashing is handled by the password service
 * before user credentials are persisted.
 */
const userSchema = new Schema<IUser>(
  {
    firstName: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 100,
    },

    lastName: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 100,
    },

    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 254,
      match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
    },

    passwordHash: {
      type: String,
      required: true,
      select: false,
    },

    phone: {
      type: String,
      trim: true,
      maxlength: 32,
    },

    avatarUrl: {
      type: String,
      trim: true,
      maxlength: 2048,
    },

    role: {
      type: String,
      enum: Object.values(USER_ROLES),
      required: true,
      default: USER_DEFAULTS.ROLE,
    },

    status: {
      type: String,
      enum: Object.values(USER_STATUSES),
      required: true,
      default: USER_DEFAULTS.STATUS,
    },

    isEmailVerified: {
      type: Boolean,
      required: true,
      default: USER_DEFAULTS.IS_EMAIL_VERIFIED,
    },

    emailVerifiedAt: {
      type: Date,
    },

    lastLoginAt: {
      type: Date,
    },

    passwordChangedAt: {
      type: Date,
    },

    authSessionVersion: {
      type: Number,
      required: true,
      default: USER_DEFAULTS.AUTH_SESSION_VERSION,
      min: 0,
      select: false,
      validate: {
        validator: (value: number): boolean => Number.isSafeInteger(value),
        message: "Authentication session version must be a safe integer",
      },
    },
  },
  {
    collection: "users",
    timestamps: true,
    strict: true,
    strictQuery: true,
  },
);

/**
 * User persistence model.
 */
/**
 * User collection indexes.
 *
 * The unique email index prevents duplicate accounts.
 * The compound index supports role and status filtering.
 */
userSchema.index(
  { email: 1 },
  {
    unique: true,
    name: "users_email_unique",
  },
);

userSchema.index(
  {
    role: 1,
    status: 1,
  },
  {
    name: "users_role_status_idx",
  },
);

/**
 * Remove sensitive fields during JSON serialization.
 *
 * This provides defense in depth against accidental
 * exposure of internal authentication data.
 */
userSchema.set("toJSON", {
  transform: (_document, result) => {
    Reflect.deleteProperty(result, "passwordHash");
    Reflect.deleteProperty(result, "authSessionVersion");
    Reflect.deleteProperty(result, "__v");

    return result;
  },
});
export const User = model<IUser>("User", userSchema);
