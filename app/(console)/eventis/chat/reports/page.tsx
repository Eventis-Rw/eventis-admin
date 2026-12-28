import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { ChatReportsTable } from "@/components/eventis/chat-reports-table";
import { ErrorState } from "@/components/ui/states";
import { loadChatReports } from "@/lib/eventis/chat-data";
import { loadConsoleAccess } from "@/lib/eventis/console-access";
import { fmtNumber } from "@/lib/format";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Chat Reports" };

export default async function ChatReportsPage() {
  const { token } = await requireAdmin();
  const [reports, access] = await Promise.all([
    loadChatReports(token),
    loadConsoleAccess(token),
  ]);

  if (!reports.ok) return <ErrorState message={reports.error} />;

  const unrestricted = !access || access.unrestricted;
  const canManage =
    unrestricted || Boolean(access?.permissions.includes("chat:moderation:manage"));

  const openCount = reports.data.filter(
    (r) => r.status === "OPEN" || r.status === "UNDER_REVIEW",
  ).length;

  return (
    <div className="space-y-6">
      <div className="space-y-2 border-b border-border pb-4">
        <Link
          href="/eventis/chat"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> Back to Chats
        </Link>
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Chat reports
          </h1>
          <p className="text-xs text-muted-foreground tabular-nums">
            {fmtNumber(reports.data.length)} total · {fmtNumber(openCount)} open for review
          </p>
        </div>
      </div>

      <ChatReportsTable reports={reports.data} canManage={canManage} />
    </div>
  );
}
