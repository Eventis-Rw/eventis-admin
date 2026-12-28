import type { Metadata } from "next";

import { ChatsWorkspace } from "@/components/eventis/chats-workspace";
import { ErrorState } from "@/components/ui/states";
import {
  loadAllChatConversations,
  loadChatOverview,
  loadChatReports,
} from "@/lib/eventis/chat-data";
import { loadConsoleAccess } from "@/lib/eventis/console-access";
import type { ConsolePermission } from "@/lib/eventis/console-settings";
import { loadChatExtras } from "@/lib/eventis/platform-data";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Chats" };

export default async function ChatManagementPage() {
  const { token } = await requireAdmin();
  const [overview, conversations, extras, reports, access] = await Promise.all([
    loadChatOverview(token),
    loadAllChatConversations(token),
    loadChatExtras(token),
    loadChatReports(token),
    loadConsoleAccess(token),
  ]);

  const unrestricted = !access || access.unrestricted;
  const has = (permission: ConsolePermission) =>
    unrestricted || Boolean(access?.permissions.includes(permission));

  if (!overview.ok) return <ErrorState message={overview.error} />;
  if (!conversations.ok) return <ErrorState message={conversations.error} />;

  return (
    <ChatsWorkspace
      overview={overview.data}
      conversations={conversations.data.items}
      extras={
        extras.ok
          ? extras.data
          : { calls: [], polls: [], lists: [] }
      }
      reports={reports.ok ? reports.data : []}
      permissions={{
        canManage:
          has("chat:groups:manage") ||
          has("chat:groups:suspend") ||
          has("chat:groups:delete") ||
          has("chat:members:manage"),
        canSuspend: has("chat:groups:suspend"),
        canDelete: has("chat:groups:delete"),
        canManageMembers: has("chat:members:manage"),
        canManageReports: has("chat:moderation:manage"),
      }}
    />
  );
}
