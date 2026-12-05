"use client";

import { useEffect, useRef, useState } from "react";

const SPLASH_KEY = "ssa:opening-ceremony:seen";

export function AcademyOpeningCeremony() {
  const [visible, setVisible] = useState(false);
  const startedRef = useRef(false);

  useEffect(() => {
    try {
      const alreadySeen = window.sessionStorage.getItem(SPLASH_KEY) === "1";
      if (alreadySeen && !startedRef.current) return;
      window.sessionStorage.setItem(SPLASH_KEY, "1");
    } catch {
      // If storage is unavailable, show the ceremony for this page visit.
    }

    startedRef.current = true;
    setVisible(true);
    const timeout = window.setTimeout(() => setVisible(false), 5000);
    return () => window.clearTimeout(timeout);
  }, []);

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
            <img src="/brand/academy-seal.svg" alt="Spark Stack Academy official seal" className="h-full w-full" />      </svg>
          </div>
          <span className="ssa-ceremony-orbit ssa-ceremony-orbit-one" />
          <span className="ssa-ceremony-orbit ssa-ceremony-orbit-two" />
        </div>
        <div className="ssa-ceremony-name">SPARK STACK <span>ACADEMY</span></div>
        <div className="ssa-ceremony-motto">A place to learn. A place to become.</div>
        <div className="ssa-ceremony-rule"><span /></div>
      </div>
      <div className="ssa-ceremony-bottom">WELCOME TO THE ACADEMY <span>•</span> ESTABLISHED FOR WHAT COMES NEXT</div>
    </div>
  );
}
