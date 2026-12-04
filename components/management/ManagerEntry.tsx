"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { AuthFrame } from "@/components/auth/AuthFrame";

const ManagerDemo = dynamic(() => import("./ManagerDemo").then((module) => module.ManagerDemo), {
  loading: () => <div className="mg-loading" role="status">Opening manager demo…</div>,
});

const DEMO_RESTAURANT_CODE = "MISE-DEMO";

export function ManagerEntry() {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [opened, setOpened] = useState(false);

  function openDemo(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (code.trim().toUpperCase() !== DEMO_RESTAURANT_CODE) {
      setError(`Enter ${DEMO_RESTAURANT_CODE} to open the sample restaurant.`);
      return;
    }
    setOpened(true);
    setError("");
  }

  if (opened) return <ManagerDemo onExit={() => { setOpened(false); setCode(""); }} />;

  return <AuthFrame eyebrow="MANAGER ACCESS" title="Open the manager workspace" detail="Try revenue, customers, menus, orders, and payments with a sample restaurant group.">
    <p className="mt-4 rounded-lg border border-[var(--line)] p-3">Demo restaurant code <strong className="ml-2 font-mono">{DEMO_RESTAURANT_CODE}</strong></p>
    <form className="mg-auth-form" onSubmit={openDemo}>
      <label className="mg-auth-field"><span>Restaurant code</span><span className="mg-auth-input"><input value={code} onChange={(event) => { setCode(event.target.value); setError(""); }} autoComplete="off" autoCapitalize="characters" spellCheck={false} required maxLength={40} /></span></label>
      {error ? <p className="mg-auth-notice error" role="alert">{error}</p> : null}
      <button className="mg-auth-submit" type="submit">Open manager demo</button>
    </form>
    <p className="mg-auth-switch"><Link href="/management/sign-in?next=%2Fmanagement%2Fmanager">Sign in to live management</Link></p>
    <p className="mg-auth-switch"><Link href="/management/entry">Back to sign-in options</Link></p>
  </AuthFrame>;
}
