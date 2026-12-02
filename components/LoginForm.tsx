"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Lock, Mail, UtensilsCrossed, ArrowRight, AlertCircle } from "lucide-react";
import { Spinner } from "./ui";

const DEMO = [
  { role: "Admin", email: "admin@bistro.dev", password: "Admin@123" },
  { role: "Manager", email: "manager@bistro.dev", password: "Manager@123" },
  { role: "Staff", email: "staff@bistro.dev", password: "Staff@123" },
];

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get("next") || "/dashboard";

  const [email, setEmail] = useState("admin@bistro.dev");
  const [password, setPassword] = useState("Admin@123");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Could not sign in. Try again.");
        return;
      }
      router.replace(next);
      router.refresh();
    } catch {
      setError("Network error. Is the server running?");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      {/* Brand panel */}
      <div className="relative hidden overflow-hidden bg-[#0f1419] p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div
          className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full opacity-25 blur-3xl"
          style={{ background: "radial-gradient(circle,#ea580c,transparent 70%)" }}
        />
        <div
          className="pointer-events-none absolute -left-32 bottom-0 h-96 w-96 rounded-full opacity-20 blur-3xl"
          style={{ background: "radial-gradient(circle,#f59e0b,transparent 70%)" }}
        />

        <div className="relative flex items-center gap-2.5">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-[#ea580c]">
            <UtensilsCrossed size={20} strokeWidth={2.4} />
          </div>
          <div className="leading-tight">
            <p className="text-base font-semibold tracking-tight">Mise</p>
            <p className="text-[10px] uppercase tracking-[0.16em] text-white/40">
              Restaurant analytics
            </p>
          </div>
        </div>

        <div className="relative max-w-md">
          <h1 className="text-4xl font-semibold leading-[1.15] tracking-tight">
            Know what&apos;s selling
            <br />
            before you <span className="text-[#fb923c]">reprint the menu.</span>
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-white/55">
            Orders, revenue and food cost in one place — then classify every dish
            as a star, puzzle, plowhorse or dog using real sales data.
          </p>

          <div className="mt-8 grid grid-cols-3 gap-3">
            {[
              { k: "Revenue", v: "Daily trend" },
              { k: "Margins", v: "Per item" },
              { k: "Menu mix", v: "2×2 matrix" },
            ].map((s) => (
              <div key={s.k} className="rounded-xl border border-white/10 bg-white/5 p-3">
                <p className="text-[10px] uppercase tracking-wider text-white/40">
                  {s.k}
                </p>
                <p className="mt-1 text-xs font-medium text-white/85">{s.v}</p>
              </div>
            ))}
          </div>
        </div>

        <p className="relative text-xs text-white/30">
          Database systems project · Next.js · Prisma · PostgreSQL
        </p>
      </div>

      {/* Form panel */}
      <div className="flex items-center justify-center px-5 py-12">
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden">
            <div className="flex items-center gap-2.5">
              <div className="grid h-10 w-10 place-items-center rounded-xl bg-[#ea580c] text-white">
                <UtensilsCrossed size={20} strokeWidth={2.4} />
              </div>
              <p className="text-base font-semibold">Mise</p>
            </div>
          </div>

          <h2 className="text-2xl font-semibold tracking-tight">Sign in</h2>
          <p className="mt-1 text-sm text-gray-500">
            Use your staff account to open the dashboard.
          </p>

          <form onSubmit={submit} className="mt-7 space-y-4">
            <div>
              <label className="label" htmlFor="email">
                Email
              </label>
              <div className="relative">
                <Mail
                  size={16}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                />
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  required
                  className="input pl-9"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@restaurant.com"
                />
              </div>
            </div>

            <div>
              <label className="label" htmlFor="password">
                Password
              </label>
              <div className="relative">
                <Lock
                  size={16}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                />
                <input
                  id="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  className="input pl-9"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                />
              </div>
            </div>

            {error ? (
              <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                <AlertCircle size={14} className="mt-0.5 shrink-0" />
                {error}
              </div>
            ) : null}

            <button type="submit" className="btn btn-primary w-full" disabled={loading}>
              {loading ? <Spinner /> : null}
              {loading ? "Signing in…" : "Sign in"}
              {!loading ? <ArrowRight size={16} /> : null}
            </button>
          </form>

          <div className="mt-8 rounded-xl border border-dashed border-gray-300 bg-white/60 p-3">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-gray-400">
              Demo accounts
            </p>
            <div className="space-y-1.5">
              {DEMO.map((d) => (
                <button
                  key={d.role}
                  type="button"
                  onClick={() => {
                    setEmail(d.email);
                    setPassword(d.password);
                    setError(null);
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-xs hover:bg-gray-50"
                >
                  <span className="font-medium text-gray-700">{d.role}</span>
                  <span className="text-gray-400">{d.email}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
