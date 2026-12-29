import type { Metadata } from "next";

import { ContactInboxWorkspace } from "@/components/eventis/contact-inbox-workspace";
import { ErrorState } from "@/components/ui/states";
import { loadConsoleAccess } from "@/lib/eventis/console-access";
import { loadContactMessages } from "@/lib/eventis/contact-data";
import { can } from "@/lib/permissions";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Contact inbox" };

export default async function ContactInboxPage() {
  const { token, user } = await requireAdmin();
  const [messagesRes, access] = await Promise.all([
    loadContactMessages(token, { limit: 100 }),
    loadConsoleAccess(token),
  ]);

  if (!messagesRes.ok) {
    return <ErrorState message={messagesRes.error} />;
  }

  const unrestricted = !access || access.unrestricted;
  const canManage =
    can(user, "reports:manage") &&
    (unrestricted || Boolean(access?.permissions.includes("reports:manage")));

  return (
    <ContactInboxWorkspace
      initialItems={messagesRes.data.items}
      canManage={canManage}
    />
  );
}
