"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Volume2, WifiOff, X } from "lucide-react";
import Link from "next/link";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ROOM_WORDS } from "@/lib/waiting-room";

const EVERY_MS = 12_000;

const watchNetwork = (changed: () => void) => {
  window.addEventListener("online", changed);
  window.addEventListener("offline", changed);
  return () => {
    window.removeEventListener("online", changed);
    window.removeEventListener("offline", changed);
  };
};

/** Two short tones, loud enough for a room and made by the browser itself. */
function chime(audio: AudioContext) {
  [660, 880].forEach((hz, i) => {
    const at = audio.currentTime + i * 0.35;
    const tone = audio.createOscillator();
    const volume = audio.createGain();
    tone.frequency.value = hz;
    volume.gain.setValueAtTime(0.0001, at);
    volume.gain.exponentialRampToValueAtTime(0.5, at + 0.03);
    volume.gain.exponentialRampToValueAtTime(0.0001, at + 0.33);
    tone.connect(volume).connect(audio.destination);
    tone.start(at);
    tone.stop(at + 0.35);
  });
}

function Words({ of, className }: { of: keyof typeof ROOM_WORDS; className?: string }) {
  return (
    <p className={cn("flex flex-wrap items-baseline justify-center gap-x-[1em]", className)}>
      {(["am", "om", "en"] as const).map((l) => (
        <span key={l} lang={l}>
          {ROOM_WORDS[of][l]}
        </span>
      ))}
    </p>
  );
}

/** A tablet or television in the waiting room: the number that was called and the ones after it. It keeps itself up to date and awake. */
export function WaitingRoomScreen({ clinic, serving, next, waiting }: { clinic: string; serving: number; next: number[]; waiting: number }) {
  const t = useTranslations("waitingRoom");
  const router = useRouter();
  const audio = useRef<AudioContext | null>(null);
  const shown = useRef(serving);
  const [started, setStarted] = useState(false);
  const [full, setFull] = useState(false);
  const online = useSyncExternalStore(watchNetwork, () => navigator.onLine, () => true);

  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === "visible" && navigator.onLine) router.refresh();
    }, EVERY_MS);
    return () => clearInterval(timer);
  }, [router]);

  useEffect(() => {
    if (shown.current === serving) return;
    shown.current = serving;
    if (serving > 0 && audio.current) chime(audio.current);
  }, [serving]);

  // The lock is lost whenever the screen is hidden, so it is asked for again on the way back.
  useEffect(() => {
    if (!started) return;
    let lock: WakeLockSentinel | null = null;
    let gone = false;
    const stayAwake = async () => {
      if (document.visibilityState !== "visible" || !("wakeLock" in navigator)) return;
      try {
        lock = await navigator.wakeLock.request("screen");
        if (gone) await lock.release();
      } catch {
        // Low battery or not allowed: the screen follows the device's own setting.
      }
    };
    void stayAwake();
    document.addEventListener("visibilitychange", stayAwake);
    return () => {
      gone = true;
      document.removeEventListener("visibilitychange", stayAwake);
      void lock?.release().catch(() => undefined);
    };
  }, [started]);

  // Where the screen cannot be filled (iPhone, or refused) the way back stays, or nobody could leave this page.
  // Leaving full screen brings the way back to the queue; until then a visitor's tap leads nowhere.
  useEffect(() => {
    const changed = () => {
      setFull(Boolean(document.fullscreenElement));
      if (!document.fullscreenElement) setStarted(false);
    };
    document.addEventListener("fullscreenchange", changed);
    return () => document.removeEventListener("fullscreenchange", changed);
  }, []);

  // A browser plays sound and fills the screen only after someone touched it.
  const begin = () => {
    setStarted(true);
    try {
      audio.current ??= new AudioContext();
      void audio.current.resume();
      chime(audio.current);
    } catch {
      // No sound on this device: the numbers still change.
    }
    void document.documentElement.requestFullscreen?.().catch(() => undefined);
  };

  return (
    <main className="grid min-h-dvh grid-rows-[auto_1fr_auto] gap-4 p-4 text-center sm:p-8">
      <header className="flex items-center justify-between gap-3">
        <h1 className="min-w-0 text-left text-xl font-bold break-words sm:text-3xl">{clinic}</h1>
        {started && full ? null : (
          <Link href="/" className={cn(buttonVariants({ variant: "ghost", size: "icon" }), "size-12 shrink-0")} aria-label={t("close")}>
            <X aria-hidden />
          </Link>
        )}
      </header>
      <section aria-live="polite" className="grid content-center justify-items-center gap-2">
        <Words of="now" className="text-2xl font-semibold text-muted-foreground sm:text-4xl" />
        <p className="num text-[clamp(8rem,38vmin,28rem)] leading-none font-bold text-primary">{serving > 0 ? serving : "–"}</p>
      </section>
      <footer className="grid justify-items-center gap-3">
        {next.length > 0 ? (
          <>
            <Words of="next" className="text-lg font-semibold text-muted-foreground sm:text-2xl" />
            <ol className="flex flex-wrap justify-center gap-3">
              {next.map((n) => (
                <li key={n} className="num min-w-20 rounded-md border-2 bg-card px-4 py-2 text-4xl font-bold sm:min-w-32 sm:text-6xl">
                  {n}
                </li>
              ))}
            </ol>
          </>
        ) : null}
        {waiting > next.length ? <p className="num text-lg text-muted-foreground">+{waiting - next.length}</p> : null}
        {online ? null : (
          <p role="status" className="flex items-center gap-2 font-semibold text-warn">
            <WifiOff className="size-5" aria-hidden />
            {t("offline")}
          </p>
        )}
        {started ? null : (
          <div className="grid justify-items-center gap-2">
            <Button type="button" size="lg" className="min-h-12" onClick={begin}>
              <Volume2 aria-hidden />
              {t("start")}
            </Button>
            <p className="max-w-md text-sm text-muted-foreground">{t("hint")}</p>
          </div>
        )}
      </footer>
    </main>
  );
}
