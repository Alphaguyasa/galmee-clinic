import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { ChevronRight, ClipboardList, Download, HandCoins, HeartPulse, ListChecks, MessageSquareText, MonitorUp, Receipt, Search, Send, Stethoscope, Wallet } from "lucide-react";
import { getClinicalRoles } from "@/server/dal/clinical-roles";
import { CardNoTab } from "@/components/card-no-tab";
import { QueueCall } from "@/components/queue-call";
import { QueueRefresh } from "@/components/queue-refresh";
import { EmptyState } from "@/components/galmee/empty-state";
import { ListRow, ListSheet } from "@/components/galmee/list-row";
import { buttonVariants } from "@/components/ui/button";
import { VisitStatusBadge } from "@/components/visit-status-badge";
import { WaitingBillMark, WaitingBillsProvider } from "@/components/waiting-bills";
import { isLocale, defaultLocale } from "@/i18n/config";
import { formatEthiopianDate } from "@/lib/ethiopian-date";
import { formatBirr } from "@/lib/money";
import { cn } from "@/lib/utils";
import { getSession } from "@/server/dal/session";
import { canRunQueue, clinicToday, getEarlierOpenVisits, getQueueBoard, getTodayQueue } from "@/server/dal/visits";
import { ThemeSetting } from "@/components/galmee/theme-setting";

const COUNTED = ["waiting", "with_doctor", "lab", "done"] as const;

