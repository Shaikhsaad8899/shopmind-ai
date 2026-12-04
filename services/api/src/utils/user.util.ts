
import type {
  IUser,
  PublicUser,
} from "../types/user.types";

/**
 * Minimum user fields required for safe API serialization.
 */
type PublicUserSource = Pick<
  IUser,
  | "_id"
  | "firstName"
  | "lastName"
  | "email"
  | "role"
  | "status"
  | "isEmailVerified"
>;

/**
 * Convert an internal user object into a safe API response.
 *
 * Only explicitly approved public fields are returned.
 * Sensitive credentials and internal authentication
 * metadata must never be included.
 */
export function toPublicUser(
  user: PublicUserSource,
): PublicUser {
  return {
    id: user._id.toString(),
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    role: user.role,
    status: user.status,
    isEmailVerified: user.isEmailVerified,
  };
}
