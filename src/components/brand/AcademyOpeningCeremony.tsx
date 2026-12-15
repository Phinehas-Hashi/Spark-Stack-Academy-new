"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

const SPLASH_KEY = "ssa:opening-ceremony:seen";

export function AcademyOpeningCeremony() {
  const [visible, setVisible] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    if (pathname !== "/") {
      setVisible(false);
      return;
    }

    try {
      if (window.sessionStorage.getItem(SPLASH_KEY) === "1") return;
      window.sessionStorage.setItem(SPLASH_KEY, "1");
    } catch {
      // Continue with a short intro when session storage is unavailable.
    }

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setVisible(true);
    const timeout = window.setTimeout(() => setVisible(false), 1700);
    return () => window.clearTimeout(timeout);
  }, [pathname]);

  if (!visible) return null;

  return (
    <div className="ssa-ceremony" role="status" aria-label="Welcome to Spark Stack Academy">
      <div className="ssa-ceremony-atmosphere" aria-hidden="true" />
      <div className="ssa-ceremony-light" aria-hidden="true" />
      <div className="ssa-ceremony-door ssa-ceremony-door-left" aria-hidden="true">
        <span className="ssa-door-frame"><span className="ssa-door-panel"><i /><b /></span></span>
      </div>
      <div className="ssa-ceremony-door ssa-ceremony-door-right" aria-hidden="true">
        <span className="ssa-door-frame"><span className="ssa-door-panel"><i /><b /></span></span>
      </div>

      <div className="ssa-ceremony-content">
        <div className="ssa-ceremony-kicker">SPARK STACK INTERNATIONAL TECH FIRM</div>
        <div className="ssa-ceremony-seal-wrap">
          <div className="ssa-ceremony-seal">
            <svg viewBox="0 0 240 240" role="img" aria-label="Spark Stack International Tech Firm seal">
              <defs>
                <linearGradient id="ssaSealGold" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0" stopColor="#fff0c7" />
                  <stop offset=".48" stopColor="#d6b779" />
                  <stop offset="1" stopColor="#8e6936" />
                </linearGradient>
                <filter id="ssaSealGlow" x="-80%" y="-80%" width="260%" height="260%">
                  <feGaussianBlur stdDeviation="5" result="blur" />
                  <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
                </filter>
              </defs>
              <circle cx="120" cy="120" r="111" fill="#171914" stroke="url(#ssaSealGold)" strokeWidth="3" />
              <circle cx="120" cy="120" r="101" fill="none" stroke="#d6b779" strokeOpacity=".7" strokeWidth="1" />
              <circle cx="120" cy="120" r="76" fill="none" stroke="#d6b779" strokeOpacity=".55" strokeWidth="1" strokeDasharray="2 5" />
              <path d="M120 54l10 20 22-4-4 22 20 10-20 10 4 22-22-4-10 20-10-20-22 4 4-22-20-10 20-10-4-22 22 4 10-20Z" fill="#d6b779" fillOpacity=".12" stroke="#d6b779" strokeWidth="1.5" />
              <path d="M86 151V94h13l21 27 21-27h13v57h-15v-34l-19 24-19-24v34H86Z" fill="url(#ssaSealGold)" />
              <path d="M66 174h108" stroke="#d6b779" strokeWidth="1.5" />
              <text x="120" y="34" fill="#f0dfb8" fontSize="9" fontWeight="700" letterSpacing="2" textAnchor="middle">SPARK STACK</text>
              <text x="120" y="192" fill="#f0dfb8" fontSize="9" fontWeight="700" letterSpacing="1.5" textAnchor="middle">INTERNATIONAL</text>
              <text x="120" y="205" fill="#d6b779" fontSize="8" fontWeight="700" letterSpacing="2" textAnchor="middle">TECH FIRM</text>
              <text x="120" y="222" fill="#d6b779" fontSize="6" letterSpacing="1.2" textAnchor="middle">LEARN • CONNECT • BUILD</text>
            </svg>
          </div>
          <span className="ssa-ceremony-orbit ssa-ceremony-orbit-one" />
          <span className="ssa-ceremony-orbit ssa-ceremony-orbit-two" />
        </div>
        <div className="ssa-ceremony-name">SPARK STACK <span>ACADEMY</span></div>
        <div className="ssa-ceremony-motto">A place to learn. A place to become.</div>
        <div className="ssa-ceremony-rule"><span /></div>
      </div>
      <div className="ssa-ceremony-bottom">WELCOME TO THE ACADEMY <span>•</span> ESTABLISHED FOR WHAT COMES NEXT</div>
      <button type="button" className="ssa-ceremony-skip" onClick={() => setVisible(false)}>Skip intro</button>
    </div>
  );
}
