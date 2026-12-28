import type { Metadata } from "next";

import { UsersTable } from "@/components/eventis/users-table";
import { SectionTabs } from "@/components/shared/section-tabs";
import { ErrorState } from "@/components/ui/states";
import { loadConsoleAccess } from "@/lib/eventis/console-access";
import { loadEnrichedUsers } from "@/lib/eventis/platform-data";
import { can } from "@/lib/permissions";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Users" };

export default async function UsersPage() {
  const { token, user } = await requireAdmin();
  const [users, access] = await Promise.all([
    loadEnrichedUsers(token),
    loadConsoleAccess(token),
  ]);

  if (!users.ok) return <ErrorState message={users.error} />;

  // Eventis Users shows Attendees only: excludes Find Love-only accounts, approved Organisers (POSTER), and Administrators (ADMIN).
  const attendees = users.data.filter(
    (entry) =>
      entry.accountType !== "LOVE" &&
      entry.role !== "ADMIN" &&
      entry.accountType !== "POSTER",
  );

  return (
    <div className="space-y-6">
      <SectionTabs
        ariaLabel="Users sections"
        tabs={[
          { label: "Users", href: "/eventis/users" },
          { label: "Deletions", href: "/eventis/users/account-deletions" },
        ]}
      />
      <UsersTable
        users={attendees}
        currentUserId={user.id}
        canManage={
          can(user, "users:manage") &&
          (!access || access.unrestricted || access.permissions.includes("users:manage"))
        }
        canManageAdmins={access ? access.unrestricted : false}
      />
    </div>
  );
}
