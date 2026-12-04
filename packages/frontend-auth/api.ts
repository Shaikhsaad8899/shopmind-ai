export type AuthClient = "STOREFRONT" | "ADMIN";

export interface Account {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: "CUSTOMER" | "ADMIN" | "SUPER_ADMIN";
}

export class AuthError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

const apiOrigin = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000").replace(/\/$/, "");

export async function authRequest<T>(
  client: AuthClient,
  path: string,
  options: { method?: "POST"; body?: object; csrf?: string } = {},
): Promise<T> {
  const headers: Record<string, string> = { "x-client-type": client };
  if (options.body) headers["content-type"] = "application/json";
  if (options.csrf) headers["x-csrf-token"] = options.csrf;

  const response = await fetch(`${apiOrigin}/api/v1/auth/${path}`, {
    method: options.method ?? "GET",
    headers,
    credentials: "include",
    cache: "no-store",
    redirect: "error",
    body: options.body && JSON.stringify(options.body),
  });
  if (response.status === 204) return undefined as T;

  if (!response.ok) {
    const messages: Record<number, string> = {
      400: "Check the details you entered and try again.",
      401: path === "login" ? "The email or password is incorrect for this app." : "Your session has ended.",
      403: "This request was denied. Reload the page and try again.",
      409: "An account already exists for this email.",
      429: "Too many attempts. Wait a few minutes and try again.",
    };
    throw new AuthError(response.status, messages[response.status] ?? "Authentication is temporarily unavailable. Try again shortly.");
  }
  return response.json() as Promise<T>;
}

export function authMessage(error: unknown) {
  return error instanceof AuthError ? error.message : "Could not connect to the sign-in service. Try again shortly.";
}

type Session = { user: Account };
type Csrf = { csrfToken: string };
const restoring = new Map<AuthClient, Promise<Account | null>>();

async function restore(client: AuthClient): Promise<Account | null> {
  try {
    return (await authRequest<Session>(client, "me")).user;
  } catch (error) {
    if (!(error instanceof AuthError && error.status === 401)) throw error;
  }

  try {
    const { csrfToken } = await authRequest<Csrf>(client, "csrf");
    const { user } = await authRequest<Session>(client, "refresh", { method: "POST", csrf: csrfToken });
    return user;
  } catch (error) {
    if (error instanceof AuthError && error.status === 401) return null;
    throw error;
  }
}

async function withSessionLock<T>(client: AuthClient, operation: () => Promise<T>): Promise<T> {
  // Recheck the current cookies inside the lock so two tabs do not rotate one token.
  return navigator.locks
    ? await navigator.locks.request(`shopmind-session:${client}`, operation)
    : operation();
}

export function currentAccount(client: AuthClient) {
  const active = restoring.get(client);
  if (active) return active;
  const request = withSessionLock(client, () => restore(client)).finally(() => restoring.delete(client));
  restoring.set(client, request);
  return request;
}

export function signIn(client: AuthClient, credentials: { email: string; password: string }) {
  return withSessionLock(client, () => authRequest<Session>(client, "login", {
    method: "POST", body: credentials,
  }));
}

export function signOut(client: AuthClient, allDevices: boolean) {
  return withSessionLock(client, async () => {
    try {
      const { csrfToken } = await authRequest<Csrf>(client, "csrf");
      await authRequest(client, allDevices ? "logout-all" : "logout", { method: "POST", csrf: csrfToken });
    } catch (error) {
      if (!(error instanceof AuthError && error.status === 401)) throw error;
    }
  });
}
