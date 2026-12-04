"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { ArrowRight, CircleCheck, LockKeyhole, Mail, UserRound } from "lucide-react";
import { useAuth } from "./AuthContext";
import { apiClient, apiErrorMessage } from "@/lib/management/api-client";

function AuthFrame({ eyebrow, title, detail, children }: { eyebrow: string; title: string; detail: string; children: ReactNode }) {
  return <main className="mg-auth-shell"><header className="mg-auth-brand"><span className="mg-brand-mark"><span>m</span></span><span><strong>mise<span>.</span></strong><small>RESTAURANT STUDIO</small></span><span className="mg-auth-brand-note">A TABLE FOR YOU</span></header><section className="mg-auth-card"><span className="mg-kicker">{eyebrow}</span><h1>{title}</h1><p className="mg-auth-detail">{detail}</p>{children}</section><footer className="mg-auth-footer">Thoughtfully prepared, securely served.</footer></main>;
}

function AuthField({ label, type, value, onChange, autoComplete, placeholder }: { label: string; type: string; value: string; onChange: (value: string) => void; autoComplete: string; placeholder: string }) {
  const Icon = type === "email" ? Mail : type === "password" ? LockKeyhole : UserRound;
  return <label className="mg-auth-field"><span>{label}</span><span className="mg-auth-input"><Icon size={16} /><input type={type} value={value} onChange={(event) => onChange(event.target.value)} autoComplete={autoComplete} placeholder={placeholder} required minLength={type === "password" ? 8 : undefined} /></span></label>;
}

function AuthNotice({ message, success = false }: { message: string; success?: boolean }) {
  return message ? <div className={`mg-auth-notice ${success ? "success" : "error"}`} role="status">{success ? <CircleCheck size={16} /> : null}{message}</div> : null;
}

export function SignInForm() {
  const { login } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault(); setError(""); setBusy(true);
    try { await login(email, password); router.replace(params.get("next") || "/management"); router.refresh(); }
    catch (cause) { setError(apiErrorMessage(cause, "We could not sign you in. Check your details and try again.")); }
    finally { setBusy(false); }
  }
  return <AuthFrame eyebrow="WELCOME BACK" title="Come on in." detail="Sign in to your restaurant and continue where you left off."><form className="mg-auth-form" onSubmit={submit}><AuthField label="Email address" type="email" value={email} onChange={setEmail} autoComplete="email" placeholder="you@example.com" /><AuthField label="Password" type="password" value={password} onChange={setPassword} autoComplete="current-password" placeholder="At least 8 characters" /><div className="mg-auth-inline"><Link href="/management/forgot-password">Forgot password?</Link></div><AuthNotice message={error} /><button className="mg-auth-submit" type="submit" disabled={busy}>{busy ? "Signing in…" : "Sign in"}<ArrowRight size={16} /></button></form><p className="mg-auth-switch">New to Mise? <Link href="/management/register">Create an account</Link></p></AuthFrame>;
}

export function RegisterForm() {
  const { register } = useAuth(); const router = useRouter();
  const [name, setName] = useState(""); const [email, setEmail] = useState(""); const [password, setPassword] = useState(""); const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) { event.preventDefault(); setError(""); setBusy(true); try { await register(name, email, password); router.replace("/management"); router.refresh(); } catch (cause) { setError(apiErrorMessage(cause, "We could not create your account. Try again.")); } finally { setBusy(false); } }
  return <AuthFrame eyebrow="A PLACE AT THE TABLE" title="Create your account." detail="Join the dining room and keep your favourites, reservations, and orders together."><form className="mg-auth-form" onSubmit={submit}><AuthField label="Your name" type="text" value={name} onChange={setName} autoComplete="name" placeholder="Full name" /><AuthField label="Email address" type="email" value={email} onChange={setEmail} autoComplete="email" placeholder="you@example.com" /><AuthField label="Password" type="password" value={password} onChange={setPassword} autoComplete="new-password" placeholder="At least 8 characters" /><AuthNotice message={error} /><button className="mg-auth-submit" type="submit" disabled={busy}>{busy ? "Creating account…" : "Create account"}<ArrowRight size={16} /></button></form><p className="mg-auth-switch">Already with us? <Link href="/management/sign-in">Sign in</Link></p></AuthFrame>;
}

export function ForgotPasswordForm() {
  const [email, setEmail] = useState(""); const [message, setMessage] = useState(""); const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) { event.preventDefault(); setError(""); setMessage(""); setBusy(true); try { const { data } = await apiClient.post<{ message: string }>("/auth/forgot-password", { email }); setMessage(data.message); } catch (cause) { setError(apiErrorMessage(cause, "We could not send the reset email. Try again shortly.")); } finally { setBusy(false); } }
  return <AuthFrame eyebrow="ACCOUNT RECOVERY" title="A fresh start." detail="Enter the email address on your account. We’ll send a one-time link that expires in 15 minutes."><form className="mg-auth-form" onSubmit={submit}><AuthField label="Email address" type="email" value={email} onChange={setEmail} autoComplete="email" placeholder="you@example.com" /><AuthNotice message={error} /><AuthNotice message={message} success /><button className="mg-auth-submit" type="submit" disabled={busy}>{busy ? "Sending…" : "Send reset link"}<ArrowRight size={16} /></button></form><p className="mg-auth-switch"><Link href="/management/sign-in">Back to sign in</Link></p></AuthFrame>;
}

export function ResetPasswordForm() {
  const params = useSearchParams(); const router = useRouter();
  const [password, setPassword] = useState(""); const [message, setMessage] = useState(""); const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) { event.preventDefault(); setError(""); setMessage(""); setBusy(true); try { const { data } = await apiClient.post<{ message: string }>("/auth/reset-password", { token: params.get("token"), password }); setMessage(data.message); window.setTimeout(() => router.replace("/management/sign-in"), 1200); } catch (cause) { setError(apiErrorMessage(cause, "This link is invalid or expired. Request a new one.")); } finally { setBusy(false); } }
  return <AuthFrame eyebrow="PASSWORD RESET" title="Set a new password." detail="Choose a password with at least eight characters."><form className="mg-auth-form" onSubmit={submit}><AuthField label="New password" type="password" value={password} onChange={setPassword} autoComplete="new-password" placeholder="At least 8 characters" /><AuthNotice message={error} /><AuthNotice message={message} success /><button className="mg-auth-submit" type="submit" disabled={busy}>{busy ? "Updating…" : "Update password"}<ArrowRight size={16} /></button></form><p className="mg-auth-switch"><Link href="/management/sign-in">Back to sign in</Link></p></AuthFrame>;
}
