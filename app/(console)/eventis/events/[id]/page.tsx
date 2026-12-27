import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { EventDetailView } from "@/components/eventis/event-detail-view";
import type { OrganiserInfo } from "@/components/eventis/events-table";
import { ErrorState } from "@/components/ui/states";
import { loadConsoleAccess } from "@/lib/eventis/console-access";
import { loadEvents, loadUsers } from "@/lib/eventis/data";
import {
  loadAdminBookings,
  loadAdminEventInsights,
  loadAdminStories,
  type AdminEventInsights,
} from "@/lib/eventis/platform-data";
import { fullName } from "@/lib/format";
import { requireAdmin } from "@/lib/session";
import type { AdminUser } from "@/types";

export const metadata: Metadata = { title: "Event Overview" };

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

export default async function EventDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [{ token }, { id }] = await Promise.all([requireAdmin(), params]);
  const access = await loadConsoleAccess(token);
  const unrestricted = !access || access.unrestricted;
  const canManage = unrestricted || Boolean(access?.permissions.includes("events:manage"));
  const canReadBookings =
    unrestricted || Boolean(access?.permissions.includes("bookings:read"));
  const canReadStories =
    unrestricted || Boolean(access?.permissions.includes("stories:manage"));

  const [events, users, bookings, stories] = await Promise.all([
    loadEvents(token),
    loadUsers(token),
    canReadBookings ? loadAdminBookings(token) : Promise.resolve(null),
    canReadStories ? loadAdminStories(token) : Promise.resolve(null),
  ]);

  if (!events.ok) return <ErrorState message={events.error} />;

  const event = events.data.items.find((item) => item.id === id);
  if (!event) notFound();

  const rawInsights = await loadAdminEventInsights(token, event.id, event.views_count);

  const usersById = new Map<string, AdminUser>();
  if (users.ok) {
    for (const u of users.data) {
      usersById.set(u.id, u);
    }
  }

  // Hydrate full names & avatars for every contributor from the full admin user directory
  // so nobody ever appears as a blank or generic "User".
  const insights: AdminEventInsights = {
    ...rawInsights,
    likes: rawInsights.likes.map((like) => ({
      ...like,
      name: resolvePersonName(like.userId, like.name, usersById),
      avatarUrl: resolvePersonAvatar(like.userId, like.avatarUrl, usersById),
    })),
    comments: rawInsights.comments.map((comment) => ({
      ...comment,
      authorName: resolvePersonName(comment.userId, comment.authorName, usersById),
      authorAvatarUrl: resolvePersonAvatar(
        comment.userId,
        comment.authorAvatarUrl,
        usersById,
      ),
    })),
    saves: rawInsights.saves.map((save) => ({
      ...save,
      name: resolvePersonName(save.userId, save.name, usersById),
      avatarUrl: resolvePersonAvatar(save.userId, save.avatarUrl, usersById),
    })),
    shares: rawInsights.shares.map((share) => ({
      ...share,
      sharerName: share.sharerId
        ? resolvePersonName(share.sharerId, share.sharerName, usersById)
        : share.sharerName,
      sharerAvatarUrl: resolvePersonAvatar(
        share.sharerId,
        share.sharerAvatarUrl,
        usersById,
      ),
      sharedWithName:
        share.sharedWithType === "USER" && share.sharedWithId
          ? resolvePersonName(share.sharedWithId, share.sharedWithName, usersById)
          : share.sharedWithName,
    })),
    reviews: rawInsights.reviews.map((review) => ({
      ...review,
      authorName: resolvePersonName(review.userId, review.authorName, usersById),
      authorAvatarUrl: resolvePersonAvatar(
        review.userId,
        review.authorAvatarUrl,
        usersById,
      ),
    })),
    reports: rawInsights.reports.map((report) => ({
      ...report,
      reporterName: resolvePersonName(report.reporterId, report.reporterName, usersById),
    })),
  };

  const rawOrg = usersById.get(event.poster_id);
  const organiser: OrganiserInfo | null = rawOrg
    ? {
        id: rawOrg.id,
        name: rawOrg.organizationName ?? fullName(rawOrg),
        phone: rawOrg.phone,
        email: rawOrg.email,
        avatarUrl: rawOrg.avatarUrl,
        suspended: rawOrg.status === "INACTIVE",
      }
    : null;

  const eventOrders = bookings?.ok
    ? bookings.data.orders
        .filter((order) => order.eventId === event.id)
        .map((order) => ({
          ...order,
          userName: resolvePersonName(order.userId, order.userName, usersById),
        }))
    : [];

  const eventCheckIns = bookings?.ok
    ? bookings.data.recentCheckIns.filter((ci) => ci.eventId === event.id)
    : [];

  const eventScanners = bookings?.ok
    ? bookings.data.scannerStaff.filter((staff) =>
        staff.events.some(
          (title) => title.trim().toLowerCase() === event.title.trim().toLowerCase(),
        ),
      )
    : [];

  const eventStories = stories?.ok
    ? stories.data.items
        .filter((story) => story.eventId === event.id)
        .map((story) => ({
          ...story,
          authorName: resolvePersonName(story.userId, story.authorName, usersById),
          authorAvatarUrl: resolvePersonAvatar(
            story.userId,
            story.authorAvatarUrl,
            usersById,
          ),
        }))
    : [];

  return (
    <EventDetailView
      event={event}
      organiser={organiser}
      orders={eventOrders}
      checkIns={eventCheckIns}
      scanners={eventScanners}
      stories={eventStories}
      insights={insights}
      canManage={canManage}
    />
  );
}
