import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { CreditCard, Eye } from "lucide-react";
import { StaffRoleToggles } from "@/components/staff-roles";
import { StaffScreen } from "@/components/staff/staff-screen";
import { subscriptionStrings } from "@/lib/galmee/billing-payments";
import { staffStrings } from "@/lib/galmee/staff";
import { listStaffRoles } from "@/server/dal/clinical-roles";
import { getSession } from "@/server/dal/session";
import { getStaffOverview } from "@/server/dal/staff";

/**
 * The clinic's people: who works here and with which app role (owner and managers invite,
 * the owner changes roles and switches people off), then who is doctor, lab and reception.
 * Those clinical roles decide who reads notes and lab results.
 */
export default async function StaffPage() {
  const session = await getSession();
  const canInvite = session.profile.role === "owner" || session.profile.role === "manager";
  const [staff, overview, locale, t, tRoles] = await Promise.all([
    listStaffRoles(),
    canInvite ? getStaffOverview() : null,
    getLocale(),
    getTranslations("staff"),
    getTranslations("roles"),
  ]);
  const canEdit = session.profile.role === "owner";

  return (
    <div className="mx-auto grid w-full max-w-xl gap-8">
      {/* The shared staff list titles itself with an h2; the page's own title is for screen readers. */}
      <h1 className="sr-only">{staffStrings(locale).title}</h1>
      {overview ? (
        <StaffScreen
          lang={locale}
          business={session.tenant.name}
          myRole={session.profile.role}
          myUserId={session.userId}
          members={overview.members}
          invites={overview.invites}
        />
      ) : null}
      <section aria-labelledby="clinical-roles" className="grid gap-5">
        <div className="grid gap-1">
          <h2 id="clinical-roles" className="text-xl leading-tight font-bold">
            {t("title")}
          </h2>
          <p className="text-sm text-muted-foreground">{canEdit ? t("intro") : t("introReadOnly")}</p>
        </div>
        <ul className="grid gap-3">
          {staff.map((p) => (
            <li key={p.userId} className="grid gap-3 rounded-md border bg-card p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-semibold break-words">
                  {p.fullName}
                  {p.userId === session.userId ? <span className="font-normal text-muted-foreground"> · {t("you")}</span> : null}
                </span>
                <span className="text-sm text-muted-foreground">
                  {tRoles(p.appRole)}
                  {p.active ? "" : ` · ${t("inactive")}`}
                </span>
              </div>
              <StaffRoleToggles userId={p.userId} name={p.fullName} roles={p.roles} canEdit={canEdit && p.active} />
            </li>
          ))}
        </ul>
        <p className="text-sm text-muted-foreground">{t("privacyNote")}</p>
        {canInvite ? (
          <Link href="/access" className="inline-flex h-11 w-fit items-center gap-2 text-sm font-medium text-primary underline-offset-4 hover:underline">
            <Eye className="size-4" aria-hidden />
            {t("accessLink")}
          </Link>
        ) : null}
        {canInvite ? (
          <Link href="/subscription" className="inline-flex h-11 w-fit items-center gap-2 text-sm font-medium text-primary underline-offset-4 hover:underline">
            <CreditCard className="size-4" aria-hidden />
            {subscriptionStrings(locale).title}
          </Link>
        ) : null}
      </section>
    </div>
  );
}
