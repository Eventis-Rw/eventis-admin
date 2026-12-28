import "server-only";

import { cache } from "react";

import { apiFetch, toResult } from "@/lib/api";
import { USE_MOCK_DATA } from "@/lib/config";
import type { ChatReport, Report, Result } from "@/types";

export interface AdminUserBlock {
  id: string;
  blockerId: string;
  blockerName: string;
  blockedId: string;
  blockedName: string;
  blockedEmail: string | null;
  blockedPhone: string | null;
  blockedUserStatus: string;
  blockedByCount: number;
  createdAt: string;
}

export interface AdminSupportTicket {
  id: string;
  userId: string;
  userName: string;
  contactEmail: string;
  category: string;
  description: string;
  reference: string | null;
  status: "OPEN" | "IN_PROGRESS" | "RESOLVED";
  createdAt: string;
  updatedAt: string;
}

export interface AdminModerationSummary {
  blocks: AdminUserBlock[];
  supportTickets: AdminSupportTicket[];
}

export type ModerationSource = "event_report" | "chat_report" | "support_ticket";

export type ModerationCaseStatus =
  | "open"
  | "in_review"
  | "resolved"
  | "dismissed";

export interface UnifiedModerationCase {
  id: string;
  source: ModerationSource;
  targetType: "event" | "user" | "group" | "conversation" | "message" | "safety";
  targetLabel: string;
  targetId: string | null;
  conversationId: string | null;
  messageId: string | null;
  category: string | null;
  reason: string;
  details: string;
  reporterId: string;
  reporterName: string;
  contactEmail: string | null;
  reference: string | null;
  status: ModerationCaseStatus;
  rawStatus: string;
  moderatorNotes: string | null;
  createdAt: string;
}

export const loadModerationSummary = cache(
  async (token: string): Promise<AdminModerationSummary> => {
    if (USE_MOCK_DATA) {
      return { blocks: [], supportTickets: [] };
    }
    const res = await toResult(() =>
      apiFetch<AdminModerationSummary>("/admin/moderation/summary", {
        token,
        query: { limit: 200 },
      }),
    );
    return res.ok ? res.data : { blocks: [], supportTickets: [] };
  },
);

export const loadEventReportsSafe = cache(
  async (token: string): Promise<Result<Report[]>> => {
    if (USE_MOCK_DATA) return { ok: true, data: [] };
    return toResult(() => apiFetch<Report[]>("/admin/reports", { token }));
  },
);

export function normalizeModerationCases(input: {
  eventReports: Report[];
  chatReports: ChatReport[];
  supportTickets: AdminSupportTicket[];
  userNames: Map<string, string>;
}): UnifiedModerationCase[] {
  const cases: UnifiedModerationCase[] = [];

  for (const r of input.eventReports) {
    cases.push({
      id: r.id,
      source: "event_report",
      targetType: r.type === "user" ? "user" : r.type === "message" ? "message" : "event",
      targetLabel: r.targetLabel,
      targetId: r.targetId,
      conversationId: null,
      messageId: null,
      category: null,
      reason: r.reason,
      details: r.details ?? "",
      reporterId: r.reporterId,
      reporterName: input.userNames.get(r.reporterId) ?? "Member",
      contactEmail: null,
      reference: null,
      status:
        r.status === "open"
          ? "open"
          : r.status === "dismissed"
            ? "dismissed"
            : "resolved",
      rawStatus: r.status,
      moderatorNotes: null,
      createdAt: r.createdAt,
    });
  }

  for (const r of input.chatReports) {
    const status: ModerationCaseStatus =
      r.status === "OPEN"
        ? "open"
        : r.status === "UNDER_REVIEW"
          ? "in_review"
          : r.status === "DISMISSED"
            ? "dismissed"
            : "resolved";

    const linkedConversationId =
      r.conversationId ??
      (r.targetId && (r.type === "group" || r.type === "conversation" || r.type === "message")
        ? r.targetId
        : null);

    cases.push({
      id: r.id,
      source: "chat_report",
      targetType: r.type,
      targetLabel: r.targetLabel,
      targetId: r.targetId,
      conversationId: linkedConversationId,
      messageId: r.messageId ?? null,
      category: r.category,
      reason: r.reason,
      details: r.details ?? "",
      reporterId: r.reporterId,
      reporterName: r.reporterLabel || input.userNames.get(r.reporterId) || "Member",
      contactEmail: null,
      reference: null,
      status,
      rawStatus: r.status,
      moderatorNotes: r.moderatorNotes,
      createdAt: r.createdAt,
    });
  }

  for (const t of input.supportTickets) {
    const status: ModerationCaseStatus =
      t.status === "OPEN"
        ? "open"
        : t.status === "IN_PROGRESS"
          ? "in_review"
          : "resolved";

    cases.push({
      id: t.id,
      source: "support_ticket",
      targetType: "safety",
      targetLabel: t.reference ? `Ticket ${t.reference}` : `${formatCategory(t.category)} report`,
      targetId: t.userId,
      conversationId: null,
      messageId: null,
      category: t.category,
      reason: `${formatCategory(t.category)} issue`,
      details: t.description,
      reporterId: t.userId,
      reporterName: t.userName,
      contactEmail: t.contactEmail,
      reference: t.reference,
      status,
      rawStatus: t.status,
      moderatorNotes: null,
      createdAt: t.createdAt,
    });
  }

  cases.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  return cases;
}

function formatCategory(raw: string): string {
  const lower = raw.toLowerCase().replace(/_/g, " ");
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}
