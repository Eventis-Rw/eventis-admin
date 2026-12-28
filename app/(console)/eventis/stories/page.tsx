import type { Metadata } from "next";

import { StoriesTable } from "@/components/eventis/stories-table";
import { ErrorState } from "@/components/ui/states";
import { loadConsoleAccess } from "@/lib/eventis/console-access";
import { loadUsers } from "@/lib/eventis/data";
import { loadAdminStories, type AdminStoriesPayload } from "@/lib/eventis/platform-data";
import { fullName } from "@/lib/format";
import { requireAdmin } from "@/lib/session";
import type { AdminUser } from "@/types";

export const metadata: Metadata = { title: "Stories" };

function resolveAuthorName(
  userId: string,
  existingName: string | null | undefined,
  usersById: Map<string, AdminUser>,
): string {
  const cleaned = existingName?.trim();
  if (cleaned && cleaned.toLowerCase() !== "user" && cleaned.toLowerCase() !== "unknown") {
    return cleaned;
  }
  const u = usersById.get(userId);
  if (u) return fullName(u);
  return cleaned || "Eventis Organiser";
}

export default async function StoriesPage() {
  const { token } = await requireAdmin();
  const [stories, users, access] = await Promise.all([
    loadAdminStories(token),
    loadUsers(token),
    loadConsoleAccess(token),
  ]);

  if (!stories.ok) return <ErrorState message={stories.error} />;

  const usersById = new Map<string, AdminUser>();
  if (users.ok) {
    for (const u of users.data) usersById.set(u.id, u);
  }

  const hydratedPayload: AdminStoriesPayload = {
    ...stories.data,
    items: stories.data.items.map((item) => {
      const u = usersById.get(item.userId);
      return {
        ...item,
        authorName: resolveAuthorName(item.userId, item.authorName, usersById),
        authorAvatarUrl: item.authorAvatarUrl ?? u?.avatarUrl ?? null,
      };
    }),
  };

  const canManage = !access || access.unrestricted || access.permissions.includes("stories:manage");
  return <StoriesTable payload={hydratedPayload} canManage={canManage} />;
}
