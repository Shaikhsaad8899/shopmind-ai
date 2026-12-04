
import "../setup";

import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { before, after, test } from "node:test";

import mongoose, { Types } from "mongoose";
import argon2 from "argon2";

import { env } from "../../src/config/env";

import {
  USER_ROLES,
  USER_STATUSES,
} from "../../src/constants/user.constants";

import { User } from "../../src/models/user.model";

import {
  createUser,
  findUserById,
  findUserByEmail,
  findUserByEmailWithPassword,
  existsByEmail,
  updateLastLogin,
} from "../../src/repositories/user.repository";

import { toPublicUser } from "../../src/utils/user.util";

import type {
  CreateUserInput,
} from "../../src/types/user.types";

/* ==========================================
 * Isolated test database configuration
 * ========================================== */

const databaseName =
  `shopmind_ai_test_users_${randomUUID().replace(/-/g, "")}`;

let passwordHash: string;

function createTestInput(
  overrides: Partial<CreateUserInput> = {},
): CreateUserInput {
  return {
    firstName: "Test",
    lastName: "Customer",
    email: `${randomUUID()}@example.com`,
    passwordHash,
    ...overrides,
  };
}

/* ==========================================
 * Test lifecycle
 * ========================================== */

before(async () => {
  assert.equal(env.NODE_ENV, "test");

  assert.match(
    databaseName,
    /^shopmind_ai_test_users_[a-f0-9]{32}$/,
  );

  await mongoose.connect(env.MONGODB_URI, {
    dbName: databaseName,
    serverSelectionTimeoutMS: 5000,
    autoIndex: false,
    autoCreate: false,
  });

  assert.equal(
    mongoose.connection.name,
    databaseName,
  );

  await User.createCollection();
  await User.createIndexes();

  passwordHash = await argon2.hash(
    "integration-test-password",
    {
      type: argon2.argon2id,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 1,
      hashLength: 32,
    },
  );
});

after(async () => {
  try {
    if (
      mongoose.connection.readyState === 1 &&
      mongoose.connection.name === databaseName &&
      /^shopmind_ai_test_users_[a-f0-9]{32}$/.test(
        databaseName,
      )
    ) {
      await mongoose.connection.dropDatabase();
    }
  } finally {
    await mongoose.disconnect();
  }
});

/* ==========================================
 * Database and indexes
 * ========================================== */

test("MongoDB test database is connected and isolated", () => {
  assert.equal(mongoose.connection.readyState, 1);
  assert.equal(mongoose.connection.name, databaseName);
});

test("MongoDB creates the unique email index", async () => {
  const indexes = await User.collection.indexes();

  const emailIndex = indexes.find(
    (index) => index.name === "users_email_unique",
  );

  assert.ok(emailIndex);
  assert.deepEqual(emailIndex.key, { email: 1 });
  assert.equal(emailIndex.unique, true);
});

test("MongoDB creates the compound role and status index", async () => {
  const indexes = await User.collection.indexes();

  const compoundIndex = indexes.find(
    (index) => index.name === "users_role_status_idx",
  );

  assert.ok(compoundIndex);

  assert.deepEqual(
    Object.entries(compoundIndex.key),
    [
      ["role", 1],
      ["status", 1],
    ],
  );
});

/* ==========================================
 * User creation and persistence
 * ========================================== */

test("repository creates and persists a user", async () => {
  const input = createTestInput();

  const user = await createUser(input);

  assert.ok(user._id);
  assert.equal(user.email, input.email);

  const persistedUser = await User.findById(
    user._id,
  ).exec();

  assert.ok(persistedUser);
  assert.equal(persistedUser.email, input.email);
});

test("repository normalizes user names and email", async () => {
  const email = `${randomUUID()}@example.com`;

  const user = await createUser(
    createTestInput({
      firstName: "  Test  ",
      lastName: "  Customer  ",
      email: `  ${email.toUpperCase()}  `,
    }),
  );

  assert.equal(user.firstName, "Test");
  assert.equal(user.lastName, "Customer");
  assert.equal(user.email, email);
});

test("new users receive default account policies", async () => {
  const user = await createUser(createTestInput());

  assert.equal(user.role, USER_ROLES.CUSTOMER);
  assert.equal(user.status, USER_STATUSES.ACTIVE);
  assert.equal(user.isEmailVerified, false);
});