/** Reception's home: today's bench of patients, in the order they arrived. */
export default async function QueuePage() {
  const [session, queue, earlier, tFix, roles, t, tStatus, tIncome, tOwed, tNav, tExport, tCash, tDiagnoses, tLong, tRoom, locale] = await Promise.all([
    getSession(),
    getTodayQueue(),
    canRunQueue().then((yes) => (yes ? getEarlierOpenVisits() : [])),
    getTranslations("billFix"),
    getClinicalRoles(),
    getTranslations("queue"),
    getTranslations("queue.status"),
    getTranslations("income"),
    getTranslations("owed"),
    getTranslations("nav"),
    getTranslations("export"),
    getTranslations("cashDay"),
    getTranslations("diagnoses"), getTranslations("longTerm"),
    getTranslations("waitingRoom"),
    getLocale(),
  ]);
  const tTelegram = await getTranslations("telegram");
  const board = queue.length > 0 && (await canRunQueue()) ? await getQueueBoard(queue) : null;
  const person = (v: (typeof queue)[number]) => ({ visitId: v.id, queueNo: v.queueNo, name: v.fullName });
  const counts = Object.fromEntries(COUNTED.map((s) => [s, queue.filter((v) => v.status === s).length]));
  // Patients still on the bench first, finished visits at the bottom.
  const ordered = [...queue.filter((v) => v.status !== "done"), ...queue.filter((v) => v.status === "done")];

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid min-w-0 flex-[1_1_9rem] gap-1">
          <h1 className="text-[1.5625rem] leading-tight font-bold">{t("title")}</h1>
          <p className="text-sm text-muted-foreground">
            {formatEthiopianDate(clinicToday(), isLocale(locale) ? locale : defaultLocale)}
          </p>
        </div>
        <Link href="/patients" className={cn(buttonVariants(), "shrink-0")}>
          <Search aria-hidden />
          {t("findPatient")}
        </Link>
      </div>

      <dl className="grid grid-cols-[repeat(auto-fit,minmax(4.5rem,1fr))] divide-x rounded-md border bg-card text-center">
        {COUNTED.map((s) => (
          <div key={s} className="grid gap-0.5 px-1 py-2">
            <dt className="text-xs text-muted-foreground">{tStatus(s)}</dt>
            <dd className="num text-xl font-bold">{counts[s]}</dd>
          </div>
        ))}
      </dl>

      <QueueRefresh />
      {board ? (
        <QueueCall
          serving={board.serving}
          current={board.current ? person(board.current) : null}
          next={board.next ? person(board.next) : null}
          passed={board.passed.map(person)}
        />
      ) : null}
      {board ? (
        <Link href="/waiting-room" prefetch={false} className="inline-flex min-h-11 w-fit items-center gap-2 text-sm font-medium text-primary underline-offset-4 hover:underline">
          <MonitorUp className="size-4" aria-hidden />
          {tRoom("link")}
        </Link>
      ) : null}

      {session.profile.role === "owner" || session.profile.role === "manager" ? (
        <div className="flex flex-wrap gap-2">
          <Link href="/income" className={cn(buttonVariants({ variant: "outline" }), "w-fit")}>
            <Receipt aria-hidden />
            {tIncome("link")}
          </Link>
          <Link href="/owed" prefetch={false} className={cn(buttonVariants({ variant: "outline" }), "w-fit")}>
            <HandCoins aria-hidden />
            {tOwed("link")}
          </Link>
          <Link href="/income/cash" prefetch={false} className={cn(buttonVariants({ variant: "outline" }), "w-fit")}>
            <Wallet aria-hidden />
            {tCash("link")}
          </Link>
          {roles.has("lab") ? (
            // The phone bar has no room for Prices when this person also runs the lab.
            <Link href="/services" className={cn(buttonVariants({ variant: "outline" }), "w-fit md:hidden")}>
              <ListChecks aria-hidden />
              {tNav("services")}
            </Link>
          ) : null}
        </div>
      ) : (
        <Link href="/income/cash" prefetch={false} className={cn(buttonVariants({ variant: "outline" }), "w-fit")}>
          <Wallet aria-hidden />
          {tCash("linkMine")}
        </Link>
      )}

      {roles.has("doctor") ? (
        <div className="flex flex-wrap gap-2">
          <Link href="/diagnoses" prefetch={false} className={cn(buttonVariants({ variant: "outline" }), "w-fit")}>
            <Stethoscope aria-hidden />
            {tDiagnoses("link")}
          </Link>
          <Link href="/long-term" prefetch={false} className={cn(buttonVariants({ variant: "outline" }), "w-fit")}>
            <HeartPulse aria-hidden />
            {tLong("title")}
          </Link>
        </div>
      ) : null}

      {earlier.length > 0 ? (
        <details className="group rounded-md border bg-card">
          <summary className="flex min-h-12 cursor-pointer flex-wrap items-center justify-between gap-x-3 px-3 py-2 font-semibold focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none">
            <span>{tFix("earlier")}</span>
            <span className="num text-sm font-normal text-muted-foreground">{tFix("earlierCount", { count: earlier.length })}</span>
          </summary>
          <p className="border-t px-3 py-2 text-sm text-muted-foreground">{tFix("earlierHint")}</p>
          <ListSheet className="rounded-none border-x-0 border-b-0">
            {earlier.map((v) => (
              <ListRow
                key={v.id}
                href={`/visits/${v.id}`}
                title={v.fullName}
                sub={<span className="num">{formatEthiopianDate(v.visitDate, isLocale(locale) ? locale : defaultLocale)}</span>}
                right={<span className="num text-sm">{formatBirr(v.total, isLocale(locale) ? locale : defaultLocale)}</span>}
              />
            ))}
          </ListSheet>
        </details>
      ) : null}

      {ordered.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          message={t("empty")}
          action={
            <Link href="/patients" className={buttonVariants({ variant: "outline" })}>
              <Search aria-hidden />
              {t("findPatient")}
            </Link>
          }
        />
      ) : (
        <WaitingBillsProvider>
          <ListSheet aria-label={t("title")}>
            {ordered.map((v) => (
              <ListRow
                key={v.id}
                href={`/visits/${v.id}`}
                mark={
                  <span className="num grid size-10 place-items-center rounded-md bg-primary text-lg font-bold text-primary-foreground">
                    <span className="sr-only">{t("queueNo")} </span>
                    {v.queueNo}
                  </span>
                }
                title={v.fullName}
                sub={
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <CardNoTab cardNo={v.cardNo} label={t("cardNo")} className="h-6 min-w-10 text-sm" />
                    {v.ticketSent && v.status === "waiting" ? (
                      <span className="inline-flex h-6 items-center gap-1 text-xs font-medium">
                        <MessageSquareText className="size-3.5" aria-hidden />
                        <span aria-hidden>{t("call.ticketMark")}</span>
                        <span className="sr-only">{t("call.ticketMarkFull")}</span>
                      </span>
                    ) : null}
                    {v.status !== "done" ? <WaitingBillMark visitId={v.id} /> : null}
                  </span>
                }
                right={<VisitStatusBadge status={v.status} />}
                className={v.status === "done" ? "bg-muted/50" : undefined}
              />
            ))}
          </ListSheet>
        </WaitingBillsProvider>
      )}

      {session.profile.role === "owner" ? (
        <section aria-labelledby="export-all" className="grid gap-2 border-t pt-5 md:max-w-md">
          <h2 id="export-all" className="text-lg font-bold">
            {tExport("title")}
          </h2>
          <p className="text-sm text-muted-foreground">{tExport("hint")}</p>
          <a href="/export" download className={cn(buttonVariants({ variant: "outline", size: "lg" }), "justify-self-start")}>
            <Download className="size-4" aria-hidden />
            {tExport("button")}
          </a>
        </section>
      ) : null}
      {/* On a phone the header has no room: the screen theme sits at the end of home (the side bar has it on wide screens). */}
      <Link href="/telegram" prefetch={false} className="flex min-h-12 items-center gap-3 rounded-lg border border-border bg-card px-4 py-3 font-semibold md:max-w-md">
        <Send className="size-5 text-muted-foreground" aria-hidden />
        <span className="flex-1">{tTelegram("link")}</span>
        <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
      </Link>
      <ThemeSetting className="md:hidden" />
    </div>
  );
}
