"use server";

import { revalidatePath } from "next/cache";

import { apiFetch, toResult } from "@/lib/api";
import { USE_MOCK_DATA } from "@/lib/config";
import type { EventisSettings } from "@/lib/eventis/console-settings";
import type {
  AdminEventComment,
  AdminLiveRoomDetails,
} from "@/lib/eventis/platform-data";
import { requireAdmin } from "@/lib/session";

export type ActionResult<T = undefined> =
  | { ok: true; message: string; data?: T }
  | { ok: false; message: string };

async function mutate(
  path: string,
  method: "POST" | "PUT" | "PATCH" | "DELETE",
  body: unknown,
  pathsToRevalidate: string[],
  successMessage: string,
): Promise<ActionResult> {
  const { token } = await requireAdmin();
  if (USE_MOCK_DATA) {
    return { ok: false, message: "Switch to API mode to perform this action." };
  }
  const result = await toResult(() => apiFetch(path, { token, method, body }));
  if (!result.ok) return { ok: false, message: result.error };
  for (const p of pathsToRevalidate) revalidatePath(p);
  return { ok: true, message: successMessage };
}

export async function updateUserRoleAction(
  userId: string,
  payload: {
    accountType?: "CUSTOMER" | "POSTER" | "LOVE";
    posterKind?: "INDIVIDUAL" | "BUSINESS";
    role?: "CUSTOMER" | "ADMIN";
  },
): Promise<ActionResult> {
  return mutate(
    `/admin/users/${encodeURIComponent(userId)}/role`,
    "PATCH",
    payload,
    ["/eventis/users", `/eventis/users/${userId}`, "/eventis/organisers", "/eventis"],
    "Account role updated.",
  );
}

export async function revokeUserSessionsAction(userId: string): Promise<ActionResult> {
  return mutate(
    `/admin/users/${encodeURIComponent(userId)}/revoke-sessions`,
    "POST",
    undefined,
    [`/eventis/users/${userId}`, "/eventis/audit"],
    "All active sessions for this user have been signed out.",
  );
}

export async function setOrganisationVerificationAction(
  orgId: string,
  verificationStatus: "UNVERIFIED" | "PENDING" | "VERIFIED" | "REJECTED",
  reason?: string,
): Promise<ActionResult> {
  return mutate(
    `/admin/organisations/${encodeURIComponent(orgId)}/verification`,
    "PATCH",
    { verificationStatus, ...(reason ? { reason } : {}) },
    ["/eventis/organisers", "/eventis/users", "/eventis/audit"],
    verificationStatus === "VERIFIED"
      ? "Organisation verified with Eventis badge."
      : `Verification status updated to ${verificationStatus.toLowerCase()}.`,
  );
}

export async function updateEventStatusAction(
  eventId: string,
  status: "draft" | "published" | "paused" | "cancelled",
  reason: string,
): Promise<ActionResult> {
  const trimmed = reason.trim();
  if (!trimmed) return { ok: false, message: "Enter a reason for this status change." };
  return mutate(
    `/admin/events/${encodeURIComponent(eventId)}/status`,
    "PATCH",
    { status, reason: trimmed },
    ["/eventis/events", "/eventis", "/eventis/activity", "/eventis/audit"],
    `Event status changed to ${status}.`,
  );
}

export async function deleteEventAction(
  eventId: string,
  reason: string,
): Promise<ActionResult> {
  const trimmed = reason.trim();
  if (!trimmed) return { ok: false, message: "Enter a reason before removing this event." };
  return mutate(
    `/admin/events/${encodeURIComponent(eventId)}`,
    "DELETE",
    { reason: trimmed },
    ["/eventis/events", "/eventis", "/eventis/activity", "/eventis/audit"],
    "Event permanently removed.",
  );
}

export async function fetchEventCommentsAction(
  eventId: string,
): Promise<ActionResult<AdminEventComment[]>> {
  const { token } = await requireAdmin();
  if (USE_MOCK_DATA) return { ok: true, message: "Loaded", data: [] };
  const result = await toResult(
    async () =>
      (
        await apiFetch<{ items: AdminEventComment[] }>(
          `/admin/events/${encodeURIComponent(eventId)}/comments`,
          { token },
        )
      ).items,
  );
  if (!result.ok) return { ok: false, message: result.error };
  return { ok: true, message: "Loaded", data: result.data };
}

export async function deleteEventCommentAction(
  eventId: string,
  commentId: string,
  reason: string,
): Promise<ActionResult> {
  return mutate(
    `/admin/events/${encodeURIComponent(eventId)}/comments/${encodeURIComponent(commentId)}`,
    "DELETE",
    { reason: reason.trim() || "Removed by moderator" },
    ["/eventis/events", "/eventis/audit"],
    "Comment removed.",
  );
}

export async function refundBookingAction(
  orderId: string,
  reason: string,
): Promise<ActionResult> {
  const trimmed = reason.trim();
  if (!trimmed) return { ok: false, message: "Enter a reason for cancelling/refunding this order." };
  return mutate(
    `/admin/bookings/${encodeURIComponent(orderId)}/refund`,
    "POST",
    { reason: trimmed },
    ["/eventis/bookings", "/eventis", "/eventis/activity", "/eventis/audit"],
    "Order updated and linked ticket passes cancelled.",
  );
}

