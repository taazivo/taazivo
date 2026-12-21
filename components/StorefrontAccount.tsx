"use client";

import { useEffect, useId, useRef, useState, type ComponentProps, type FormEvent } from "react";
import { ArrowRight, Crown, Eye, EyeOff, Headset, Heart, LayoutGrid, LockKeyhole, LogOut, Mail, MapPin, Package, Phone, UserRound } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { EmailSession } from "@/lib/emailLink";
import { acceptEmailSession, getAccount, signOutAccount, submitAccount, type AccountMode, type AccountResult } from "@/app/auth/actions";
import { StorefrontDialog } from "@/components/StorefrontParts";
import { adminRoles } from "@/lib/adminPermissions";

export type AccountNotice = EmailSession | "confirmed" | "reset" | "link-error";

const forms = {
  login: { title: "Sign in to Taazivo", subtitle: "Access your orders, saved addresses and faster checkout.", action: "Sign in" },
  register: { title: "Create your Taazivo account", subtitle: "Save addresses, track orders, and checkout faster.", action: "Create account" },
  forgot: { title: "Forgot your password?", subtitle: "Enter your email address to get a password reset link.", action: "Send reset link" },
  reset: { title: "Set a new password", subtitle: "Choose a new password for your Taazivo account.", action: "Update password" },
};

const accountLinks = [
  { label: "My Profile", href: "/account", Icon: UserRound },
  { label: "Saved Addresses", href: "/account/addresses", Icon: MapPin },
  { label: "My Orders", href: "/account/orders", Icon: Package },
  { label: "Wishlist", href: "/shop?wishlist=1", Icon: Heart },
  { label: "Customer Support", href: "/account/support", Icon: Headset },
];

function AccountInput({ title, icon: Icon, type, ...input }: ComponentProps<"input"> & { title: string; icon: typeof Mail }) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const password = type === "password";
  return <div className="storefront-field">
    <label htmlFor={id}>{title}</label>
    <span className="storefront-field-control">
      <Icon aria-hidden="true" />
      <input id={id} type={password && visible ? "text" : type} {...input} />
      {password && <button type="button" className="storefront-field-toggle" disabled={input.disabled}
        aria-label={`${visible ? "Hide" : "Show"} ${title.toLowerCase()}`} aria-pressed={visible}
        onClick={() => setVisible(!visible)}>{visible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}</button>}
    </span>
  </div>;
}

