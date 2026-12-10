import Link from "next/link";
import { AlertCircle, RefreshCw, ShieldCheck } from "lucide-react";

export const metadata = {
  title: "Session check",
  description: "Retry secure access to your Spark Stack Academy portal.",
};

export default function SessionCheckPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f7f6f2] px-5 py-12">
      <section className="w-full max-w-xl rounded-3xl border border-[#e7e0d2] bg-white p-7 shadow-sm sm:p-10">
        <div className="grid h-12 w-12 place-items-center rounded-2xl bg-[#f7f0df] text-[#987638]">
          <ShieldCheck size={23}/>
        </div>
        <p className="mt-7 text-[10px] font-extrabold uppercase tracking-[.2em] text-[#987638]">Secure portal access</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight text-[#24241f]">We couldn't verify your session just now.</h1>
        <p className="mt-4 text-sm leading-7 text-[#6e6b62]">A temporary connection or authentication-service issue may be preventing the Academy from checking your account. This page does not sign you out or clear your session.</p>
        <div className="mt-6 flex items-start gap-3 rounded-xl border border-[#eee4ce] bg-[#fbf7ed] p-4">
          <AlertCircle size={17} className="mt-0.5 shrink-0 text-[#987638]"/>
          <p className="text-xs leading-6 text-[#696154]">Wait a moment and retry. If the problem continues, contact Academy support and include the time of the issue. Never share your password or one-time verification code.</p>
        </div>
        <div className="mt-7 flex flex-wrap gap-3">
          <Link href="/student" className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#1b1c18] px-5 text-xs font-bold text-white"><RefreshCw size={14}/> Retry portal access</Link>
          <Link href="/help-center" className="inline-flex h-11 items-center rounded-lg border border-[#e5dfd2] px-5 text-xs font-semibold text-[#76613b]">Open Help Center</Link>
        </div>
      </section>
    </main>
  );
}
