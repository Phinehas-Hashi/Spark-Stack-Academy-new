import Link from "next/link";
import { LoginForm } from "@/components/auth/LoginForm";
import { SparkAuthShell } from "@/components/auth/SparkAuthShell";

export default function PrivateStaffLogin() {
  return (
    <SparkAuthShell mode="login" showHeaderLink={false}>
      <section className="ssa-auth-card">
        <div className="ssa-auth-card-inner">
          <p className="ssa-auth-kicker">RESTRICTED · FOUNDER AND ADMINISTRATOR ACCESS</p>
          <h1 className="ssa-auth-heading">Private sign in.</h1>
          <p className="ssa-auth-description">This secure entry is reserved for active Founder and Administrator profiles. Public student and instructor accounts cannot use this portal.</p>
          <div className="ssa-auth-form">
            <LoginForm privateAccess />
          </div>
          <p className="mt-7 text-center text-xs text-white/45"><Link href="/" className="ssa-auth-inline-link">Return to Academy</Link></p>
        </div>
      </section>
    </SparkAuthShell>
  );
}
