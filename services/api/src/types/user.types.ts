import type { HydratedDocument, Types } from "mongoose";

import type { USER_ROLES, USER_STATUSES } from "../constants/user.constants";

/**
 * Supported user roles.
 */
export type UserRole = (typeof USER_ROLES)[keyof typeof USER_ROLES];

/**
 * Supported user account statuses.
 */
export type UserStatus = (typeof USER_STATUSES)[keyof typeof USER_STATUSES];

/**
 * Persisted user database structure.
 *
 * This interface contains sensitive internal fields.
 * Never return it directly in API responses.
 */
export interface IUser {
  _id: Types.ObjectId;

  firstName: string;
  lastName: string;
  email: string;
  passwordHash: string;

  phone?: string;
  avatarUrl?: string;

  role: UserRole;
  status: UserStatus;

  isEmailVerified: boolean;
  emailVerifiedAt?: Date;

  lastLoginAt?: Date;
  passwordChangedAt?: Date;

  authSessionVersion: number;

  createdAt: Date;
  updatedAt: Date;
}

/**
 * Hydrated Mongoose user document.
 */
export type UserDocument = HydratedDocument<IUser>;

/**
 * Internal user creation data.
 *
 * Password hashing must happen before persistence.
 */
export interface CreateUserInput {
  firstName: string;
  lastName: string;
  email: string;
  passwordHash: string;

  phone?: string;
  avatarUrl?: string;

  role?: UserRole;
  status?: UserStatus;
}

/**
 * Public customer registration input.
 *
 * Privileged account properties are intentionally excluded.
 */
export interface RegisterUserInput {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
}

/**
 * User authentication credentials.
 */
export interface LoginUserInput {
  email: string;
  password: string;
}

/**
 * Safe user response for authenticated account endpoints.
 *
 * Only explicitly approved fields should be mapped here.
 */
export interface PublicUser {
  id: string;

  firstName: string;
  lastName: string;
  email: string;

  role: UserRole;
  status: UserStatus;

  isEmailVerified: boolean;
}

/**
 * User document without sensitive internal fields.
 */
export type SafeUserDocument = HydratedDocument<
  Omit<IUser, "passwordHash" | "authSessionVersion">
>;

/**
 * User document containing credentials for authentication.
 *
 * Must only be used within trusted authentication services.
 */
export type UserWithPasswordDocument = HydratedDocument<
  Omit<IUser, "authSessionVersion">
>;