test("repository supports trusted administrator creation", async () => {
  const user = await createUser(
    createTestInput({
      role: USER_ROLES.ADMIN,
    }),
  );

  assert.equal(user.role, USER_ROLES.ADMIN);
});

test("MongoDB persists creation and update timestamps", async () => {
  const user = await createUser(createTestInput());

  assert.ok(user.createdAt instanceof Date);
  assert.ok(user.updatedAt instanceof Date);
});

test("repository persists optional profile fields", async () => {
  const user = await createUser(
    createTestInput({
      phone: "1234567890",
      avatarUrl: "https://example.com/avatar.png",
    }),
  );

  const persistedUser = await findUserById(user._id);

  assert.ok(persistedUser);
  assert.equal(persistedUser.phone, "1234567890");

  assert.equal(
    persistedUser.avatarUrl,
    "https://example.com/avatar.png",
  );
});

/* ==========================================
 * Unique email constraints
 * ========================================== */

function isDuplicateKeyError(
  error: unknown,
): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 11000
  );
}

test("MongoDB rejects duplicate email addresses", async () => {
  const input = createTestInput();

  await createUser(input);

  await assert.rejects(
    () => createUser(input),
    isDuplicateKeyError,
  );
});

test("MongoDB rejects normalized duplicate emails", async () => {
  const input = createTestInput();

  await createUser(input);

  await assert.rejects(
    () =>
      createUser({
        ...input,
        email: `  ${input.email.toUpperCase()}  `,
      }),
    isDuplicateKeyError,
  );
});

test("unique index prevents concurrent duplicate registration", async () => {
  const input = createTestInput();

  const results = await Promise.allSettled([
    createUser(input),
    createUser(input),
  ]);

  const successful = results.filter(
    (result) => result.status === "fulfilled",
  );

  const rejected = results.filter(
    (result) => result.status === "rejected",
  );

  assert.equal(successful.length, 1);
  assert.equal(rejected.length, 1);

  const failure = rejected[0];

  assert.ok(failure?.status === "rejected");
  assert.ok(isDuplicateKeyError(failure.reason));

  assert.equal(
    await User.countDocuments({
      email: input.email,
    }),
    1,
  );
});

/* ==========================================
 * Repository lookups
 * ========================================== */

test("repository finds users by ObjectId", async () => {
  const user = await createUser(createTestInput());

  const result = await findUserById(user._id);

  assert.ok(result);
  assert.equal(result.email, user.email);
});

test("repository finds users by string identifier", async () => {
  const user = await createUser(createTestInput());

  const result = await findUserById(
    user._id.toString(),
  );

  assert.ok(result);

  assert.equal(
    result._id.toString(),
    user._id.toString(),
  );
});

test("repository returns null for missing users", async () => {
  assert.equal(
    await findUserById(new Types.ObjectId()),
    null,
  );
});

test("repository returns null for invalid identifiers", async () => {
  assert.equal(
    await findUserById("invalid-id"),
    null,
  );
});

test("repository finds users by normalized email", async () => {
  const user = await createUser(createTestInput());

  const result = await findUserByEmail(
    `  ${user.email.toUpperCase()}  `,
  );

  assert.ok(result);

  assert.equal(
    result._id.toString(),
    user._id.toString(),
  );
});

test("repository returns null for unknown email addresses", async () => {
  assert.equal(
    await findUserByEmail(
      `${randomUUID()}@example.com`,
    ),
    null,
  );
});

test("repository detects registered email addresses", async () => {
  const user = await createUser(createTestInput());

  assert.equal(
    await existsByEmail(
      `  ${user.email.toUpperCase()}  `,
    ),
    true,
  );
});

test("repository detects unregistered email addresses", async () => {
  assert.equal(
    await existsByEmail(
      `${randomUUID()}@example.com`,
    ),
    false,
  );
});

/* ==========================================
 * Credential and projection protection
 * ========================================== */

test("created user excludes sensitive internal fields", async () => {
  const user = await createUser(createTestInput());

  const result = user.toObject();

  assert.equal(
    Object.hasOwn(result, "passwordHash"),
    false,
  );

  assert.equal(
    Object.hasOwn(result, "authSessionVersion"),
    false,
  );
});