export function StorefrontAccount({ notice, onClose }: { notice: AccountNotice | null; onClose: () => void }) {
  const [link, setLink] = useState(typeof notice === "object" ? notice : null);
  const [mode, setMode] = useState<AccountMode>(notice === "reset" ? "reset" : notice === "link-error" ? "forgot" : "login");
  const sending = useRef(false);
  const [verify, setVerify] = useState(false);
  const [remaining, setRemaining] = useState(0);
  const [email, setEmail] = useState("");
  const [account, setAccount] = useState<AccountResult>({});
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<AccountResult>(
    notice === "link-error" ? { error: "This link has expired or was already used. Enter the email that received it to set a password, or sign in if you already have one." } : {},
  );

  useEffect(() => {
    if (notice === "link-error" || (notice && typeof notice === "object")) {
      setLoading(false);
      return;
    }
    let active = true;
    getAccount().then((account) => {
      if (!active) return;
      setAccount(account);
      if (account.error) setResult(account);
      else if (notice === "reset" && account.email) setEmail(account.email);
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

  useEffect(() => {
    if (!remaining) return;
    const timer = window.setTimeout(() => setRemaining(n=>Math.max(0,n-1)), 1000);
    return () => window.clearTimeout(timer);
  }, [remaining]);

  function showForm(next: AccountMode) {
    setRemaining(0);
    setVerify(false);
    setMode(next);
    setResult({});
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending.current || remaining > 0) return;
    sending.current = true;
    const form = new FormData(event.currentTarget);
    setResult({});
    setPending(true);
    try {
      if (mode === "reset" && email) form.set("expectedEmail", email);
      const response = await submitAccount(verify ? "resend" : mode, form);
      if (response.verification) setVerify(true);
      setRemaining(response.retryAfter ?? 0);
      setResult(response);
      if (response.email) {
        setAccount(response);
        setMode("login");
        if ((/^\/account(?:\/|$)/.test(window.location.pathname) || window.location.pathname === "/checkout")) router.refresh();
      }
    } catch { setResult({ error: "Could not reach the account service. Try again." }); }
    finally { sending.current = false; setPending(false); }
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

  if (link) return <StorefrontDialog onClose={onClose} className="storefront-auth-dialog"
    title={link.type === "invite" ? "Accept team invitation" : "Confirm your email"}
    subtitle="Enter the email address that received this link. Continuing signs you in to that account on this device.">
    <form className="storefront-form" onSubmit={async event => {
      event.preventDefault();
      if (sending.current) return;
      sending.current = true;
      setPending(true);
      try {
        const outcome = await acceptEmailSession(email, link.access, link.refresh);
        if (outcome === "mismatch") {
          setResult({ error: "Use the same email address that received this link." });
          return;
        }
        setLink(null);
        setMode(outcome === "ready" ? "reset" : "forgot");
        setResult(outcome === "ready" ? {} : { error: "This link is no longer valid. Request a new password reset link." });
      } catch {
        setResult({ error: "Could not reach Taazivo. Try again." });
      } finally {
        setPending(false);
        sending.current = false;
      }
    }}>
      <AccountInput title="Email address" icon={Mail} type="email" autoComplete="email" required
        value={email} onChange={event => setEmail(event.target.value)} disabled={pending} maxLength={254} />
      {result.error && <p role="alert" className="site-dialog-error">{result.error}</p>}
      <button className="storefront-button storefront-solid" disabled={pending}>{pending ? "Verifying…" : "Continue"}</button>
    </form>
  </StorefrontDialog>;

  const showAccount = Boolean(account.email) && mode !== "reset";
  const compact = mode === "register" && !showAccount && !verify;
  return <StorefrontDialog title={showAccount ? "Your account" : verify ? "Check your email" : forms[mode].title} onClose={onClose}
    subtitle={showAccount ? undefined : verify ? "Check the inbox and spam folder for "+email : mode === "reset" && email ? "Choose a password for " + email : forms[mode].subtitle}
    className={`storefront-auth-dialog ${showAccount ? "storefront-signed-in" : compact ? "storefront-register" : ""}`}
    art={<div className="storefront-dialog-art storefront-basket-art" aria-hidden="true">
      <img src="/images/taazivo/account/produce-basket.webp" width={540} height={280} alt="" />
      <span className="storefront-art-rays" />
    </div>}>
    {loading ? <p role="status">Loading your account…</p> : showAccount ? <>
      <div className="account-identity storefront-account-identity">
        <span className="account-avatar"><UserRound aria-hidden="true" /></span>
        <div>
          <strong>{account.name || "Taazivo account"}</strong>
          <p className="account-email">{account.email}</p>
        </div>
        {account.staffRole && <span className="account-role"><Crown aria-hidden="true" />{adminRoles[account.staffRole]}</span>}
      </div>
      <div className="storefront-account-links">
        {account.staffRole && <a className="storefront-account-link storefront-solid" href="/admin"><LayoutGrid aria-hidden="true" />Admin Dashboard<ArrowRight aria-hidden="true" /></a>}
        {accountLinks.map(({ label, href, Icon }) => <Link className="storefront-account-link" key={href} href={href}
          onClick={onClose} prefetch={false}><Icon aria-hidden="true" />{label}<ArrowRight aria-hidden="true" /></Link>)}
      </div>
      <div className="storefront-signout"><button className="storefront-button storefront-outline" type="button" disabled={pending}
        onClick={signOut}><LogOut aria-hidden="true" />{pending ? "Signing out…" : "Sign out"}</button></div>
    </> : verify ? <>
      <form className="storefront-form" onSubmit={send}>
        <input type="hidden" name="email" value={email}/>
        {result.message && <p role="status" className="site-dialog-message">{result.message}</p>}
        {result.error && <p role="alert" className="site-dialog-error">{result.error}</p>}
        <button className="storefront-button storefront-solid" disabled={pending || remaining>0}>
          {pending ? "Sending…" : remaining ? "Resend in "+remaining+"s" : "Resend confirmation"}
        </button>
      </form>
      <div className="storefront-auth-switch">
        <button type="button" disabled={pending} onClick={()=>showForm("login")}>Sign in</button>
        <button type="button" disabled={pending} onClick={()=>showForm("register")}>Change email</button>
      </div>
    </> : <>
      <form className="storefront-form" onSubmit={send} key={mode}>
        {compact && <AccountInput title="Full name" icon={UserRound} name="name" autoComplete="name" maxLength={80}
          placeholder="Enter your full name" required disabled={pending} />}
        {mode !== "reset" && <AccountInput title="Email address" icon={Mail} name="email" type="email" autoComplete="email"
          maxLength={254} value={email} placeholder="Enter your email address" onChange={(event) => setEmail(event.target.value)} required disabled={pending} />}
        {compact && <AccountInput title="Mobile number" icon={Phone} name="phone" type="tel" autoComplete="tel-national" inputMode="tel"
          maxLength={24} placeholder="Enter 10-digit mobile number" required disabled={pending} />}
        {mode !== "forgot" && <AccountInput title={mode === "reset" ? "New password" : "Password"} icon={LockKeyhole}
          name="password" type="password" minLength={mode === "login" ? undefined : 8} maxLength={128}
          placeholder={mode === "login" ? "Enter your password" : "Create a password"}
          autoComplete={mode === "login" ? "current-password" : "new-password"} required disabled={pending} />}
        {(compact || mode === "reset") && <AccountInput title={compact ? "Confirm password" : "Confirm new password"} icon={LockKeyhole}
          name="confirmPassword" type="password" minLength={8} maxLength={128} autoComplete="new-password"
          placeholder="Confirm your password" required disabled={pending} />}
        {result.error && <p role="alert" className="site-dialog-error">{result.error}</p>}
        <button className="storefront-button storefront-solid" type="submit" disabled={pending || remaining>0}>{pending ? "Please wait…" : remaining ? "Try again in "+remaining+"s" : forms[mode].action}</button>
      </form>
      {compact && <p className="storefront-legal">By continuing, you agree to our <Link href="/terms-conditions" onClick={onClose}>Terms</Link> &amp; <Link href="/privacy-policy" onClick={onClose}>Privacy Policy</Link>.</p>}
      {mode !== "reset" && <div className="storefront-auth-footer">
        {mode === "login" ? <>
          <div className="storefront-auth-divider">New to Taazivo?</div>
          <div className="storefront-auth-switch"><button type="button" disabled={pending} onClick={() => showForm("register")}>Create an account</button>
            <span aria-hidden="true" /><button type="button" disabled={pending} onClick={() => showForm("forgot")}>Forgot password?</button></div>
        </> : <div className="storefront-auth-switch storefront-back-link">{compact && "Already have an account? "}
          <button type="button" disabled={pending} onClick={() => showForm("login")}>{compact ? "Sign in" : "Back to sign in"}</button></div>}
      </div>}
    </>}
    {showAccount && result.error && <p role="alert" className="site-dialog-error">{result.error}</p>}
    {!verify && result.message && <p role="status" className="site-dialog-message">{result.message}</p>}
  </StorefrontDialog>;
}
