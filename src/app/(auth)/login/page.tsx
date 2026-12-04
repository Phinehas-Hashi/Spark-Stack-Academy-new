import Link from "next/link";
import { LoginForm } from "@/components/auth/LoginForm";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ portal?: string }> }) {
  const { portal } = await searchParams;
  return (
    <main className="min-h-screen bg-[#f4f1eb] px-4 py-8 sm:px-6 lg:py-12">
      <div className="mx-auto max-w-6xl">
        <header className="mb-8 flex items-center justify-between">
          <Link href="/" className="text-sm font-black tracking-[.16em] text-[#171717]">SPARK STACK <span className="text-[#a77d35]">ACADEMY</span></Link>
          <Link href="/signup" className="text-sm font-semibold text-[#76613d] hover:text-black">Create an account <span aria-hidden="true">→</span></Link>
        </header>
        <div className="grid overflow-hidden rounded-3xl border border-[#e6e0d5] bg-white shadow-[0_24px_80px_rgba(31,27,20,.08)] lg:min-h-[680px] lg:grid-cols-[.9fr_1.1fr]">
          <aside className="relative flex min-h-[260px] flex-col justify-between overflow-hidden bg-[#171717] p-8 text-white sm:p-10 lg:p-12">
            <div aria-hidden="true" className="absolute -right-24 -top-20 h-72 w-72 rounded-full border border-[#d6b779]/20" />
            <div aria-hidden="true" className="absolute -right-12 -top-8 h-48 w-48 rounded-full border border-[#d6b779]/20" />
            <div className="relative">
              <p className="text-[10px] font-bold tracking-[.22em] text-[#d6b779]">WELCOME BACK{portal ? " · " + portal.toUpperCase() : ""}</p>
              <h1 className="mt-6 max-w-md text-4xl font-semibold leading-tight sm:text-5xl">Good to have you back.</h1>
              <p className="mt-5 max-w-sm text-sm leading-7 text-white/55">Pick up where you left off. Your courses, teaching workspace and Academy tools are one secure sign-in away.</p>
            </div>
            <div className="relative mt-10 border-t border-white/10 pt-5">
              <p className="text-xs text-white/45">Learn. Connect. Build. Work. Pay. Launch.</p>
            </div>
          </aside>
          <section className="flex items-center justify-center px-6 py-10 sm:px-10 lg:px-14">
            <div className="w-full max-w-md">
              <p className="text-[10px] font-extrabold uppercase tracking-[.2em] text-[#987638]">Secure account access</p>
              <h2 className="mt-3 text-3xl font-semibold tracking-tight text-[#191919]">Sign in to your portal</h2>
              <p className="mt-2 text-sm leading-6 text-[#77736b]">Use your Academy email and password. We’ll route you to the correct workspace after verification.</p>
              <LoginForm />
              <p className="mt-7 text-center text-sm text-[#77736b]">New to the Academy? <Link href="/signup" className="font-bold text-[#987638] underline-offset-4 hover:underline">Create your account</Link></p>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
