"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { LogOut } from "lucide-react";
import { logout } from "@/actions/auth";
import { Button } from "@/components/ui/button";
import { canLogOut, clearCachedPages } from "@/lib/logout-cleanup";
import { getOffline } from "@/lib/offline";
import { cn } from "@/lib/utils";

/**
 * Log out that leaves nothing readable on a shared phone: refuses while closed bills still wait to be sent,
 * then removes the saved copies of patient pages before the session ends.
 */
export function LogoutButton({ variant }: { variant: "side" | "header" }) {
  const t = useTranslations("auth");
  const formRef = useRef<HTMLFormElement>(null);
  const ready = useRef(false);
  const [waiting, setWaiting] = useState(0);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    if (ready.current) return; // second pass: let the server action run
    event.preventDefault();
    setBusy(true);
    try {
      const { pending } = await getOffline().queue.counts();
      if (!canLogOut(pending)) {
        setWaiting(pending);
        return;
      }
      setWaiting(0);
      if ("caches" in window) await clearCachedPages<Request>(window.caches).catch(() => 0);
      ready.current = true;
      formRef.current?.requestSubmit(); // dispatches the submit event synchronously
      ready.current = false;
    } finally {
      setBusy(false);
    }
  }

  return (
    <form ref={formRef} action={logout} onSubmit={onSubmit} className={variant === "side" ? "grid gap-2" : "relative"}>
      {variant === "side" ? (
        <Button variant="outline" size="sm" className="w-full" disabled={busy} aria-busy={busy}>
          <LogOut aria-hidden />
          {t("logout")}
        </Button>
      ) : (
        <Button
          variant="ghost"
          size="icon"
          aria-label={t("logout")}
          disabled={busy}
          aria-busy={busy}
          className="text-primary-foreground hover:bg-white/15 hover:text-primary-foreground"
        >
          <LogOut aria-hidden />
        </Button>
      )}
      {waiting > 0 ? (
        <p
          role="alert"
          className={cn(
            "rounded-md border border-owed bg-card p-3 text-sm text-foreground",
            variant === "header" && "fixed inset-x-4 top-18 z-40 shadow-md",
          )}
        >
          {t("logoutWaiting", { count: waiting })}
        </p>
      ) : null}
    </form>
  );
}
