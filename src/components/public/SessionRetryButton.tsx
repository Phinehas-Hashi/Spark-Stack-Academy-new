"use client";
import { RefreshCw } from "lucide-react";

export function SessionRetryButton() {
  return <button type="button" onClick={() => window.history.length > 1 ? window.history.back() : window.location.assign("/")} className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#1b1c18] px-5 text-xs font-bold text-white">
    <RefreshCw size={14}/> Return and retry
  </button>;
}
