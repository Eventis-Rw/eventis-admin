import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ChatEvidenceWorkspace } from "@/components/eventis/chat-evidence-workspace";
import { ErrorState } from "@/components/ui/states";
import { loadChatConversation } from "@/lib/eventis/chat-data";
import { loadConsoleAccess } from "@/lib/eventis/console-access";
import { requireAdmin } from "@/lib/session";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const metadata: Metadata = { title: "Chat Evidence & Transcript" };

export default async function ChatEvidencePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    caseRef?: string;
    reason?: string;
    messageId?: string;
  }>;
}) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  const query = await searchParams;
  const { token } = await requireAdmin();
  const [conversation, access] = await Promise.all([
    loadChatConversation(token, id),
    loadConsoleAccess(token),
  ]);

  if (!conversation.ok) {
    return <ErrorState message={conversation.error} />;
  }

  const unrestricted = !access || access.unrestricted;
  const canAccessEvidence =
    unrestricted || Boolean(access?.permissions.includes("chat:moderation:manage"));

  return (
    <ChatEvidenceWorkspace
      conversation={conversation.data}
      canAccessEvidence={canAccessEvidence}
      initialCaseRef={query.caseRef ?? ""}
      initialReason={query.reason ?? ""}
      highlightedMessageId={query.messageId ?? null}
    />
  );
}
