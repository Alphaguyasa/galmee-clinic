"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

const EVERY_MS = 45_000;

/**
 * Reception, the doctor and the lab look at the same queue on different phones: reload it every 45 seconds
 * and when the phone comes back to the screen. Never in the background, never offline.
 */
export function QueueRefresh() {
  const router = useRouter();
  useEffect(() => {
    let last = Date.now();
    const refresh = (minAge: number) => {
      if (document.visibilityState !== "visible" || !navigator.onLine || Date.now() - last < minAge) return;
      last = Date.now();
      router.refresh();
    };
    const timer = setInterval(() => refresh(EVERY_MS - 1000), EVERY_MS);
    const back = () => refresh(5000);
    document.addEventListener("visibilitychange", back);
    window.addEventListener("online", back);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", back);
      window.removeEventListener("online", back);
    };
  }, [router]);
  return null;
}
