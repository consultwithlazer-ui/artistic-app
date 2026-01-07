"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";

type Props = {
  idleMs?: number;
};

export default function IdleLogout({ idleMs = 60_000 }: Props) {
  const router = useRouter();
  const pathname = usePathname();

  const timerRef = useRef<number | null>(null);
  const lastActivityRef = useRef<number>(Date.now());
  const isLoggingOutRef = useRef(false);

  // We do NOT want to auto-logout while already on login page
  const isLoginPage = pathname === "/login";

  function clearTimer() {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }

  async function doLogout() {
    if (isLoggingOutRef.current) return;
    isLoggingOutRef.current = true;

    try {
      // Call your existing logout endpoint (clears cookies if any)
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      // even if it fails, still force redirect + local cleanup
    }

    try {
      // Clear common client storage tokens (safe even if unused)
      localStorage.removeItem("token");
      localStorage.removeItem("auth_token");
      sessionStorage.removeItem("token");
      sessionStorage.removeItem("auth_token");
    } catch {
      // ignore
    }

    // Hard redirect to fully reset app state
    window.location.href = "/login";
  }

  function armTimer() {
    clearTimer();
    timerRef.current = window.setTimeout(async () => {
      const idleFor = Date.now() - lastActivityRef.current;
      if (idleFor >= idleMs && !isLoginPage) {
        await doLogout();
      } else {
        armTimer(); // in case timing drifted
      }
    }, idleMs + 250); // small buffer
  }

  function onActivity() {
    lastActivityRef.current = Date.now();
    if (!isLoginPage) armTimer();
  }

  useEffect(() => {
    if (isLoginPage) {
      clearTimer();
      isLoggingOutRef.current = false;
      return;
    }

    // Start timer
    onActivity();

    const events: Array<keyof WindowEventMap> = [
      "mousemove",
      "mousedown",
      "keydown",
      "touchstart",
      "scroll",
      "wheel",
    ];

    for (const ev of events) {
      window.addEventListener(ev, onActivity, { passive: true });
    }

    // Also re-arm on tab focus
    const onFocus = () => onActivity();
    window.addEventListener("focus", onFocus);

    return () => {
      clearTimer();
      for (const ev of events) {
        window.removeEventListener(ev, onActivity as any);
      }
      window.removeEventListener("focus", onFocus);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoginPage]);

  // No UI
  return null;
}
