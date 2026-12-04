import Link from "next/link";
import InstitutionApplicationForm from "@/components/institution/InstitutionApplicationForm";

export default function InstitutionRegisterPage() {
  return <main className="min-h-screen bg-[#f4f1eb] px-4 py-8 sm:px-6 lg:py-12">
    <div className="mx-auto max-w-6xl">
      <header className="mb-8 flex items-center justify-between">
        <Link href="/" className="text-sm font-black tracking-[.16em] text-[#171717]">SPARK STACK <span className="text-[#a77d35]">ACADEMY</span></Link>
        <Link href="/login" className="text-sm font-semibold text-[#76613d]">Already registered? Sign in →</Link>
      </header>
      <InstitutionApplicationForm />
    </div>
  </main>;
}
