"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { authMessage, authRequest, currentAccount, signIn, signOut, type Account, type AuthClient } from "./api";
import styles from "./screens.module.css";

function Shell({ client, children }: { client: AuthClient; children: ReactNode }) {
  return (
    <main className={styles.shell} data-client={client}>
      <div className={styles.frame}>
        <header className={styles.header}>
          <Link href="/" className={styles.brand}>ShopMind AI</Link>
          <span>{client === "ADMIN" ? "Administration" : "Storefront"}</span>
        </header>
        <section className={styles.panel}>{children}</section>
      </div>
    </main>
  );
}

export function SignInScreen({ client, accountPath, register = false }: {
  client: AuthClient;
  accountPath: string;
  register?: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [registered, setRegistered] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError("");
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");
    const creating = register && !registered;
    const firstName = String(form.get("firstName") ?? "").trim();
    const lastName = String(form.get("lastName") ?? "").trim();
    if (creating) {
      const length = Array.from(password).length;
      if (!firstName || !lastName || length < 15 || length > 128 || /[\uD800-\uDFFF]/u.test(password)) {
        setError("Enter both names and use a password with 15 to 128 valid Unicode characters.");
        return;
      }
    }

    setBusy(true);
    try {
      if (creating) {
        await authRequest(client, "register", {
          method: "POST", body: { firstName, lastName, email, password },
        });
        setRegistered(true);
      }
      await signIn(client, { email, password });
      router.replace(accountPath);
    } catch (error) {
      setError(authMessage(error));
    } finally {
      setBusy(false);
    }
  }

  const creating = register && !registered;
  return (
    <Shell client={client}>
      <h1>{creating ? "Create your account" : client === "ADMIN" ? "Admin sign-in" : "Sign in"}</h1>
      {registered && <p role="status">Your account was created. You can sign in now.</p>}
      <form className={styles.form} onSubmit={submit}>
        {creating && (
          <div className={styles.names}>
            <label>First name<input name="firstName" autoComplete="given-name" maxLength={100} required /></label>
            <label>Last name<input name="lastName" autoComplete="family-name" maxLength={100} required /></label>
          </div>
        )}
        <label>Email<input name="email" type="email" autoComplete="username" maxLength={254} required /></label>
        <label>Password<input name="password" type="password" autoComplete={creating ? "new-password" : "current-password"}
          maxLength={1024} aria-describedby={creating ? "password-help" : undefined} required /></label>
        {creating && <p id="password-help" className={styles.hint}>Use 15 to 128 characters. Spaces are allowed.</p>}
        {error && <p className={styles.error} role="alert">{error}</p>}
        <button type="submit" disabled={busy}>{busy ? "Please wait…" : creating ? "Create account" : "Sign in"}</button>
      </form>
      {client === "STOREFRONT" && (
        <p className={styles.switcher}>
          {register ? <Link href="/login">Back to sign in</Link> : <Link href="/register">Create an account</Link>}
        </p>
      )}
    </Shell>
  );
}

export function AccountScreen({ client }: { client: AuthClient }) {
  const router = useRouter();
  const [account, setAccount] = useState<Account | null>(null);
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    async function check() {
      try {
        const user = await currentAccount(client);
        if (!active) return;
        setAccount(user);
        setError("");
        if (!user) router.replace("/login");
      } catch (error) {
        if (active) {
          setAccount(null);
          setError(authMessage(error));
        }
      }
    }

    void check();
    const checkWhenVisible = () => {
      if (document.visibilityState === "visible") void check();
    };
    const timer = window.setInterval(checkWhenVisible, 60_000);
    document.addEventListener("visibilitychange", checkWhenVisible);
    window.addEventListener("pageshow", checkWhenVisible);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", checkWhenVisible);
      window.removeEventListener("pageshow", checkWhenVisible);
    };
  }, [attempt, client, router]);

  async function logout(allDevices: boolean) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await signOut(client, allDevices);
      setAccount(null);
      router.replace("/login");
    } catch (error) {
      setError(authMessage(error));
      setBusy(false);
    }
  }

  return (
    <Shell client={client}>
      <h1>{client === "ADMIN" ? "Admin dashboard" : "Your account"}</h1>
      {error && <p className={styles.error} role="alert">{error}</p>}
      {account ? (
        <>
          <dl className={styles.details}>
            <dt>Name</dt><dd>{account.firstName} {account.lastName}</dd>
            <dt>Email</dt><dd>{account.email}</dd>
            {client === "ADMIN" && <><dt>Role</dt><dd>{account.role === "SUPER_ADMIN" ? "Super admin" : "Admin"}</dd></>}
          </dl>
          <div className={styles.actions}>
            <button type="button" disabled={busy} onClick={() => void logout(false)}>Sign out</button>
            <button type="button" className={styles.secondary} disabled={busy}
              onClick={() => void logout(true)}>Sign out everywhere</button>
          </div>
        </>
      ) : error ? (
        <button type="button" onClick={() => { setError(""); retry((value) => value + 1); }}>Try again</button>
      ) : (
        <p role="status">Checking your session…</p>
      )}
    </Shell>
  );
}
