import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowLeft, FileCheck, FileText, Pill } from "lucide-react";
import { z } from "zod";
import { CardNoTab } from "@/components/card-no-tab";
import { VisitStatusBadge } from "@/components/visit-status-badge";
import { VisitStatusControl } from "@/components/visit-status-control";
import { QueueTicket } from "@/components/queue-ticket";
import { VisitServices } from "@/components/visit-services";
import { CloseVisit } from "@/components/close-visit";
import { ReopenBill } from "@/components/reopen-bill";
import { listBillVoids } from "@/server/dal/bill-voids";
import { SendText } from "@/components/galmee/send-text";
import { paidText } from "@/lib/clinic-messages";
import { VisitReceipt } from "@/components/visit-receipt";
import { VisitDoctor } from "@/components/visit-doctor";
import { VisitLabs } from "@/components/visit-labs";
import { BookAppointment } from "@/components/book-appointment";
import { PatientAlerts } from "@/components/patient-alerts";
import { VisitVitals, type VitalsRow } from "@/components/visit-vitals";
import { listAlerts, listVitals, type VitalsDTO } from "@/server/dal/care";
import { listDoctors } from "@/server/dal/appointments";
import { VisitNotesForm } from "@/components/visit-notes-form";
import { getUsualLines, getVisitNotes } from "@/server/dal/visit-notes";
import { getClinicalRoles } from "@/server/dal/clinical-roles";
import { getVisitLabOrders } from "@/server/dal/labs";
import { formatEthiopianDate } from "@/lib/ethiopian-date";
import { clinicClock } from "@/lib/appointments";
import { defaultLocale, isLocale } from "@/i18n/config";
import { formatBirr } from "@/lib/money";
import { listServices } from "@/server/dal/services";
import { getSession } from "@/server/dal/session";
import { canChooseDoctor, canRunQueue, clinicToday, countPendingLabs, getVisit, getVisitLines, getVisitPayments } from "@/server/dal/visits";