export async function resendBookingTicketsAction(
  orderId: string,
  email?: string,
): Promise<ActionResult<{ sentTo: string; passCount: number }>> {
  const { token } = await requireAdmin();
  if (USE_MOCK_DATA) {
    return { ok: false, message: "Switch to API mode to resend ticket emails." };
  }
  const trimmedEmail = email?.trim() || undefined;
  const result = await toResult(() =>
    apiFetch<{ orderId: string; orderCode: string; sentTo: string; passCount: number }>(
      `/admin/bookings/${encodeURIComponent(orderId)}/resend-tickets`,
      {
        token,
        method: "POST",
        body: trimmedEmail ? { email: trimmedEmail } : {},
      },
    ),
  );
  if (!result.ok) return { ok: false, message: result.error };
  revalidatePath(`/eventis/bookings/${orderId}`);
  revalidatePath("/eventis/audit");
  const noun = result.data.passCount === 1 ? "ticket" : `${result.data.passCount} tickets`;
  return {
    ok: true,
    message: `Official PDF ${noun} resent to ${result.data.sentTo}.`,
    data: { sentTo: result.data.sentTo, passCount: result.data.passCount },
  };
}

export async function deleteStoryAction(
  storyId: string,
  reason: string,
): Promise<ActionResult> {
  const trimmed = reason.trim();
  if (!trimmed) return { ok: false, message: "Enter a reason for removing this story." };
  return mutate(
    `/admin/stories/${encodeURIComponent(storyId)}`,
    "DELETE",
    { reason: trimmed },
    ["/eventis/stories", "/eventis/activity", "/eventis/audit"],
    "Story removed.",
  );
}

export async function forceEndLiveRoomAction(
  roomId: string,
  reason: string,
): Promise<ActionResult> {
  const trimmed = reason.trim() || "Ended by administrator";
  return mutate(
    `/admin/live/rooms/${encodeURIComponent(roomId)}`,
    "DELETE",
    { reason: trimmed },
    ["/eventis/live", "/eventis/activity", "/eventis/audit"],
    "Live room ended immediately.",
  );
}

export async function fetchLiveRoomDetailsAction(
  roomId: string,
): Promise<ActionResult<AdminLiveRoomDetails>> {
  const { token } = await requireAdmin();
  if (USE_MOCK_DATA) {
    return { ok: false, message: "Switch to API mode to inspect live participants." };
  }
  const result = await toResult(() =>
    apiFetch<AdminLiveRoomDetails>(
      `/admin/live/rooms/${encodeURIComponent(roomId)}/participants`,
      { token },
    ),
  );
  if (!result.ok) return { ok: false, message: result.error };
  return { ok: true, message: "Loaded", data: result.data };
}

export async function updateLiveRoomSettingsAction(
  roomId: string,
  patch: { chatEnabled?: boolean; title?: string },
): Promise<ActionResult> {
  return mutate(
    `/admin/live/rooms/${encodeURIComponent(roomId)}`,
    "PATCH",
    patch,
    ["/eventis/live", "/eventis/audit"],
    patch.chatEnabled !== undefined
      ? patch.chatEnabled
        ? "Live chat enabled."
        : "Live chat disabled."
      : "Live room updated.",
  );
}

export async function moderateLiveParticipantAction(
  roomId: string,
  identity: string,
  action: "remove_from_stage" | "mute_chat" | "unmute_chat" | "kick" | "block",
  reason?: string,
): Promise<ActionResult> {
  const labels: Record<typeof action, string> = {
    remove_from_stage: "Removed from stage.",
    mute_chat: "Participant muted in chat.",
    unmute_chat: "Participant unmuted in chat.",
    kick: "Participant removed from room.",
    block: "Participant blocked from this live room.",
  };
  return mutate(
    `/admin/live/rooms/${encodeURIComponent(roomId)}/participants/${encodeURIComponent(identity)}/moderate`,
    "POST",
    { action, ...(reason?.trim() ? { reason: reason.trim() } : {}) },
    ["/eventis/live", "/eventis/audit"],
    labels[action],
  );
}

export async function updateLiveFeatureFlagsAction(flags: {
  coinsEnabled?: boolean;
  giftsEnabled?: boolean;
  liveEnabled?: boolean;
  storiesEnabled?: boolean;
  maintenanceMode?: boolean;
}): Promise<ActionResult> {
  const { token } = await requireAdmin();
  if (USE_MOCK_DATA) {
    return { ok: false, message: "Switch to API mode to update platform switches." };
  }
  const current = await toResult(() =>
    apiFetch<EventisSettings>("/admin/eventis/settings", { token }),
  );
  if (!current.ok) return { ok: false, message: current.error };

  const body = {
    displayName: current.data.displayName,
    supportEmail: current.data.supportEmail,
    announcement: current.data.announcement,
    coinsEnabled: flags.coinsEnabled ?? current.data.coinsEnabled ?? false,
    giftsEnabled: flags.giftsEnabled ?? current.data.giftsEnabled ?? false,
    liveEnabled: flags.liveEnabled ?? current.data.liveEnabled ?? true,
    storiesEnabled: flags.storiesEnabled ?? current.data.storiesEnabled ?? true,
    maintenanceMode: flags.maintenanceMode ?? current.data.maintenanceMode ?? false,
    revision: current.data.revision,
  };
  const saved = await toResult(() =>
    apiFetch<EventisSettings>("/admin/eventis/settings", {
      token,
      method: "PUT",
      body,
    }),
  );
  if (!saved.ok) return { ok: false, message: saved.error };
  revalidatePath("/eventis/live");
  revalidatePath("/eventis/settings");
  revalidatePath("/eventis", "layout");
  return { ok: true, message: "Platform feature switches saved." };
}
