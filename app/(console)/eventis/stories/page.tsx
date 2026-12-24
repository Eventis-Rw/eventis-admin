import type { Metadata } from "next";

import { StoriesTable } from "@/components/eventis/stories-table";
import { ErrorState } from "@/components/ui/states";
import { loadConsoleAccess } from "@/lib/eventis/console-access";
import { loadAdminStories } from "@/lib/eventis/platform-data";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Stories moderation" };

export default async function StoriesPage() {
  const { token } = await requireAdmin();
  const [stories, access] = await Promise.all([
    loadAdminStories(token),
    loadConsoleAccess(token),
  ]);

  if (!stories.ok) return <ErrorState message={stories.error} />;

  const canManage = !access || access.unrestricted || access.permissions.includes("stories:manage");
  return <StoriesTable payload={stories.data} canManage={canManage} />;
}
