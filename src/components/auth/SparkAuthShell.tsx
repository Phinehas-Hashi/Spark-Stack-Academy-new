"use client";

import Link from "next/link";
import { useId, type ReactNode } from "react";

export function SparkAuthBackdrop() {
  const gradientId = useId().replace(/:/g, "");
  return (
    <div aria-hidden="true" className="ssa-auth-atmosphere">
      <div className="ssa-auth-orb ssa-auth-orb-one" />
      <div className="ssa-auth-orb ssa-auth-orb-two" />
      <svg className="ssa-auth-waves" viewBox="0 0 1440 900" preserveAspectRatio="none">
        <defs>
          <linearGradient id={gradientId} x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" stopColor="#d6b779" stopOpacity="0" />
            <stop offset=".25" stopColor="#d6b779" stopOpacity=".38" />
            <stop offset=".55" stopColor="#f0d48f" stopOpacity=".72" />
            <stop offset=".82" stopColor="#b88c43" stopOpacity=".35" />
            <stop offset="1" stopColor="#d6b779" stopOpacity="0" />
          </linearGradient>
        </defs>
        {Array.from({ length: 9 }, (_, i) => {
          const y = 265 + i * 34;
          const lift = 38 + i * 3;
          return (
            <path
              key={i}
              d={`M -80 ${y} C 180 ${y - lift}, 260 ${y + lift}, 500 ${y} S 820 ${y - lift * 1.2}, 1080 ${y} S 1320 ${y + lift}, 1520 ${y - 12}`}
              fill="none"
              stroke={`url(#${gradientId})`}
              strokeWidth={i % 3 === 0 ? "1.5" : "1"}
              className={`ssa-auth-wave ssa-auth-wave-${i % 3}`}
              style={{ animationDelay: `${i * -1.7}s` }}
            />
          );
        })}
      </svg>
      <div className="ssa-auth-grain" />
    </div>
  );
}

export function SparkAuthShell({ children, mode = "login", showHeaderLink = true }: { children: ReactNode; mode?: "login" | "signup"; showHeaderLink?: boolean }) {
  return (
    <main className="ssa-auth-page">
      <SparkAuthBackdrop />
      <div className="ssa-auth-wrap">
        <header className="ssa-auth-header">
          <Link href="/" className="ssa-auth-brand" aria-label="Spark Stack Academy home">
            <img src="/brand/academy-mark.svg" alt="" aria-hidden="true" className="ssa-auth-brand-mark"/>
            <span>SPARK STACK <b>ACADEMY</b></span>
          </Link>
          {showHeaderLink && (
            <Link href={mode === "login" ? "/signup" : "/login"} className="ssa-auth-header-link">
              {mode === "login" ? "Create an account" : "Already a member? Sign in"} <span aria-hidden="true">↗</span>
            </Link>
          )}
        </header>
        {children}
        <footer className="ssa-auth-footer">LEARN. CONNECT. BUILD. WORK. PAY. LAUNCH.</footer>
      </div>
    </main>
  );
}

export function SparkAuthTransition({ step }: { step: "verified" | "workspace" }) {
  return (
    <div className="ssa-auth-transition" role="status" aria-live="polite">
      <SparkAuthBackdrop />
      <div className="ssa-auth-transition-content">
        <img src="/brand/academy-mark.svg" alt="" aria-hidden="true" className="ssa-auth-transition-seal"/>
        <p className="ssa-auth-kicker">SPARK STACK ACADEMY</p>
        <h2>{step === "verified" ? "Identity confirmed" : "Preparing your workspace"}</h2>
        <p>{step === "verified" ? "Your secure session is established." : "Verifying your Academy access and preparing your portal."}</p>
        <div className="ssa-auth-progress"><span /></div>
        <small>{step === "verified" ? "SECURE SIGN-IN COMPLETE" : "PLEASE WAIT · SECURE PORTAL ROUTING"}</small>
      </div>
    </div>
  );
}
