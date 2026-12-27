import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { StoryDetailView } from "@/components/eventis/story-detail-view";
import { ErrorState } from "@/components/ui/states";
import { loadConsoleAccess } from "@/lib/eventis/console-access";
import { loadUsers } from "@/lib/eventis/data";
import {
  loadAdminStories,
  loadAdminStoryInsights,
  type AdminStoryInsights,
} from "@/lib/eventis/platform-data";
import { fullName } from "@/lib/format";
import { requireAdmin } from "@/lib/session";
import type { AdminUser } from "@/types";

export const metadata: Metadata = { title: "Story Overview" };

function resolvePersonName(
  userId: string | null | undefined,
  existingName: string | null | undefined,
  usersById: Map<string, AdminUser>,
): string {
  const cleaned = existingName?.trim();
  if (cleaned && cleaned.toLowerCase() !== "user" && cleaned.toLowerCase() !== "unknown") {
    return cleaned;
  }
  if (userId) {
    const u = usersById.get(userId);
    if (u) return fullName(u);
  }
  return cleaned || "Eventis Member";
}

function resolvePersonAvatar(
  userId: string | null | undefined,
  existingAvatar: string | null | undefined,
  usersById: Map<string, AdminUser>,
): string | null {
  if (existingAvatar) return existingAvatar;
  if (userId) return usersById.get(userId)?.avatarUrl ?? null;
  return null;
}

export default async function StoryDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [{ token }, { id }] = await Promise.all([requireAdmin(), params]);
  const [stories, users, access] = await Promise.all([
    loadAdminStories(token),
    loadUsers(token),
    loadConsoleAccess(token),
  ]);

  if (!stories.ok) return <ErrorState message={stories.error} />;

  const rawStory = stories.data.items.find((item) => item.id === id);
  if (!rawStory) notFound();

  const rawInsights = await loadAdminStoryInsights(token, rawStory);

  const usersById = new Map<string, AdminUser>();
  if (users.ok) {
    for (const u of users.data) usersById.set(u.id, u);
  }

  const insights: AdminStoryInsights = {
    ...rawInsights,
    story: {
      ...rawInsights.story,
      authorName: resolvePersonName(
        rawInsights.story.userId,
        rawInsights.story.authorName,
        usersById,
      ),
      authorAvatarUrl: resolvePersonAvatar(
        rawInsights.story.userId,
        rawInsights.story.authorAvatarUrl,
        usersById,
      ),
    },
    viewers: rawInsights.viewers.map((viewer) => ({
      ...viewer,
      name: resolvePersonName(viewer.userId, viewer.name, usersById),
      avatarUrl: resolvePersonAvatar(viewer.userId, viewer.avatarUrl, usersById),
    })),
    replies: rawInsights.replies.map((reply) => ({
      ...reply,
      senderName: resolvePersonName(reply.userId, reply.senderName, usersById),
      senderAvatarUrl: resolvePersonAvatar(
        reply.userId,
        reply.senderAvatarUrl,
        usersById,
      ),
    })),
  };

  const siblingStories = stories.data.items
    .filter((item) => item.userId === rawStory.userId && item.id !== rawStory.id)
    .slice(0, 5)
    .map((item) => ({
      ...item,
      authorName: resolvePersonName(item.userId, item.authorName, usersById),
      authorAvatarUrl: resolvePersonAvatar(item.userId, item.authorAvatarUrl, usersById),
    }));

  const canManage =
    !access || access.unrestricted || access.permissions.includes("stories:manage");

  return (
    <StoryDetailView
      insights={insights}
      siblingStories={siblingStories}
      canManage={canManage}
    />
  );
}
