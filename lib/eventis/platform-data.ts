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

export interface AdminLiveParticipant {
  identity: string;
  userId: string | null;
  name: string;
  avatarUrl: string | null;
  email: string | null;
  phone: string | null;
  role: "host" | "cohost" | "viewer" | "caller";
  canPublish: boolean;
  canPublishData: boolean;
  joinedAt: string | null;
  isPublishingAudio: boolean;
  isPublishingVideo: boolean;
}

export interface AdminLiveRoomDetails {
  room: {
    id: string;
    kind: "broadcast" | "call";
    title: string;
    mode: "video" | "voice";
    host: { id: string; name: string; avatar?: string } | null;
    startedAt: string | null;
    chatEnabled: boolean;
    blockedUserIds: string[];
  };
  participants: AdminLiveParticipant[];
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
  authorAvatarUrl?: string | null;
  body: string;
  deletedAt: string | null;
  createdAt: string;
}

export interface AdminEventLike {
  id: string;
  userId: string;
  name: string;
  username: string | null;
  avatarUrl: string | null;
  createdAt: string;
}

export interface AdminEventSave {
  userId: string;
  name: string;
  username: string | null;
  avatarUrl: string | null;
  createdAt: string;
}

export interface AdminEventShare {
  id: string;
  channel: "DIRECT_CHAT" | "GROUP_CHAT" | "EXTERNAL";
  sharerId: string | null;
  sharerName: string;
  sharerAvatarUrl: string | null;
  sharedWithId: string | null;
  sharedWithName: string;
  sharedWithType: "USER" | "GROUP" | "EXTERNAL";
  source: string;
  createdAt: string;
}

export interface AdminEventDailyStat {
  date: string;
  impressions: number;
  views: number;
  clicks: number;
  saves: number;
  shares: number;
  websiteClicks: number;
}

export interface AdminEventReview {
  id: string;
  userId: string;
  authorName: string;
  authorAvatarUrl: string | null;
  rating: number;
  comment: string | null;
  createdAt: string;
}

export interface AdminEventReport {
  id: string;
  reporterId: string;
  reporterName: string;
  reason: string;
  details: string | null;
  status: string;
  createdAt: string;
}

export interface AdminEventInsights {
  eventId: string;
  fullInsightsAvailable: boolean;
  totals: {
    views: number;
    impressions: number;
    clicks: number;
    websiteClicks: number;
    likes: number;
    comments: number;
    saves: number;
    shares: number;
    reviews: number;
    ratingAvg: number;
    reports: number;
  };
  daily: AdminEventDailyStat[];
  likes: AdminEventLike[];
  comments: AdminEventComment[];
  saves: AdminEventSave[];
  shares: AdminEventShare[];
  reviews: AdminEventReview[];
  reports: AdminEventReport[];
}

export interface AdminStoryViewer {
  userId: string;
  name: string;
  username: string | null;
  avatarUrl: string | null;
  viewedAt: string;
}

export interface AdminStoryReply {
  id: string;
  userId: string;
  senderName: string;
  senderAvatarUrl: string | null;
  reaction: string | null;
  text: string | null;
  createdAt: string;
}

export interface AdminStoryInsights {
  story: AdminStoriesPayload["items"][number] & {
    organisationId?: string | null;
    fit?: string;
  };
  fullInsightsAvailable: boolean;
  totals: {
    views: number;
    replies: number;
    reactions: number;
    interactions: number;
  };
  viewers: AdminStoryViewer[];
  replies: AdminStoryReply[];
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
    toResult(() =>
      apiFetch<AdminBookingsPayload>("/admin/bookings", {
        token,
        query: { limit: 500 },
      }),
    ),
);

export const loadAdminStories = cache(
  async (token: string): Promise<Result<AdminStoriesPayload>> =>
    toResult(() =>
      apiFetch<AdminStoriesPayload>("/admin/stories", {
        token,
        query: { includeExpired: "true", limit: 300 },
      }),
    ),
);

