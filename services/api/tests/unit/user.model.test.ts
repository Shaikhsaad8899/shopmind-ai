
import "../setup";

import assert from "node:assert/strict";
import { test } from "node:test";

import {
  USER_ROLES,
  USER_STATUSES,
  USER_DEFAULTS,
} from "../../src/constants/user.constants";

import { User } from "../../src/models/user.model";

import {
  findUserById,
  updateLastLogin,
} from "../../src/repositories/user.repository";

import { toPublicUser } from "../../src/utils/user.util";

/**
 * Test-only user data.
 *
 * The placeholder password hash is never persisted.
 */
const validUserInput = {
  firstName: "Test",
  lastName: "Customer",
  email: "test@example.com",
  passwordHash: "test-only-placeholder-hash",
};

/* ==========================================
 * User constants
 * ========================================== */

test("user roles contain only supported roles", () => {
  assert.deepEqual(Object.values(USER_ROLES), [
    "CUSTOMER",
    "ADMIN",
    "SUPER_ADMIN",
  ]);
});

test("user statuses contain only supported statuses", () => {
  assert.deepEqual(Object.values(USER_STATUSES), [
    "ACTIVE",
    "INACTIVE",
    "SUSPENDED",
  ]);
});

test("user constants define secure account defaults", () => {
  assert.equal(USER_DEFAULTS.ROLE, USER_ROLES.CUSTOMER);
  assert.equal(USER_DEFAULTS.STATUS, USER_STATUSES.ACTIVE);
  assert.equal(USER_DEFAULTS.IS_EMAIL_VERIFIED, false);
  assert.equal(USER_DEFAULTS.AUTH_SESSION_VERSION, 0);
});

/* ==========================================
 * Schema validation and normalization
 * ========================================== */

test("user schema accepts valid user data", () => {
  const user = new User(validUserInput);

  assert.equal(user.validateSync(), undefined);
});

test("user schema trims first and last names", () => {
  const user = new User({
    ...validUserInput,
    firstName: "  Test  ",
    lastName: "  Customer  ",
  });

  assert.equal(user.firstName, "Test");
  assert.equal(user.lastName, "Customer");
});

test("user schema normalizes email addresses", () => {
  const user = new User({
    ...validUserInput,
    email: "  TEST@EXAMPLE.COM  ",
  });

  assert.equal(user.email, "test@example.com");
});

test("user schema applies default account policies", () => {
  const user = new User(validUserInput);

  assert.equal(user.role, USER_ROLES.CUSTOMER);
  assert.equal(user.status, USER_STATUSES.ACTIVE);
  assert.equal(user.isEmailVerified, false);
  assert.equal(user.authSessionVersion, 0);
});

test("user schema accepts all supported roles", () => {
  for (const role of Object.values(USER_ROLES)) {
    const user = new User({
      ...validUserInput,
      role,
    });

    assert.equal(user.validateSync(), undefined);
  }
});

test("user schema accepts all supported statuses", () => {
  for (const status of Object.values(USER_STATUSES)) {
    const user = new User({
      ...validUserInput,
      status,
    });

    assert.equal(user.validateSync(), undefined);
  }
});

const requiredFields = [
  "firstName",
  "lastName",
  "email",
  "passwordHash",
] as const;

for (const field of requiredFields) {
  test(`user schema requires ${field}`, () => {
    const user = new User({
      ...validUserInput,
      [field]: undefined,
    });

    const error = user.validateSync();

    assert.ok(error?.errors[field]);
  });
}

const invalidCases = [
  {
    name: "blank first name",
    field: "firstName",
    value: "   ",
  },
  {
    name: "blank last name",
    field: "lastName",
    value: "   ",
  },
  {
    name: "excessive first name length",
    field: "firstName",
    value: "a".repeat(101),
  },
  {
    name: "excessive last name length",
    field: "lastName",
    value: "a".repeat(101),
  },
  {
    name: "invalid email format",
    field: "email",
    value: "invalid-email",
  },
  {
    name: "excessive email length",
    field: "email",
    value: `${"a".repeat(250)}@example.com`,
  },
  {
    name: "empty password hash",
    field: "passwordHash",
    value: "",
  },
  {
    name: "unsupported role",
    field: "role",
    value: "INVALID_ROLE",
  },
  {
    name: "unsupported status",
    field: "status",
    value: "INVALID_STATUS",
  },
  {
    name: "negative session version",
    field: "authSessionVersion",
    value: -1,
  },
  {
    name: "fractional session version",
    field: "authSessionVersion",
    value: 1.5,
  },
  {
    name: "unsafe session version",
    field: "authSessionVersion",
    value: Number.MAX_SAFE_INTEGER + 1,
  },
  {
    name: "excessive phone length",
    field: "phone",
    value: "1".repeat(33),
  },
  {
    name: "excessive avatar URL length",
    field: "avatarUrl",
    value: "a".repeat(2049),
  },
] as const;

for (const { name, field, value } of invalidCases) {
  test(`user schema rejects ${name}`, () => {
    const user = new User({
      ...validUserInput,
      [field]: value,
    });

    const error = user.validateSync();

    assert.ok(error?.errors[field]);
  });
}

test("user schema accepts optional profile fields", () => {
  const user = new User({
    ...validUserInput,
    phone: "1234567890",
    avatarUrl: "https://example.com/avatar.png",
  });

  assert.equal(user.validateSync(), undefined);
});

test("user schema discards unknown fields", () => {
  const user = new User({
    ...validUserInput,
    unknownField: "unexpected-value",
  });

  assert.equal(
    Object.hasOwn(user.toObject(), "unknownField"),
    false,
  );
});

