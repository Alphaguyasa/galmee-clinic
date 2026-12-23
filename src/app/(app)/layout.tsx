import { getLocale, getTranslations } from "next-intl/server";
import { AppShell } from "@/components/app-shell";
import { BillingFrame } from "@/components/billing/billing-frame";
import { BillingBanner } from "@/components/galmee/billing-banner";
import { getClinicalRoles } from "@/server/dal/clinical-roles";
import { PageKeeper } from "@/components/galmee/page-keeper";
import { getSession } from "@/server/dal/session";

/** Screens needed without a network, kept on the phone even before they are opened. */
const KEEP = ["/"];
/** Opening these writes who looked at a patient card, so they are never fetched a second time. */
const SKIP = ["/patients/*", "/visits/*/certificate", "/visits/*/prescription", "/visits/*/referral"];

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const [{ userId, profile, tenant }, roles, tRoles, locale] = await Promise.all([getSession(), getClinicalRoles(), getTranslations("roles"), getLocale()]);
  const canManage = profile.role !== "staff";
  return (
    <BillingFrame tenantId={tenant.id}>
      <AppShell
        tenantName={tenant.name}
        logoUrl={tenant.logoUrl}
        userName={profile.fullName}
        roleLabel={tRoles(profile.role)}
        role={profile.role}
        canManage={canManage}
        showLab={roles.has("lab")}
        notice={<BillingBanner lang={locale} howToPayHref={canManage ? "/subscription#pay" : undefined} />}
      >
        <PageKeeper userId={userId} always={KEEP} skip={SKIP} />
        {children}
      </AppShell>
    </BillingFrame>
  );
}
