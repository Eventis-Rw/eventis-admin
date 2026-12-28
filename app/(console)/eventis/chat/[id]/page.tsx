import { redirect } from "next/navigation";

export default async function ChatConversationRedirectPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  redirect(`/eventis/chat/${encodeURIComponent(id)}/evidence`);
}
