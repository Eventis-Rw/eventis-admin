import "server-only";

import { cache } from "react";

import { apiFetch, toResult } from "@/lib/api";
import { USE_MOCK_DATA } from "@/lib/config";
import type { AdminUser, Result } from "@/types";

export interface EnrichedAdminUser extends AdminUser {
  posterKind?: "INDIVIDUAL" | "BUSINESS";
  lastSeenAt?: string | null;
  emailVerified?: boolean;
  phoneVerified?: boolean;
  authProviders?: string[];
  organisationsCount?: number;
  verifiedOrganisationsCount?: number;
  isScannerStaff?: boolean;
  hasLoveProfile?: boolean;
  liveHostApproved?: boolean;
  eventsCount?: number;
  bookingsCount?: number;
  storiesCount?: number;
}

export interface UserOverview {
  user: {
    id: string;
    phone: string | null;
    email: string | null;
    username: string | null;
    firstName: string | null;
    lastName: string | null;
    displayName: string | null;
    avatarUrl: string | null;
    bio: string | null;
    location: string | null;
    gender: string | null;
    dateOfBirth: string | null;
    accountType: "CUSTOMER" | "POSTER" | "LOVE";
    posterKind: "INDIVIDUAL" | "BUSINESS";
    role: "CUSTOMER" | "ADMIN";
    status: "ACTIVE" | "INACTIVE" | "PENDING_DELETION";
    emailVerifiedAt: string | null;
    phoneVerifiedAt: string | null;
    termsVersion: string | null;
    termsAcceptedAt: string | null;
    lastSeenAt: string | null;
    createdAt: string;
    updatedAt: string;
  };
  authProviders: string[];
  activeSessions: number;
  counts: {
    events: number;
    ticketOrders: number;
    statuses: number;
    reportsReceived: number;
    sentMessages: number;
  };
  organisations: {
    id: string;
    name: string;
    description: string;
    location: string;
    businessType: string | null;
    verificationStatus: "UNVERIFIED" | "PENDING" | "VERIFIED" | "REJECTED";
    eventsCount: number;
    storiesCount: number;
    membersCount: number;
    createdAt: string;
  }[];
  organiserApplications: {
    id: string;
    name: string;
    status: string;
    location: string;
    submittedAt: string | null;
    rejectionReason: string | null;
    createdAt: string;
  }[];
  organiserSubscriptions: {
    id: string;
    planName: string;
    interval: string;
    status: string;
    startsAt: string | null;
    expiresAt: string | null;
    postsRemaining: number | null;
  }[];
  scannerStaff: {
    id: string;
    email: string;
    name: string;
    status: string;
    lastLoginAt: string | null;
    scansCount: number;
    assignedEvents: { eventId: string; title: string }[];
  }[];
  loveProfile: {
    id: string;
    username: string;
    city: string;
    country: string;
    isHidden: boolean;
    lastActiveAt: string | null;
  } | null;
  liveHostRequests: {
    id: string;
    status: string;
    reason: string;
    createdAt: string;
    reviewedAt: string | null;
  }[];
  liveWallet: {
    balance: string;
    earningsMinor: string;
    pendingEarningsMinor: string;
  } | null;
  recentEvents: {
    id: string;
    title: string;
    status: string;
    startDate: string;
    location: string;
    viewsCount: number;
    createdAt: string;
  }[];
  recentTicketOrders: {
    id: string;
    orderCode: string;
    eventTitle: string;
    tierName: string;
    quantity: number;
    totalPriceMinor: string;
    currency: string;
    status: string;
    createdAt: string;
  }[];
  recentStories: {
    id: string;
    mediaType: string;
    caption: string | null;
    viewsCount: number;
    expiresAt: string;
    createdAt: string;
  }[];
  auditTrail: {
    id: string;
    action: string;
    subjectType: string;
    subjectId: string | null;
    createdAt: string;
  }[];
}

export interface AdminOrganisationRow {
  id: string;
  name: string;
  description: string;
  activities: string;
  location: string;
  website: string | null;
  businessType: string | null;
  logoUrl: string | null;
  verificationStatus: "UNVERIFIED" | "PENDING" | "VERIFIED" | "REJECTED";
  eventsCount: number;
  storiesCount: number;
  membersCount: number;
  createdAt: string;
  owner: {
    id: string;
    name: string;
    email: string | null;
    phone: string | null;
    posterKind: "INDIVIDUAL" | "BUSINESS";
    status: string;
    activePlan: string | null;
  };
}

export interface AdminBookingsPayload {
  summary: {
    totalOrders: number;
    confirmedOrders: number;
    pendingOrders: number;
    cancelledOrders: number;
    refundedOrders: number;
    totalRevenueMinor: string;
    currency: string;
    totalPasses: number;
    checkedInPasses: number;
    activeGates: number;
    scannerStaffCount: number;
  };
  orders: {
    id: string;
    reference: string;
    eventId: string;
    eventTitle: string;
    userId: string;
    userName: string;
    userEmail: string | null;
    userPhone: string | null;
    tierName: string;
    sectionName: string | null;
    tableLabel: string | null;
    quantity: number;
    totalAmountMinor: string;
    currency: string;
    paymentMethod: string;
    status: "PENDING_PAYMENT" | "CONFIRMED" | "EXPIRED" | "CANCELLED" | "FAILED" | "REFUNDED";
    paidAt: string | null;
    refundedAt: string | null;
    refundReason: string | null;
    createdAt: string;
    tickets: {
      id: string;
      code: string;
      tier: string;
      attendeeName: string;
      seatLabel: string | null;
      tableLabel: string | null;
      status: "ISSUED" | "CHECKED_IN" | "CANCELLED";
      checkedInAt: string | null;
      isInside: boolean;
    }[];
  }[];
  recentCheckIns: {
    id: string;
    eventId: string;
    eventTitle: string;
    ticketCode: string | null;
    gateName: string;
    staffName: string;
    action: string;
    syncedFromOffline: boolean;
    scannedAt: string;
  }[];
  scannerStaff: {
    id: string;
    name: string;
    email: string;
    status: string;
    lastLoginAt: string | null;
    scansCount: number;
    events: string[];
  }[];
}

