"use client";

import Link from "next/link";
import { useEffect } from "react";

export default function ApplicationError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Keep diagnostics in the framework runtime; do not expose internal errors to learners.
    if (process.env.NODE_ENV === "development") console.error(error);
  }, [error]);

  return (
    <main className="grid min-h-[60vh] place-items-center px-5 py-12">
      <section role="alert" className="w-full max-w-xl rounded-2xl border border-[#e9e5dc] bg-white p-7 text-center shadow-sm sm:p-10">
        <p className="text-[10px] font-extrabold uppercase tracking-[.22em] text-[#987638]">Spark Stack Academy</p>
        <h1 className="mt-4 text-2xl font-semibold tracking-tight text-[#24231f]">This page could not be loaded</h1>
        <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-[#77736b]">Your account and saved work have not been intentionally changed. Try loading this page again, or return to your portal dashboard.</p>
        {error.digest && <p className="mt-3 text-[10px] text-[#a09a8e]">Reference: {error.digest}</p>}
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button type="button" onClick={() => reset()} className="rounded-lg bg-[#1b1b18] px-5 py-3 text-xs font-bold text-white">Try again</button>
          <Link href="/" className="rounded-lg border border-[#e8e3d9] px-5 py-3 text-xs font-semibold text-[#5f5a50]">Return to Academy</Link>
        </div>
      </section>
    </main>
  );
}
