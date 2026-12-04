import { Types } from "mongoose";

import { User } from "../models/user.model";

import type {
  CreateUserInput,
  SafeUserDocument,
  UserWithPasswordDocument,
} from "../types/user.types";

/**
 * Normalize email addresses consistently before database lookups.
 */
function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * Validate and convert a user identifier into a MongoDB ObjectId.
 */
function parseUserId(userId: string | Types.ObjectId): Types.ObjectId | null {
  if (userId instanceof Types.ObjectId) {
    return userId;
  }

  if (!/^[a-fA-F0-9]{24}$/.test(userId)) {
    return null;
  }

  return new Types.ObjectId(userId);
}

/**
 * Create a user using trusted internal input.
 *
 * Password hashing must be completed before calling this method.
 */
export async function createUser(
  input: CreateUserInput,
): Promise<SafeUserDocument> {
  const user = await User.create({
    firstName: input.firstName,
    lastName: input.lastName,
    email: normalizeEmail(input.email),
    passwordHash: input.passwordHash,
    phone: input.phone,
    avatarUrl: input.avatarUrl,
    role: input.role,
    status: input.status,
  });

  // Newly created documents contain fields excluded from
  // ordinary queries. Remove them before returning.
  const safeUser = user.toObject();

  const {
    passwordHash: _passwordHash,
    authSessionVersion: _authSessionVersion,
    ...safeFields
  } = safeUser;

  return User.hydrate(safeFields, {
    passwordHash: 0,
    authSessionVersion: 0,
  }) as SafeUserDocument;
}

/**
 * Find a user by identifier without sensitive credentials.
 */
export async function findUserById(
  userId: string | Types.ObjectId,
): Promise<SafeUserDocument | null> {
  const objectId = parseUserId(userId);

  if (!objectId) {
    return null;
  }

  return User.findById(objectId)
    .select("-passwordHash -authSessionVersion")
    .exec();
}

/**
 * Find a user by normalized email without credentials.
 */
export async function findUserByEmail(
  email: string,
): Promise<SafeUserDocument | null> {
  return User.findOne({
    email: normalizeEmail(email),
  })
    .select("-passwordHash -authSessionVersion")
    .exec();
}

/**
 * Retrieve a user and password hash for authentication.
 *
 * Never expose the returned document in an API response.
 */
export async function findUserByEmailWithPassword(
  email: string,
): Promise<UserWithPasswordDocument | null> {
  return User.findOne({
    email: normalizeEmail(email),
  })
    .select("+passwordHash -authSessionVersion")
    .exec();
}

/**
 * Check whether a normalized email is already registered.
 */
export async function existsByEmail(email: string): Promise<boolean> {
  const user = await User.exists({
    email: normalizeEmail(email),
  });

  return user !== null;
}

/**
 * Record a successful user login.
 */
export async function updateLastLogin(
  userId: string | Types.ObjectId,
): Promise<boolean> {
  const objectId = parseUserId(userId);

  if (!objectId) {
    return false;
  }

  const result = await User.updateOne(
    { _id: objectId },
    {
      $set: {
        lastLoginAt: new Date(),
      },
    },
    {
      runValidators: true,
    },
  ).exec();

  return result.matchedCount === 1;
}
