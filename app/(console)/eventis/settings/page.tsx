import type { Metadata } from "next";
import { redirect } from "next/navigation";

import {
  SettingsWorkspace,
  type SettingsTab,
} from "@/components/eventis/settings-workspace";
import { ErrorState } from "@/components/ui/states";
import { apiFetch, toResult } from "@/lib/api";
import { USE_MOCK_DATA } from "@/lib/config";
import { loadConsoleAccess } from "@/lib/eventis/console-access";
import type { AdminAccountProfile } from "@/lib/eventis/console-settings";
import { loadAudit } from "@/lib/eventis/data";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Settings" };

const VALID_TABS: SettingsTab[] = ["account", "audit"];

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const [{ user, token }, query] = await Promise.all([requireAdmin(), searchParams]);

  // Redirect legacy links to the dedicated Super Admin Staff tab.
  if (query.tab === "admins") redirect("/eventis/staff");
  if (query.tab === "roles") redirect("/eventis/staff?tab=roles");

  const access = await loadConsoleAccess(token);
  if (!access) return <ErrorState message="Unable to load console permissions." />;

  const canReadAudit =
    access.unrestricted || access.permissions.includes("audit:read");

  const [myAccountRes, auditEntries] = await Promise.all([
    !USE_MOCK_DATA
      ? toResult(() => apiFetch<AdminAccountProfile>("/admin/me/account", { token }))
      : null,
    canReadAudit ? loadAudit().catch(() => null) : Promise.resolve(null),
  ]);

  const fallbackAccount: AdminAccountProfile = {
    id: user.id,
    displayName: user.displayName,
    email: user.email ?? null,
    phone: user.phone,
    avatarUrl: user.avatarUrl,
    status: "ACTIVE",
    consoleRoleId: null,
    consoleRoleName: null,
    unrestricted: access.unrestricted,
    hasPassword: true,
    activeSessions: 1,
    lastSeenAt: null,
    createdAt: user.createdAt,
  };

  const account = myAccountRes?.ok ? myAccountRes.data : fallbackAccount;
  const initialTab = VALID_TABS.includes(query.tab as SettingsTab)
    ? (query.tab as SettingsTab)
    : undefined;

  const eventisAuditEntries = auditEntries
    ? auditEntries.filter((entry) => !entry.action.toLowerCase().startsWith("findlove."))
    : null;

  return (
    <SettingsWorkspace
      account={account}
      auditEntries={eventisAuditEntries}
      canReadAudit={canReadAudit}
      initialTab={initialTab}
    />
  );
}
