import "server-only";

import { cache } from "react";

import { apiFetch, toResult } from "@/lib/api";
import { USE_MOCK_DATA } from "@/lib/config";
import type {
  ChatConversationSummary,
  ChatConversationsPayload,
  ChatConversationStatus,
  ChatConversationType,
  ChatOverview,
  ChatReport,
  Result,
} from "@/types";

const EMPTY_OVERVIEW: ChatOverview = {
  totalConversations: 0,
  totalDirect: 0,
  totalGroup: 0,
  activeGroups: 0,
  publicGroups: 0,
  privateGroups: 0,
  suspendedGroups: 0,
  registeredGroupMembers: 0,
  totalMessages: 0,
  reportedConversations: 0,
};

export const loadChatOverview = cache(
  async (token: string): Promise<Result<ChatOverview>> =>
    USE_MOCK_DATA
      ? { ok: true, data: EMPTY_OVERVIEW }
      : toResult(() => apiFetch<ChatOverview>("/admin/chat/overview", { token })),
);

export const loadChatConversations = cache(
  async (
    token: string,
    query: {
      type?: ChatConversationType;
      status?: ChatConversationStatus;
      query?: string;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<Result<ChatConversationsPayload>> => {
    if (USE_MOCK_DATA) {
      return { ok: true, data: { items: [], page: 1, limit: 20, total: 0 } };
    }
    const safeLimit = Math.min(100, Math.max(1, query.limit ?? 50));
    return toResult(() =>
      apiFetch<ChatConversationsPayload>("/admin/chat/conversations", {
        token,
        query: {
          type: query.type,
          status: query.status,
          query: query.query,
          page: query.page ?? 1,
          limit: safeLimit,
        },
      }),
    );
  },
);

/**
 * Loads up to `maxPages * 100` Eventis conversations using backend-safe page sizes (<= 100).
 */
export const loadAllChatConversations = cache(
  async (token: string, maxPages = 5): Promise<Result<ChatConversationsPayload>> => {
    if (USE_MOCK_DATA) {
      return { ok: true, data: { items: [], page: 1, limit: 100, total: 0 } };
    }
    const first = await loadChatConversations(token, { page: 1, limit: 100 });
    if (!first.ok) return first;

    const items = [...first.data.items];
    const total = first.data.total;
    const totalPages = Math.min(maxPages, Math.ceil(total / 100));

    if (totalPages > 1) {
      const rest = await Promise.all(
        Array.from({ length: totalPages - 1 }, (_, i) =>
          loadChatConversations(token, { page: i + 2, limit: 100 }),
        ),
      );
      for (const pageResult of rest) {
        if (pageResult.ok) items.push(...pageResult.data.items);
      }
    }

    return {
      ok: true,
      data: {
        items,
        page: 1,
        limit: items.length,
        total,
      },
    };
  },
);

export const loadChatConversation = cache(
  async (token: string, id: string): Promise<Result<ChatConversationSummary>> =>
    USE_MOCK_DATA
      ? { ok: false, error: "This conversation is not available in demo mode." }
      : toResult(() =>
          apiFetch<ChatConversationSummary>(`/admin/chat/conversations/${id}`, { token }),
        ),
);

export const loadChatReports = cache(
  async (token: string, status?: string): Promise<Result<ChatReport[]>> =>
    USE_MOCK_DATA
      ? { ok: true, data: [] }
      : toResult(() =>
          apiFetch<ChatReport[]>("/admin/chat/reports", {
            token,
            query: { status },
          }),
        ),
);
