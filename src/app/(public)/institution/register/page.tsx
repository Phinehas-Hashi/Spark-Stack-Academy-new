import Link from "next/link";
import InstitutionApplicationForm from "@/components/institution/InstitutionApplicationForm";
import { SparkAuthShell } from "@/components/auth/SparkAuthShell";

export default function InstitutionRegisterPage() {
  return (
    <SparkAuthShell mode="signup">
      <div className="ssa-institution-register">
        <div className="mx-auto max-w-6xl">
          <header className="mb-8 flex items-center justify-between">
            <Link href="/" className="ssa-auth-signup-brand">
              <img src="/brand/academy-mark.svg" alt="" aria-hidden="true" />
              <span>SPARK STACK <b>ACADEMY</b></span>
            </Link>
            <Link href="/login" className="text-sm font-semibold text-[#76613d]">
              Already registered? Sign in →
            </Link>
          </header>
          <InstitutionApplicationForm />
        </div>
      </div>
    </SparkAuthShell>
  );
}
