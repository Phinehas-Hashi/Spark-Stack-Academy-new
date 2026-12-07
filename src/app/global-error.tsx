"use client";

import { useEffect } from "react";
import "./globals.css";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    if (process.env.NODE_ENV === "development") console.error(error);
  }, [error]);

  return (
    <html lang="en-KE">
      <body className="min-h-screen bg-[#f8f8f6] text-[#101114]">
        <main className="grid min-h-screen place-items-center px-5 py-12">
          <section role="alert" className="w-full max-w-xl rounded-2xl border border-[#e9e5dc] bg-white p-7 text-center shadow-sm sm:p-10">
            <p className="text-[10px] font-extrabold uppercase tracking-[.22em] text-[#987638]">Spark Stack Academy</p>
            <h1 className="mt-4 text-2xl font-semibold tracking-tight">A temporary system error occurred</h1>
            <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-[#77736b]">The application could not finish loading. Retry the page. If the problem continues, contact Academy support and share the reference below.</p>
            {error.digest && <p className="mt-3 text-[10px] text-[#a09a8e]">Reference: {error.digest}</p>}
            <button type="button" onClick={() => reset()} className="mt-6 rounded-lg bg-[#1b1b18] px-5 py-3 text-xs font-bold text-white">Try again</button>
          </section>
        </main>
      </body>
    </html>
  );
}
