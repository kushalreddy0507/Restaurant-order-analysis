import type { ReactNode } from "react";

export function AuthFrame({ eyebrow, title, detail, children }: { eyebrow: string; title: string; detail: string; children: ReactNode }) {
  return <main className="mg-auth-shell"><header className="mg-auth-brand"><span className="mg-brand-mark"><span>m</span></span><span><strong>mise<span>.</span></strong><small>RESTAURANT STUDIO</small></span><span className="mg-auth-brand-note">A TABLE FOR YOU</span></header><section className="mg-auth-card"><span className="mg-kicker">{eyebrow}</span><h1>{title}</h1><p className="mg-auth-detail">{detail}</p>{children}</section><footer className="mg-auth-footer">Thoughtfully prepared, securely served.</footer></main>;
}
