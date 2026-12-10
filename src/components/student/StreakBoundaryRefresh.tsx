"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

function millisecondsUntilNextEATReset() {
  const now = Date.now();
  const eatNow = new Date(now + 3 * 60 * 60 * 1000);
  let boundary = Date.UTC(eatNow.getUTCFullYear(), eatNow.getUTCMonth(), eatNow.getUTCDate(), 5, 0, 0, 0);
  if (eatNow.getTime() >= boundary) boundary += 24 * 60 * 60 * 1000;
  const nextBoundaryUtc = boundary - 3 * 60 * 60 * 1000;
  return Math.max(250, nextBoundaryUtc - now + 150);
}

export function StreakBoundaryRefresh() {
  const router = useRouter();
  useEffect(() => {
    const timeout = window.setTimeout(() => router.refresh(), millisecondsUntilNextEATReset());
    return () => window.clearTimeout(timeout);
  }, [router]);
  return null;
}
