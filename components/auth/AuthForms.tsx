"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useId, useState, type FormEvent } from "react";
import { ArrowRight, CircleCheck, Eye, EyeOff, LockKeyhole, Mail, UserRound } from "lucide-react";
import { useAuth } from "./AuthContext";
import { AuthFrame } from "./AuthFrame";
import { apiClient, apiErrorMessage } from "@/lib/management/api-client";
import styles from "./auth-frame.module.css";

function AuthField({ label, type, value, onChange, autoComplete, placeholder }: { label: string; type: string; value: string; onChange: (value: string) => void; autoComplete: string; placeholder?: string }) {
  const id = useId();
  const [showPassword, setShowPassword] = useState(false);
  const isPassword = type === "password";
  const Icon = type === "email" ? Mail : isPassword ? LockKeyhole : UserRound;

  return (
    <div className="mg-auth-field">
      <label htmlFor={id}>{label}</label>
      <div className="mg-auth-input">
        <Icon size={16} aria-hidden="true" />
        <input id={id} type={showPassword ? "text" : type} value={value} onChange={(event) => onChange(event.target.value)} autoComplete={autoComplete} placeholder={placeholder} required minLength={isPassword ? 8 : undefined} />
        {isPassword ? (
          <button type="button" className={styles.passwordToggle} aria-label={showPassword ? "Hide password" : "Show password"} aria-controls={id} onClick={() => setShowPassword(!showPassword)}>
            {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
          </button>
        ) : null}
      </div>
    </div>
  );
}

function AuthNotice({ message, success = false }: { message: string; success?: boolean }) {
  return message ? <div className={`mg-auth-notice ${success ? "success" : "error"}`} role="status">{success ? <CircleCheck size={16} /> : null}{message}</div> : null;
}

export function SignInForm() {
  const { login } = useAuth();
  const destination = useSearchParams().get("next");
  const managerSignIn = destination === "/management/manager" || destination === "/management/analytics" || destination === "/management/workspace";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault(); setError(""); setBusy(true);
    try { await login(email, password); }
    catch (cause) { setError(apiErrorMessage(cause, "We could not sign you in. Check your details and try again.")); }
    finally { setBusy(false); }
  }
  return (
    <AuthFrame title={managerSignIn ? "Manager sign in" : "Customer sign in"} detail={managerSignIn ? "Use your manager or admin account to open your restaurant workspace." : "Book a table, order food, or check your orders."}>
      <form className="mg-auth-form" onSubmit={submit}>
        <AuthField label="Email address" type="email" value={email} onChange={setEmail} autoComplete="email" placeholder="you@example.com" />
        <AuthField label="Password" type="password" value={password} onChange={setPassword} autoComplete="current-password" />
        <div className="mg-auth-inline"><Link href="/management/forgot-password">Forgot password?</Link></div>
        <AuthNotice message={error} />
        <button className="mg-auth-submit" type="submit" disabled={busy}>{busy ? "Signing in…" : "Sign in"}<ArrowRight size={16} aria-hidden="true" /></button>
      </form>
      {managerSignIn ? (
        <>
          <p className="mg-auth-switch"><Link href="/management/manager-entry">Try the manager demo</Link></p>
          <p className="mg-auth-switch"><Link href="/management/sign-in">Switch to customer sign in</Link></p>
        </>
      ) : (
        <>
          <p className="mg-auth-switch">New to Mise? <Link href="/management/register">Create an account</Link></p>
          <p className="mg-auth-switch"><Link href="/management/sign-in?next=%2Fmanagement%2Fmanager">Switch to manager sign in</Link></p>
        </>
      )}
    </AuthFrame>
  );
}

export function RegisterForm() {
  const { register } = useAuth(); const router = useRouter();
  const [name, setName] = useState(""); const [email, setEmail] = useState(""); const [password, setPassword] = useState(""); const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) { event.preventDefault(); setError(""); setBusy(true); try { await register(name, email, password); router.replace("/management"); router.refresh(); } catch (cause) { setError(apiErrorMessage(cause, "We could not create your account. Try again.")); } finally { setBusy(false); } }
  return <AuthFrame title="Create your account" detail="Keep your favourites, reservations, and orders together."><form className="mg-auth-form" onSubmit={submit}><AuthField label="Your name" type="text" value={name} onChange={setName} autoComplete="name" placeholder="Full name" /><AuthField label="Email address" type="email" value={email} onChange={setEmail} autoComplete="email" placeholder="you@example.com" /><AuthField label="Password" type="password" value={password} onChange={setPassword} autoComplete="new-password" placeholder="At least 8 characters" /><AuthNotice message={error} /><button className="mg-auth-submit" type="submit" disabled={busy}>{busy ? "Creating account…" : "Create account"}<ArrowRight size={16} /></button></form><p className="mg-auth-switch">Already with us? <Link href="/management/sign-in">Sign in</Link></p></AuthFrame>;
}

export function ForgotPasswordForm() {
  const [email, setEmail] = useState(""); const [message, setMessage] = useState(""); const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) { event.preventDefault(); setError(""); setMessage(""); setBusy(true); try { const { data } = await apiClient.post<{ message: string }>("/auth/forgot-password", { email }); setMessage(data.message); } catch (cause) { setError(apiErrorMessage(cause, "We could not send the reset email. Try again shortly.")); } finally { setBusy(false); } }
  return <AuthFrame title="Reset your password" detail="Enter your account email. We’ll send a one-time link that expires in 15 minutes."><form className="mg-auth-form" onSubmit={submit}><AuthField label="Email address" type="email" value={email} onChange={setEmail} autoComplete="email" placeholder="you@example.com" /><AuthNotice message={error} /><AuthNotice message={message} success /><button className="mg-auth-submit" type="submit" disabled={busy}>{busy ? "Sending…" : "Send reset link"}<ArrowRight size={16} /></button></form><p className="mg-auth-switch"><Link href="/management/sign-in">Back to sign in</Link></p></AuthFrame>;
}

export function ResetPasswordForm() {
  const params = useSearchParams(); const router = useRouter();
  const [password, setPassword] = useState(""); const [message, setMessage] = useState(""); const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) { event.preventDefault(); setError(""); setMessage(""); setBusy(true); try { const { data } = await apiClient.post<{ message: string }>("/auth/reset-password", { token: params.get("token"), password }); setMessage(data.message); window.setTimeout(() => router.replace("/management/sign-in"), 1200); } catch (cause) { setError(apiErrorMessage(cause, "This link is invalid or expired. Request a new one.")); } finally { setBusy(false); } }
  return <AuthFrame title="Set a new password." detail="Choose a password with at least eight characters."><form className="mg-auth-form" onSubmit={submit}><AuthField label="New password" type="password" value={password} onChange={setPassword} autoComplete="new-password" placeholder="At least 8 characters" /><AuthNotice message={error} /><AuthNotice message={message} success /><button className="mg-auth-submit" type="submit" disabled={busy}>{busy ? "Updating…" : "Update password"}<ArrowRight size={16} /></button></form><p className="mg-auth-switch"><Link href="/management/sign-in">Back to sign in</Link></p></AuthFrame>;
}
