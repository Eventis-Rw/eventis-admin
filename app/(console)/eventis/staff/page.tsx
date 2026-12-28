import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { StaffWorkspace, type StaffTab } from "@/components/eventis/staff-workspace";
import { ErrorState } from "@/components/ui/states";
import { apiFetch, toResult } from "@/lib/api";
import { USE_MOCK_DATA } from "@/lib/config";
import { loadConsoleAccess } from "@/lib/eventis/console-access";
import type { ConsoleRoles } from "@/lib/eventis/console-settings";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Staff" };

export default async function StaffPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const [{ user, token }, query] = await Promise.all([requireAdmin(), searchParams]);
  const access = await loadConsoleAccess(token);

  // Strictly Super Admin only — non-super staff cannot access this page.
  if (!access || !access.unrestricted) {
    redirect("/eventis/settings");
  }

  if (USE_MOCK_DATA) {
    return (
      <StaffWorkspace
        actorId={user.id}
        data={{ roles: [], administrators: [] }}
      />
    );
  }

  const rolesRes = await toResult(() =>
    apiFetch<ConsoleRoles>("/admin/console-roles", { token }),
  );
  if (!rolesRes.ok) {
    return <ErrorState message={rolesRes.error} />;
  }

  const initialTab: StaffTab = query.tab === "roles" ? "roles" : "accounts";

  return (
    <StaffWorkspace
      actorId={user.id}
      data={rolesRes.data}
      initialTab={initialTab}
    />
  );
}