export interface AdminStoriesPayload {
  summary: {
    total: number;
    active: number;
    expired: number;
    totalViews: number;
  };
  items: {
    id: string;
    userId: string;
    authorName: string;
    authorAvatarUrl: string | null;
    organisationName: string | null;
    eventId: string | null;
    eventTitle: string | null;
    mediaUrl: string | null;
    mediaType: string;
    caption: string | null;
    background: string;
    viewsCount: number;
    isExpired: boolean;
    expiresAt: string;
    createdAt: string;
  }[];
}

export interface AdminLiveRoomsPayload {
  configured: boolean;
  capacity: number;
  liveRooms: {
    id: string;
    title: string;
    mode: "video" | "voice";
    host: { id: string; name: string; avatar?: string };
    startedAt: string;
    endsAt: string;
    participants: number;
    viewers: number;
    chatEnabled: boolean;
  }[];
  activeGroupCallRooms: {
    roomName: string;
    mode: "video" | "voice";
    participants: number;
  }[];
  config: {
    coinsEnabled: boolean;
    giftsEnabled: boolean;
    liveEnabled: boolean;
    storiesEnabled: boolean;
    maintenanceMode: boolean;
  };
}

export interface AdminChatExtrasPayload {
  calls: {
    id: string;
    conversationId: string;
    conversationTitle: string;
    conversationType: string;
    callerId: string;
    callerName: string;
    type: string;
    status: string;
    startedAt: string;
    answeredAt: string | null;
    endedAt: string | null;
  }[];
  polls: {
    id: string;
    question: string;
    conversationId: string;
    conversationTitle: string;
    creatorName: string;
    totalVotes: number;
    options: { id: string; text: string; votes: number }[];
    createdAt: string;
  }[];
  lists: {
    id: string;
    title: string;
    conversationId: string;
    conversationTitle: string;
    creatorName: string;
    currency: string;
    targetAmount: number | null;
    totalEntries: number;
    paidEntries: number;
    totalCollected: number;
    createdAt: string;
  }[];
}

export interface PlatformActivityItem {
  id: string;
  at: string;
  category: string;
  action: string;
  actorId: string | null;
  actorName: string;
  actorRole: string;
  target: string;
  detail: string;
  status?: string;
}

export interface AdminEventComment {
  id: string;
  eventId: string;
  userId: string;
  authorName: string;
  body: string;
  deletedAt: string | null;
  createdAt: string;
}

export const loadEnrichedUsers = cache(
  async (token: string): Promise<Result<EnrichedAdminUser[]>> => {
    if (USE_MOCK_DATA) return { ok: true, data: [] };
    const enriched = await toResult(
      async () =>
        (await apiFetch<{ items: EnrichedAdminUser[] }>("/admin/users/directory", { token })).items,
    );
    if (enriched.ok) return enriched;
    return toResult(
      async () =>
        (await apiFetch<{ items: EnrichedAdminUser[] }>("/admin/users", { token })).items,
    );
  },
);

export const loadUserOverview = cache(
  async (token: string, userId: string): Promise<Result<UserOverview>> =>
    toResult(() =>
      apiFetch<UserOverview>(`/admin/users/${encodeURIComponent(userId)}/overview`, { token }),
    ),
);

export const loadOrganisations = cache(
  async (token: string): Promise<Result<AdminOrganisationRow[]>> =>
    toResult(
      async () =>
        (await apiFetch<{ items: AdminOrganisationRow[] }>("/admin/organisations", { token })).items,
    ),
);

export const loadAdminBookings = cache(
  async (token: string): Promise<Result<AdminBookingsPayload>> =>
    toResult(() => apiFetch<AdminBookingsPayload>("/admin/bookings", { token })),
);

export const loadAdminStories = cache(
  async (token: string): Promise<Result<AdminStoriesPayload>> =>
    toResult(() => apiFetch<AdminStoriesPayload>("/admin/stories", { token })),
);

export const loadAdminLiveRooms = cache(
  async (token: string): Promise<Result<AdminLiveRoomsPayload>> =>
    toResult(() => apiFetch<AdminLiveRoomsPayload>("/admin/live/rooms", { token })),
);

export const loadChatExtras = cache(
  async (token: string): Promise<Result<AdminChatExtrasPayload>> =>
    toResult(() => apiFetch<AdminChatExtrasPayload>("/admin/chat/extras", { token })),
);

export const loadPlatformActivity = cache(
  async (
    token: string,
    params?: { category?: string; userId?: string; search?: string; limit?: number },
  ): Promise<Result<PlatformActivityItem[]>> =>
    toResult(
      async () =>
        (
          await apiFetch<{ items: PlatformActivityItem[] }>("/admin/activity", {
            token,
            query: params,
          })
        ).items,
    ),
);
