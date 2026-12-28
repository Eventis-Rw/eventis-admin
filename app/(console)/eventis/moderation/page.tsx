import type { Metadata } from "next";

import { ModerationWorkspace } from "@/components/eventis/moderation-workspace";
import { loadChatReports } from "@/lib/eventis/chat-data";
import { loadConsoleAccess } from "@/lib/eventis/console-access";
import type { ConsolePermission } from "@/lib/eventis/console-settings";
import { loadAudit, loadUsers } from "@/lib/eventis/data";
import {
  loadEventReportsSafe,
  loadModerationSummary,
  normalizeModerationCases,
} from "@/lib/eventis/moderation-data";
import { fullName } from "@/lib/format";
import { can } from "@/lib/permissions";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Complaints" };

const ENFORCEMENT_ACTION_PATTERN =
  /report|comment\.delete|story\.delete|live\.(room|participant)|chat\.admin|suspend|delete|moderation|support_status|evidence/i;

export default async function ModerationPage() {
  const { token, user } = await requireAdmin();

  const [eventReportsRes, chatReportsRes, usersRes, summary, auditRes, access] =
    await Promise.all([
      loadEventReportsSafe(token),
      loadChatReports(token),
      loadUsers(token),
      loadModerationSummary(token),
      loadAudit().catch(() => null),
      loadConsoleAccess(token),
    ]);

  const unrestricted = !access || access.unrestricted;
  const has = (permission: ConsolePermission) =>
    unrestricted || Boolean(access?.permissions.includes(permission));

  const userNames = new Map(
    (usersRes.ok ? usersRes.data : []).map((u) => [u.id, fullName(u)]),
  );

  const cases = normalizeModerationCases({
    eventReports: eventReportsRes.ok ? eventReportsRes.data : [],
    chatReports: chatReportsRes.ok ? chatReportsRes.data : [],
    supportTickets: summary.supportTickets,
    userNames,
  });

  const enforcementLog = (auditRes ?? [])
    .filter((entry) => ENFORCEMENT_ACTION_PATTERN.test(entry.action))
    .slice(0, 150);

  return (
    <ModerationWorkspace
      cases={cases}
      blocks={summary.blocks}
      enforcementLog={enforcementLog}
      permissions={{
        canManageReports: can(user, "reports:manage") && has("reports:manage"),
        canManageChatReports: has("chat:moderation:manage"),
      }}
    />
  );
}
