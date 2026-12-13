"use client";

import { useEffect, useState, type FormEvent } from "react";
import { LayoutDashboard, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { getAccount, signOutAccount, submitAccount, type AccountMode, type AccountResult } from "@/app/auth/actions";
import { StorefrontDialog } from "@/components/StorefrontParts";
import { adminRoles } from "@/lib/adminPermissions";

export type AccountNotice = "confirmed" | "reset" | "link-error";

const forms = {
  login: { title: "Sign in", action: "Sign in" },
  register: { title: "Create an account", action: "Create account" },
  forgot: { title: "Forgot your password?", action: "Send reset link" },
  reset: { title: "Set a new password", action: "Update password" },
};

export function StorefrontAccount({ notice, onClose }: { notice: AccountNotice | null; onClose: () => void }) {
  const [mode, setMode] = useState<AccountMode>(notice === "reset" ? "reset" : "login");
  const [email, setEmail] = useState("");
  const [account, setAccount] = useState<AccountResult>({});
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<AccountResult>(
    notice === "link-error" ? { error: "This link expired or could not be verified. Sign in or request a new reset link." } : {},
  );

  useEffect(() => {
    let active = true;
    getAccount().then((account) => {
      if (!active) return;
      setAccount(account);
      if (account.error) setResult(account);
      else if (notice === "confirmed" && account.email) setResult({ message: "Your email is confirmed." });
      else if (notice === "reset" && !account.email) {
        setMode("forgot");
        setResult({ error: "Your reset session has expired. Request a new link." });
      }
    }).catch(() => {
      if (active) setResult({ error: "Could not load your account. Try again." });
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [notice]);

  function showForm(next: AccountMode) {
    setMode(next);
    setResult({});
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    try {
      const response = await submitAccount(mode, form);
      setResult(response);
      if (response.email) {
        setAccount(response);
        setMode("login");
        if ((/^\/account(?:\/|$)/.test(window.location.pathname) || window.location.pathname === "/checkout")) router.refresh();
      }
    } catch { setResult({ error: "Could not reach the account service. Try again." }); }
    finally { setPending(false); }
  }

  async function signOut() {
    setPending(true);
    try {
      const response = await signOutAccount();
      setResult(response);
      if (!response.error) {
        setAccount({});
        if ((/^\/account(?:\/|$)/.test(window.location.pathname) || window.location.pathname === "/checkout")) router.refresh();
      }
    } catch { setResult({ error: "Could not sign out. Try again." }); }
    finally { setPending(false); }
  }

  const showAccount = Boolean(account.email) && mode !== "reset";
  return <StorefrontDialog title={showAccount ? "Your account" : forms[mode].title} onClose={onClose} className="account-dialog">
    {loading ? <p role="status">Loading your account…</p> : showAccount ? <>
      <div className="account-identity">
        <span className="account-avatar"><UserRound aria-hidden="true" /></span>
        <div>
          <strong>{account.name || "Taazivo account"}</strong>
          <p className="account-email">{account.email}</p>
        </div>
        {account.staffRole && <span className="account-role">{adminRoles[account.staffRole]}</span>}
      </div>
      <div className="account-links">
        {account.staffRole && <a className="home-button home-primary" href="/admin"><LayoutDashboard aria-hidden="true" />Admin Dashboard</a>}
        <a className={account.staffRole ? "home-button home-secondary" : "home-button home-primary"} href="/account">My Profile</a>
        <button className="home-button home-secondary" type="button" disabled={pending} onClick={signOut}>{pending ? "Signing out…" : "Sign out"}</button>
      </div>
    </> : <>
      <form className="account-form" onSubmit={send} key={mode}>
        {mode !== "reset" && <label>Email address
          <input name="email" type="email" autoComplete="email" maxLength={254} value={email}
            onChange={(event) => setEmail(event.target.value)} required autoFocus disabled={pending} />
        </label>}
        {mode !== "forgot" && <label>{mode === "reset" ? "New password" : "Password"}
          <input name="password" type="password" minLength={mode === "login" ? undefined : 8} maxLength={128}
            autoComplete={mode === "login" ? "current-password" : "new-password"} required autoFocus={mode === "reset"} disabled={pending} />
        </label>}
        {mode === "reset" && <label>Confirm new password
          <input name="confirmPassword" type="password" minLength={8} maxLength={128} autoComplete="new-password" required disabled={pending} />
        </label>}
        <button className="home-button home-primary" type="submit" disabled={pending}>{pending ? "Please wait…" : forms[mode].action}</button>
      </form>
      {mode !== "reset" && <div className="account-links">
        {mode === "login" ? <>
          <button type="button" disabled={pending} onClick={() => showForm("register")}>Create an account</button>
          <button type="button" disabled={pending} onClick={() => showForm("forgot")}>Forgot password?</button>
        </> : <button type="button" disabled={pending} onClick={() => showForm("login")}>Back to sign in</button>}
      </div>}
    </>}
    {result.error && <p role="alert" className="site-dialog-error">{result.error}</p>}
    {result.message && <p role="status" className="site-dialog-message">{result.message}</p>}
  </StorefrontDialog>;
}