/* ==========================================
 * Collection and database indexes
 * ========================================== */

test("user model uses the users collection", () => {
  assert.equal(User.collection.name, "users");
});

test("user schema enables automatic timestamps", () => {
  assert.equal(User.schema.options.timestamps, true);
});

test("user schema enables strict mode", () => {
  assert.equal(User.schema.options.strict, true);
  assert.equal(User.schema.options.strictQuery, true);
});

test("user schema declares exactly two custom indexes", () => {
  assert.equal(User.schema.indexes().length, 2);
});

test("user schema declares a unique email index", () => {
  const index = User.schema.indexes().find(
    ([, options]) =>
      options.name === "users_email_unique",
  );

  assert.ok(index);
  assert.deepEqual(index[0], { email: 1 });
  assert.equal(index[1].unique, true);
});

test("user schema declares a compound role and status index", () => {
  const index = User.schema.indexes().find(
    ([, options]) =>
      options.name === "users_role_status_idx",
  );

  assert.ok(index);

  assert.deepEqual(Object.entries(index[0]), [
    ["role", 1],
    ["status", 1],
  ]);

  assert.notEqual(index[1].unique, true);
});

/* ==========================================
 * Sensitive field protection
 * ========================================== */

test("password hash is excluded from default queries", () => {
  assert.equal(
    User.schema.path("passwordHash").options.select,
    false,
  );
});

test("session version is excluded from default queries", () => {
  assert.equal(
    User.schema.path("authSessionVersion").options.select,
    false,
  );
});

test("user JSON serialization excludes sensitive fields", () => {
  const user = new User({
    ...validUserInput,
    authSessionVersion: 5,
    __v: 0,
  });

  const result = user.toJSON();

  for (const field of [
    "passwordHash",
    "authSessionVersion",
    "__v",
  ]) {
    assert.equal(Object.hasOwn(result, field), false);
  }
});

test("JSON stringify does not expose the password hash", () => {
  const user = new User(validUserInput);

  const serialized = JSON.stringify(user);

  assert.equal(
    serialized.includes(validUserInput.passwordHash),
    false,
  );
});

test("JSON serialization preserves the internal document", () => {
  const user = new User({
    ...validUserInput,
    authSessionVersion: 5,
  });

  user.toJSON();

  assert.equal(
    user.passwordHash,
    validUserInput.passwordHash,
  );

  assert.equal(user.authSessionVersion, 5);
});

test("projected hydration does not restore sensitive fields", () => {
  const user = new User(validUserInput);

  const {
    passwordHash: _passwordHash,
    authSessionVersion: _authSessionVersion,
    ...safeFields
  } = user.toObject();

  const hydratedUser = User.hydrate(safeFields, {
    passwordHash: 0,
    authSessionVersion: 0,
  });

  assert.equal(hydratedUser.passwordHash, undefined);
  assert.equal(hydratedUser.authSessionVersion, undefined);
});

/* ==========================================
 * Public user response mapping
 * ========================================== */

test("public user mapper returns approved response fields", () => {
  const user = new User(validUserInput);

  assert.deepEqual(toPublicUser(user), {
    id: user._id.toString(),
    firstName: "Test",
    lastName: "Customer",
    email: "test@example.com",
    role: USER_ROLES.CUSTOMER,
    status: USER_STATUSES.ACTIVE,
    isEmailVerified: false,
  });
});

test("public user mapper excludes internal and optional fields", () => {
  const user = new User({
    ...validUserInput,
    authSessionVersion: 5,
    phone: "1234567890",
    avatarUrl: "https://example.com/avatar.png",
    passwordChangedAt: new Date(),
    lastLoginAt: new Date(),
    emailVerifiedAt: new Date(),
    __v: 0,
  });

  const result = toPublicUser(user);

  const restrictedFields = [
    "_id",
    "passwordHash",
    "authSessionVersion",
    "passwordChangedAt",
    "lastLoginAt",
    "emailVerifiedAt",
    "phone",
    "avatarUrl",
    "createdAt",
    "updatedAt",
    "__v",
  ];

  for (const field of restrictedFields) {
    assert.equal(Object.hasOwn(result, field), false);
  }

  assert.equal(Object.keys(result).length, 7);
});

test("public user mapper supports plain user objects", () => {
  const user = new User(validUserInput);

  assert.deepEqual(
    toPublicUser(user.toObject()),
    toPublicUser(user),
  );
});

test("public user mapper preserves role and account status", () => {
  const user = new User({
    ...validUserInput,
    role: USER_ROLES.ADMIN,
    status: USER_STATUSES.SUSPENDED,
    isEmailVerified: true,
  });

  const result = toPublicUser(user);

  assert.equal(result.role, USER_ROLES.ADMIN);
  assert.equal(result.status, USER_STATUSES.SUSPENDED);
  assert.equal(result.isEmailVerified, true);
});

/* ==========================================
 * Repository input validation
 * ========================================== */

test("repository rejects invalid ObjectIds during lookup", async () => {
  const invalidIds = [
    "",
    "invalid-id",
    "123",
    "zzzzzzzzzzzzzzzzzzzzzzzz",
  ];

  for (const id of invalidIds) {
    assert.equal(await findUserById(id), null);
  }
});

test("repository rejects invalid ObjectIds during login updates", async () => {
  const invalidIds = [
    "",
    "invalid-id",
    "123",
    "zzzzzzzzzzzzzzzzzzzzzzzz",
  ];

  for (const id of invalidIds) {
    assert.equal(await updateLastLogin(id), false);
  }
});
