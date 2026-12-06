import Link from "next/link";
import { LoginForm } from "@/components/auth/LoginForm";
import { SparkAuthShell } from "@/components/auth/SparkAuthShell";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ portal?: string }> }) {
  const { portal } = await searchParams;
  const portalLabel = portal ? portal.replace(/[-_]/g, " ").toUpperCase() : "YOUR ACADEMY";
  return (
    <SparkAuthShell mode="login">
      <section className="ssa-auth-card">
        <div className="ssa-auth-card-inner">
          <nav className="ssa-auth-tabs" aria-label="Account access">
            <span className="ssa-auth-tab ssa-auth-tab-active" aria-current="page">Sign in</span>
            <Link href="/signup" className="ssa-auth-tab">Create account</Link>
          </nav>
          <p className="ssa-auth-kicker">SECURE ACCESS · {portalLabel}</p>
          <h1 className="ssa-auth-heading">Welcome back.</h1>
          <p className="ssa-auth-description">Sign in to continue learning, teaching and building with Spark Stack Academy.</p>
          <div className="ssa-auth-form">
            <LoginForm />
          </div>
          <p className="mt-7 text-center text-xs text-white/45">Protected Academy access · Your account determines your workspace.</p>
        </div>
      </section>
    </SparkAuthShell>
  );
}
