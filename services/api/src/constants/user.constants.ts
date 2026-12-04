
/**
 * User domain constants.
 *
 * Defines supported user roles, account statuses,
 * and default account policies.
 */

export const USER_ROLES = {
  CUSTOMER: "CUSTOMER",
  ADMIN: "ADMIN",
  SUPER_ADMIN: "SUPER_ADMIN",
} as const;

export const USER_STATUSES = {
  ACTIVE: "ACTIVE",
  INACTIVE: "INACTIVE",
  SUSPENDED: "SUSPENDED",
} as const;

export const USER_DEFAULTS = {
  ROLE: USER_ROLES.CUSTOMER,
  STATUS: USER_STATUSES.ACTIVE,
  IS_EMAIL_VERIFIED: false,
  AUTH_SESSION_VERSION: 0,
} as const;
