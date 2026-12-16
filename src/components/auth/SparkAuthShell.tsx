"use client";

import Link from "next/link";
import { type ReactNode } from "react";

export function SparkAuthBackdrop() {
  return (
    <div aria-hidden="true" className="ssa-auth-atmosphere">
      <div className="ssa-auth-light ssa-auth-light-one" />
      <div className="ssa-auth-light ssa-auth-light-two" />
      <div className="ssa-auth-grid" />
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