export default async function VisitPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const [session, roles, visit, lines, services, pendingLabs, payments, labOrders, t, tQueue, tCard, rawLocale] = await Promise.all([
    getSession(),
    getClinicalRoles(),
    getVisit(id),
    getVisitLines(id),
    listServices(),
    countPendingLabs(id),
    getVisitPayments(id),
    getVisitLabOrders(id),
    getTranslations("visit"),
    getTranslations("queue"),
    getTranslations("card"),
    getLocale(),
  ]);
  if (!visit) notFound();
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const open = visit.status === "waiting" || visit.status === "with_doctor" || visit.status === "lab";
  const inTodaysQueue = visit.visitDate === clinicToday() && (visit.status === "waiting" || visit.status === "with_doctor");
  const runsQueue = inTodaysQueue && (await canRunQueue());
  const isDoctor = roles.has("doctor");
  const seesLabs = isDoctor || roles.has("lab");
  const showNotes = isDoctor && visit.status !== "cancelled";
  const [notes, usual] = showNotes ? await Promise.all([getVisitNotes(visit.id), getUsualLines()]) : [null, undefined];
  const notesSavedLabel = notes
    ? t("notesSavedAt", {
        when: `${formatEthiopianDate(notes.updatedAt, locale)} ${new Intl.DateTimeFormat("en-GB", {
          timeZone: "Africa/Addis_Ababa",
          hour: "2-digit",
          minute: "2-digit",
        }).format(new Date(notes.updatedAt))}`,
      })
    : null;

  const [alerts, vitals, tCare] = await Promise.all([seesLabs ? listAlerts(visit.patient.id) : null, roles.size > 0 ? listVitals(visit.patient.id) : null, getTranslations("care")]);
  const vitalsRow = (v: VitalsDTO): VitalsRow => ({
    id: v.id,
    when: `${formatEthiopianDate(v.at, locale, { withEra: false })} ${clinicClock(v.at)}`,
    values: v.values,
    canStrike: v.visitId === visit.id && (isDoctor || v.takenBy === session.userId),
  });
  const older = isDoctor ? vitals?.find((v) => v.visitId !== visit.id) : undefined;
  const doctors = visit.status === "cancelled" ? [] : await listDoctors();
  const office = session.profile.role === "owner" || session.profile.role === "manager";
  const before = await listBillVoids(visit.id);
  const mayChoose = office || (visit.status !== "done" && (isDoctor || roles.has("reception")));
  const chooseDoctor = visit.status !== "cancelled" && mayChoose && doctors.length > 0 && (await canChooseDoctor());
  const doctorName = doctors.find((d) => d.userId === visit.doctorId)?.fullName;
  const tFix = await getTranslations("billFix");

  return (
    <div className="mx-auto grid w-full max-w-xl gap-6 *:min-w-0">
      <Link href="/" className="inline-flex h-11 items-center gap-2 text-sm font-medium text-primary">
        <ArrowLeft className="size-4" aria-hidden />
        {t("backToQueue")}
      </Link>

      <header className="flex items-start gap-3">
        <span className="num grid size-12 shrink-0 place-items-center rounded-md bg-primary text-xl font-bold text-primary-foreground">
          <span className="sr-only">{tQueue("queueNo")} </span>
          {visit.queueNo}
        </span>
        <div className="grid min-w-0 flex-1 gap-1.5">
          <h1 className="text-[1.5625rem] leading-tight font-bold break-words">{visit.patient.fullName}</h1>
          <div className="flex flex-wrap items-center gap-2">
            <CardNoTab cardNo={visit.patient.cardNo} label={tQueue("cardNo")} />
            <VisitStatusBadge status={visit.status} />
          </div>
          {visit.patient.phone ? <p className="num text-sm text-muted-foreground">{visit.patient.phone}</p> : null}
          <Link
            href={`/patients/${visit.patient.id}`}
            prefetch={false}
            className="inline-flex h-11 w-fit items-center text-sm font-medium text-primary underline-offset-4 hover:underline"
          >
            {tCard("openCard")}
          </Link>
        </div>
      </header>

      {chooseDoctor ? (
        <VisitDoctor key={visit.doctorId} visitId={visit.id} doctorId={visit.doctorId} doctors={doctors} />
      ) : doctorName ? (
        <p>
          <span className="text-sm text-muted-foreground">{t("doctor")}:</span> <span className="font-semibold">{doctorName}</span>
        </p>
      ) : null}

      {before && before.length > 0 ? (
        <section role={open ? "status" : undefined} className="grid gap-1 rounded-md bg-warn/10 p-4 text-warn">
          <p className="font-semibold">{tFix(open ? "reopened" : "corrected")}</p>
          <p className="num text-sm break-words">{[tFix("before", { total: formatBirr(before[0].total, locale), paid: formatBirr(before[0].paid, locale) }), before[0].reason, before[0].by].filter(Boolean).join(" · ")}</p>
          {open ? <p className="text-sm">{tFix("again", { date: formatEthiopianDate(before[before.length - 1].closedAt, locale) })}</p> : null}
        </section>
      ) : null}

      {open ? (
        <section className="rounded-md border bg-card p-4">
          <VisitStatusControl visitId={visit.id} status={visit.status} />
        </section>
      ) : null}

      {runsQueue ? (
        <QueueTicket
          visitId={visit.id}
          patientName={visit.patient.fullName}
          phone={visit.patient.phone}
          sentAt={visit.ticketSentAt ? clinicClock(visit.ticketSentAt) : null}
          waiting={visit.status === "waiting"}
        />
      ) : null}

      {alerts ? <PatientAlerts patientId={visit.patient.id} alerts={alerts} canEdit={isDoctor} /> : null}

      {vitals && visit.status !== "cancelled" ? (
        <section aria-labelledby="vitals" className="grid gap-3 rounded-md border bg-card p-4">
          <h2 id="vitals" className="text-lg font-bold">
            {tCare("vitals")}
          </h2>
          <VisitVitals visitId={visit.id} now={vitals.filter((v) => v.visitId === visit.id).map(vitalsRow)} before={older ? vitalsRow(older) : null} canTake />
        </section>
      ) : null}

      {showNotes ? (
        <section aria-labelledby="notes" className="grid gap-3 rounded-md border bg-card p-4">
          <div className="grid gap-1">
            <h2 id="notes" className="text-lg font-bold">
              {t("notesTitle")}
            </h2>
            <p className="text-sm text-muted-foreground">{t("notesPrivate")}</p>
          </div>
          <VisitNotesForm
            visitId={visit.id}
            initial={{
              complaint: notes?.complaint ?? "",
              findings: notes?.findings ?? "",
              diagnosis: notes?.diagnosis ?? "",
              treatment: notes?.treatment ?? "",
            }}
            savedLabel={notesSavedLabel}
            usual={usual}
          />
          <Link href={`/visits/${visit.id}/prescription`} prefetch={false} className="inline-flex h-11 w-fit items-center gap-2 text-sm font-medium text-primary underline-offset-4 hover:underline">
            <Pill className="size-4" aria-hidden />
            {t("prescriptionLink")}
          </Link>
          <Link href={`/visits/${visit.id}/certificate`} prefetch={false} className="inline-flex h-11 w-fit items-center gap-2 text-sm font-medium text-primary underline-offset-4 hover:underline">
            <FileCheck className="size-4" aria-hidden />
            {(await getTranslations("certificate"))("link")}
          </Link>
          <Link
            href={`/visits/${visit.id}/referral`}
            prefetch={false}
            className="inline-flex h-11 w-fit items-center gap-2 text-sm font-medium text-primary underline-offset-4 hover:underline"
          >
            <FileText className="size-4" aria-hidden />
            {t("referralLink")}
          </Link>
        </section>
      ) : null}

      <section aria-labelledby="services" className="grid gap-3 rounded-md border bg-card p-4">
        <h2 id="services" className="text-lg font-bold">
          {t("services")}
        </h2>
        {open ? (
          <VisitServices
            visitId={visit.id}
            options={services
              .filter((s) => s.active)
              .map((s) => ({ id: s.id, name: s.name, priceText: formatBirr(s.price, locale) }))}
            lines={lines.map((l) => ({ id: l.id, serviceName: l.serviceName, qty: l.qty, totalText: formatBirr(l.lineTotal, locale) }))}
            totalText={formatBirr(visit.servicesTotal, locale)}
          />
        ) : (
          <div className="flex items-baseline justify-between">
            <span className="font-semibold">{t("total")}</span>
            <span className="num text-xl font-bold">{formatBirr(visit.servicesTotal, locale)}</span>
          </div>
        )}
      </section>

      {seesLabs && (labOrders.length > 0 || (open && isDoctor)) ? (
        <section aria-labelledby="labs" className="grid gap-3 rounded-md border bg-card p-4">
          <h2 id="labs" className="text-lg font-bold">
            {t("labs")}
          </h2>
          <VisitLabs
            visitId={visit.id}
            orders={labOrders.map((o) => ({ id: o.id, testName: o.testName, note: o.note, status: o.status }))}
            options={services
              .filter((s) => s.active && s.kind === "lab")
              .map((s) => ({ id: s.id, name: s.name, priceText: formatBirr(s.price, locale) }))}
            canRequest={open && isDoctor}
          />
        </section>
      ) : null}

      {doctors.length > 0 ? (
        <section aria-label={(await getTranslations("appointments"))("bookAgain")} className="grid gap-2">
          <BookAppointment patientId={visit.patient.id} doctors={doctors} today={clinicToday()} followUp preferredDoctor={visit.doctorId} />
        </section>
      ) : null}

      {open ? (
        <section aria-label={t("closeAndBill")} className="grid gap-2">
          <CloseVisit
            key={visit.servicesTotal}
            visitId={visit.id}
            total={visit.servicesTotal}
            canCredit={session.profile.role === "owner" || session.profile.role === "manager"}
            labPending={pendingLabs > 0}
          />
        </section>
      ) : visit.status === "done" ? (
        <section aria-labelledby="bill" className="grid gap-3 rounded-md border bg-card p-4">
          <h2 id="bill" className="text-lg font-bold">
            {t("billSummary")}
          </h2>
          <VisitReceipt
            tenantName={session.tenant.name}
            title={`${t("receiptTitle")} · ${tQueue("queueNo")} ${visit.queueNo}`}
            dateLabel={formatEthiopianDate(visit.closedAt ?? visit.visitDate, locale)}
            lines={lines.map((l) => ({ name: l.serviceName, qty: l.qty !== 1 ? `×${l.qty}` : "", amount: formatBirr(l.lineTotal, locale) }))}
            totals={[
              ...(visit.debtPosted > 0 ? [{ label: t("billCreditLabel"), amount: formatBirr(visit.debtPosted, locale) }] : []),
              ...payments.map((p) => ({
                label: `${t("billPaidLabel")} · ${p.method === "cash" || p.method === "telebirr" ? t(`billMethods.${p.method}`) : p.method}${p.reference ? ` ${p.reference}` : ""}`,
                amount: formatBirr(p.amount, locale),
              })),
              { label: t("total"), amount: formatBirr(visit.servicesTotal, locale) },
            ]}
            footer={`${visit.patient.fullName} · ${tQueue("cardNo")} ${visit.patient.cardNo}`}
          />
          {visit.paidTotal > 0 ? (
            <SendText
              phone={visit.patient.phone}
              lang={locale}
              text={paidText(session.tenant.name, locale, clinicToday(new Date(visit.closedAt ?? visit.visitDate)), { cardNo: visit.patient.cardNo, paid: visit.paidTotal, left: visit.debtPosted })}
            />
          ) : null}
          <p className="text-sm text-muted-foreground">{t("closedNote")}</p>
          {office && before ? <ReopenBill visitId={visit.id} /> : null}
        </section>
      ) : (
        <p className="rounded-md border bg-card p-4 text-sm text-muted-foreground">{t("closedNote")}</p>
      )}
    </div>
  );
}