export const loadAdminStoryInsights = cache(
  async (
    token: string,
    story: AdminStoriesPayload["items"][number],
  ): Promise<AdminStoryInsights> => {
    if (USE_MOCK_DATA) {
      return {
        story,
        fullInsightsAvailable: true,
        totals: {
          views: story.viewsCount,
          replies: 0,
          reactions: 0,
          interactions: 0,
        },
        viewers: [],
        replies: [],
      };
    }

    const rich = await toResult(() =>
      apiFetch<Omit<AdminStoryInsights, "fullInsightsAvailable">>(
        `/admin/stories/${encodeURIComponent(story.id)}/insights`,
        { token },
      ),
    );
    if (rich.ok) {
      return { ...rich.data, fullInsightsAvailable: true };
    }

    // Graceful fallback before /admin/stories/:id/insights is deployed:
    // attempt /statuses/:id/views (if permitted) and return the story metadata cleanly.
    const viewsRes = await toResult(() =>
      apiFetch<{
        status_id: string;
        views_count: number;
        viewers: {
          id: string;
          name: string;
          avatar_url?: string | null;
          avatarUrl?: string | null;
          viewed_at: string;
        }[];
      }>(`/statuses/${encodeURIComponent(story.id)}/views`, { token }),
    );

    const viewers: AdminStoryViewer[] =
      viewsRes.ok && Array.isArray(viewsRes.data.viewers)
        ? viewsRes.data.viewers.map((v) => ({
            userId: v.id,
            name: v.name || "",
            username: null,
            avatarUrl: v.avatar_url ?? v.avatarUrl ?? null,
            viewedAt: v.viewed_at,
          }))
        : [];

    return {
      story,
      fullInsightsAvailable: false,
      totals: {
        views: Math.max(story.viewsCount, viewers.length),
        replies: 0,
        reactions: 0,
        interactions: 0,
      },
      viewers,
      replies: [],
    };
  },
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

export const loadAdminEventInsights = cache(
  async (token: string, eventId: string, fallbackViews = 0): Promise<AdminEventInsights> => {
    if (USE_MOCK_DATA) {
      return {
        eventId,
        fullInsightsAvailable: true,
        totals: {
          views: fallbackViews,
          impressions: 0,
          clicks: 0,
          websiteClicks: 0,
          likes: 0,
          comments: 0,
          saves: 0,
          shares: 0,
          reviews: 0,
          ratingAvg: 0,
          reports: 0,
        },
        daily: [],
        likes: [],
        comments: [],
        saves: [],
        shares: [],
        reviews: [],
        reports: [],
      };
    }

    const rich = await toResult(() =>
      apiFetch<Omit<AdminEventInsights, "fullInsightsAvailable">>(
        `/admin/events/${encodeURIComponent(eventId)}/insights`,
        { token },
      ),
    );
    if (rich.ok) {
      return { ...rich.data, fullInsightsAvailable: true };
    }

    // Graceful fallback against live servers before /admin/events/:id/insights is deployed:
    // paginates the live /events/:id/likes endpoint (up to 10 pages) and loads /admin/events/:id/comments.
    const [likesRes, commentsRes] = await Promise.all([
      toResult(async () => {
        const allItems: {
          id: string;
          userId: string;
          username: string | null;
          displayName: string | null;
          avatarUrl: string | null;
          createdAt: string;
        }[] = [];
        let total = 0;
        for (let page = 1; page <= 10; page += 1) {
          const res = await apiFetch<{
            items: {
              id: string;
              userId: string;
              username: string | null;
              displayName: string | null;
              avatarUrl: string | null;
              createdAt: string;
            }[];
            total: number;
          }>(`/events/${encodeURIComponent(eventId)}/likes`, {
            token,
            query: { page, limit: 100 },
          });
          allItems.push(...res.items);
          total = res.total;
          if (allItems.length >= total || res.items.length === 0) break;
        }
        return { items: allItems, total };
      }),
      toResult(
        async () =>
          (
            await apiFetch<{ items: AdminEventComment[] }>(
              `/admin/events/${encodeURIComponent(eventId)}/comments`,
              { token },
            )
          ).items,
      ),
    ]);

    const likes: AdminEventLike[] = likesRes.ok
      ? likesRes.data.items.map((item) => ({
          id: item.id,
          userId: item.userId,
          name: item.displayName || item.username || "",
          username: item.username,
          avatarUrl: item.avatarUrl,
          createdAt: item.createdAt,
        }))
      : [];

    const comments = commentsRes.ok ? commentsRes.data : [];

    return {
      eventId,
      fullInsightsAvailable: false,
      totals: {
        views: fallbackViews,
        impressions: 0,
        clicks: 0,
        websiteClicks: 0,
        likes: likesRes.ok ? likesRes.data.total : likes.length,
        comments: comments.filter((c) => !c.deletedAt).length,
        saves: 0,
        shares: 0,
        reviews: 0,
        ratingAvg: 0,
        reports: 0,
      },
      daily: [],
      likes,
      comments,
      saves: [],
      shares: [],
      reviews: [],
      reports: [],
    };
  },
);
