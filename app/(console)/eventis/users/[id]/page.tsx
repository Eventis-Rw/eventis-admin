import type { Metadata } from "next";

import { UserOverviewPanel } from "@/components/eventis/user-overview-panel";
import { ErrorState } from "@/components/ui/states";
import { loadConsoleAccess } from "@/lib/eventis/console-access";
import { loadUserOverview } from "@/lib/eventis/platform-data";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "User 360° Inspector" };

export default async function UserDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [{ token, user }, { id }] = await Promise.all([requireAdmin(), params]);
  const [overview, access] = await Promise.all([
    loadUserOverview(token, id),
    loadConsoleAccess(token),
  ]);

  if (!overview.ok) return <ErrorState message={overview.error} />;

  const unrestricted = !access || access.unrestricted;
  return (
    <UserOverviewPanel
      overview={overview.data}
      currentUserId={user.id}
      canManage={unrestricted || Boolean(access?.permissions.includes("users:manage"))}
      canVerifyOrgs={unrestricted || Boolean(access?.permissions.includes("organisers:verify"))}
      canManageAdmins={Boolean(access?.unrestricted)}
    />
  );
}