test("default database queries exclude sensitive fields", async () => {
  const user = await createUser(createTestInput());

  const result = await User.findById(
    user._id,
  ).exec();

  assert.ok(result);
  assert.equal(result.passwordHash, undefined);
  assert.equal(result.authSessionVersion, undefined);
});

test("repository ID lookup excludes sensitive fields", async () => {
  const user = await createUser(createTestInput());

  const result = await findUserById(user._id);

  assert.ok(result);

  const plainUser = result.toObject();

  assert.equal(
    Object.hasOwn(plainUser, "passwordHash"),
    false,
  );

  assert.equal(
    Object.hasOwn(plainUser, "authSessionVersion"),
    false,
  );
});

test("repository email lookup excludes sensitive fields", async () => {
  const user = await createUser(createTestInput());

  const result = await findUserByEmail(user.email);

  assert.ok(result);

  const plainUser = result.toObject();

  assert.equal(
    Object.hasOwn(plainUser, "passwordHash"),
    false,
  );

  assert.equal(
    Object.hasOwn(plainUser, "authSessionVersion"),
    false,
  );
});

test("authentication lookup explicitly retrieves the password hash", async () => {
  const user = await createUser(createTestInput());

  const result = await findUserByEmailWithPassword(
    user.email,
  );

  assert.ok(result);

  assert.equal(result.passwordHash, passwordHash);

  assert.equal(
    Object.hasOwn(
      result.toObject(),
      "authSessionVersion",
    ),
    false,
  );

  assert.equal(
    await argon2.verify(
      result.passwordHash,
      "integration-test-password",
    ),
    true,
  );

  assert.equal(
    await argon2.verify(
      result.passwordHash,
      "incorrect-password",
    ),
    false,
  );
});

test("authentication lookup returns null for unknown users", async () => {
  assert.equal(
    await findUserByEmailWithPassword(
      `${randomUUID()}@example.com`,
    ),
    null,
  );
});

test("MongoDB persists the initial session version", async () => {
  const user = await createUser(createTestInput());

  const result = await User.findById(user._id)
    .select("+authSessionVersion")
    .exec();

  assert.ok(result);
  assert.equal(result.authSessionVersion, 0);
  assert.equal(result.passwordHash, undefined);
});

/* ==========================================
 * Login tracking
 * ========================================== */

test("repository updates the last login timestamp", async () => {
  const user = await createUser(createTestInput());

  assert.equal(user.lastLoginAt, undefined);

  const beforeUpdate = Date.now();

  assert.equal(
    await updateLastLogin(user._id),
    true,
  );

  const result = await findUserById(user._id);

  assert.ok(result);
  assert.ok(result.lastLoginAt instanceof Date);

  assert.ok(
    result.lastLoginAt.getTime() >= beforeUpdate,
  );

  assert.ok(
    result.lastLoginAt.getTime() <= Date.now(),
  );
});

test("repository returns false when updating a missing user", async () => {
  assert.equal(
    await updateLastLogin(new Types.ObjectId()),
    false,
  );
});

test("repository returns false for invalid login update identifiers", async () => {
  assert.equal(
    await updateLastLogin("invalid-id"),
    false,
  );
});

/* ==========================================
 * Public response protection
 * ========================================== */

test("credential document JSON excludes sensitive fields", async () => {
  const user = await createUser(createTestInput());

  const result = await findUserByEmailWithPassword(
    user.email,
  );

  assert.ok(result);

  const serialized = result.toJSON();

  for (const field of [
    "passwordHash",
    "authSessionVersion",
    "__v",
  ]) {
    assert.equal(
      Object.hasOwn(serialized, field),
      false,
    );
  }

  assert.equal(
    JSON.stringify(result).includes(passwordHash),
    false,
  );
});

test("public user mapper safely converts persisted users", async () => {
  const user = await createUser(createTestInput());

  const result = await findUserByEmailWithPassword(
    user.email,
  );

  assert.ok(result);

  assert.deepEqual(toPublicUser(result), {
    id: user._id.toString(),
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    role: USER_ROLES.CUSTOMER,
    status: USER_STATUSES.ACTIVE,
    isEmailVerified: false,
  });
});
