"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, Mic, RefreshCw, Video, X } from "lucide-react";

import {
  actionReportAction,
  addReportNoteAction,
  fetchChatConversationAction,
  removeMemberAction,
  setConversationStatusAction,
  transferOwnershipAction,
} from "@/app/(console)/eventis/chat/actions";
import { PAGE_SIZE, Pagination } from "@/components/shared/pagination";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, SearchInput, Select } from "@/components/ui/input";
import { Drawer } from "@/components/ui/overlay";
import { Table, Td, Th } from "@/components/ui/table";
import type { AdminChatExtrasPayload } from "@/lib/eventis/platform-data";
import { fmtDateTime, fmtNumber, fullName } from "@/lib/format";
import { cn } from "@/lib/utils";
import type {
  ChatConversationStatus,
  ChatConversationSummary,
  ChatConversationType,
  ChatOverview,
  ChatParticipant,
  ChatReport,
  ChatReportStatus,
} from "@/types";

type ChatsTab = "conversations" | "calls" | "polls" | "lists" | "reports";

const CONVERSATION_STATUS_TONE: Record<
  ChatConversationStatus,
  "success" | "danger" | "neutral"
> = {
  ACTIVE: "success",
  SUSPENDED: "danger",
  DELETED: "neutral",
};

const REPORT_STATUS_TONE: Record<
  ChatReportStatus,
  "warning" | "success" | "neutral" | "danger"
> = {
  OPEN: "warning",
  UNDER_REVIEW: "warning",
  REVIEWED: "neutral",
  ACTIONED: "success",
  DISMISSED: "neutral",
};

function participantName(participant: ChatParticipant): string {
  if (!participant.profile) return "Member";
  return fullName({ ...participant.profile, phone: "" });
}

function activeMembers(conversation: ChatConversationSummary): ChatParticipant[] {
  return conversation.participants.filter((p) => p.status === "ACTIVE");
}

function conversationDisplayTitle(conversation: ChatConversationSummary): string {
  if (conversation.type === "GROUP") {
    return conversation.title?.trim() || "Untitled group";
  }
  const names = conversation.participants.map(participantName);
  return names.length > 0 ? names.join(" & ") : "Direct conversation";
}

function ownerOrParticipantsLabel(conversation: ChatConversationSummary): string {
  if (conversation.type === "GROUP") {
    const owner =
      conversation.participants.find((p) => p.role === "OWNER") ??
      conversation.participants.find((p) => p.role === "ADMIN");
    return owner ? participantName(owner) : "No owner assigned";
  }
  const active = activeMembers(conversation);
  return `${active.length} ${active.length === 1 ? "participant" : "participants"}`;
}

function callStatusTone(status: string): "success" | "danger" | "warning" | "neutral" {
  switch (status) {
    case "ACCEPTED":
    case "ENDED":
      return "success";
    case "RINGING":
    case "INITIATED":
      return "warning";
    case "MISSED":
    case "REJECTED":
      return "danger";
    default:
      return "neutral";
  }
}

function formatCallDuration(answeredAt: string | null, endedAt: string | null): string {
  if (!answeredAt || !endedAt) return "—";
  const ms = new Date(endedAt).getTime() - new Date(answeredAt).getTime();
  if (!Number.isFinite(ms) || ms <= 0) return "—";
  const totalSec = Math.round(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  if (mins === 0) return `${secs}s`;
  const hrs = Math.floor(mins / 60);
  if (hrs > 0) return `${hrs}h ${mins % 60}m`;
  return `${mins}m ${secs}s`;
}

function formatLabel(raw: string | null | undefined): string {
  if (!raw) return "—";
  const lower = raw.toLowerCase().replace(/_/g, " ");
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

export function ChatsWorkspace({
  overview,
  conversations,
  extras,
  reports,
  permissions,
}: {
  overview: ChatOverview;
  conversations: ChatConversationSummary[];
  extras: AdminChatExtrasPayload;
  reports: ChatReport[];
  permissions: {
    canManage: boolean;
    canSuspend: boolean;
    canDelete: boolean;
    canManageMembers: boolean;
    canManageReports: boolean;
  };
}) {
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();

  const [tab, setTab] = useState<ChatsTab>("conversations");
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | ChatConversationType>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [page, setPage] = useState(1);

  const [inspectConversationId, setInspectConversationId] = useState<string | null>(null);
  const [inspectReportId, setInspectReportId] = useState<string | null>(null);

  const openReportsCount = useMemo(
    () =>
      reports.filter((r) => r.status === "OPEN" || r.status === "UNDER_REVIEW").length,
    [reports],
  );

  const needle = query.trim().toLowerCase();

  const filteredConversations = useMemo(
    () =>
      conversations.filter((c) => {
        if (typeFilter !== "all" && c.type !== typeFilter) return false;
        if (statusFilter !== "all" && c.status !== statusFilter) return false;
        if (!needle) return true;
        return [
          c.title ?? "",
          c.description ?? "",
          c.category ?? "",
          ...c.participants.map(participantName),
        ]
          .join(" ")
          .toLowerCase()
          .includes(needle);
      }),
    [conversations, typeFilter, statusFilter, needle],
  );

  const filteredCalls = useMemo(
    () =>
      extras.calls.filter((call) => {
        if (statusFilter !== "all" && call.status !== statusFilter) return false;
        if (!needle) return true;
        return [call.conversationTitle, call.callerName, call.type, call.status]
          .join(" ")
          .toLowerCase()
          .includes(needle);
      }),
    [extras.calls, statusFilter, needle],
  );

  const filteredPolls = useMemo(
    () =>
      extras.polls.filter((poll) => {
        if (!needle) return true;
        return [
          poll.question,
          poll.conversationTitle,
          poll.creatorName,
          ...poll.options.map((o) => o.text),
        ]
          .join(" ")
          .toLowerCase()
          .includes(needle);
      }),
    [extras.polls, needle],
  );

  const filteredLists = useMemo(
    () =>
      extras.lists.filter((list) => {
        if (!needle) return true;
        return [list.title, list.conversationTitle, list.creatorName, list.currency]
          .join(" ")
          .toLowerCase()
          .includes(needle);
      }),
    [extras.lists, needle],
  );

  const filteredReports = useMemo(
    () =>
      reports.filter((report) => {
        if (statusFilter !== "all" && report.status !== statusFilter) return false;
        if (!needle) return true;
        return [
          report.targetLabel,
          report.reason,
          report.details,
          report.reporterLabel,
          report.category ?? "",
        ]
          .join(" ")
          .toLowerCase()
          .includes(needle);
      }),
    [reports, statusFilter, needle],
  );

  const rawCounts: Record<ChatsTab, number> = {
    conversations: conversations.length,
    calls: extras.calls.length,
    polls: extras.polls.length,
    lists: extras.lists.length,
    reports: reports.length,
  };

  const activeCount =
    tab === "conversations"
      ? filteredConversations.length
      : tab === "calls"
        ? filteredCalls.length
        : tab === "polls"
          ? filteredPolls.length
          : tab === "lists"
            ? filteredLists.length
            : filteredReports.length;

  const totalPages = Math.max(1, Math.ceil(activeCount / PAGE_SIZE));
  const current = Math.min(page, totalPages);
  const startIdx = (current - 1) * PAGE_SIZE;
  const hasFilters = Boolean(query.trim()) || typeFilter !== "all" || statusFilter !== "all";

  function switchTab(next: ChatsTab) {
    setTab(next);
    setQuery("");
    setTypeFilter("all");
    setStatusFilter("all");
    setPage(1);
  }

  function resetFilters() {
    setQuery("");
    setTypeFilter("all");
    setStatusFilter("all");
    setPage(1);
  }

  const preloadedConversation = useMemo(
    () =>
      inspectConversationId
        ? (conversations.find((c) => c.id === inspectConversationId) ?? null)
        : null,
    [conversations, inspectConversationId],
  );

  const activeReport = useMemo(
    () =>
      inspectReportId ? (reports.find((r) => r.id === inspectReportId) ?? null) : null,
    [reports, inspectReportId],
  );

  const tabs: { id: ChatsTab; label: string; count: number; alert?: boolean }[] = [
    { id: "conversations", label: "Conversations", count: overview.totalConversations || conversations.length },
    { id: "calls", label: "Calls", count: extras.calls.length },
    { id: "polls", label: "Polls", count: extras.polls.length },
    { id: "lists", label: "Contribution lists", count: extras.lists.length },
    { id: "reports", label: "Reports", count: reports.length, alert: openReportsCount > 0 },
  ];

  return (
    <div className="space-y-6">
      {/* Clean Header + Quiet Telemetry */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Chats</h1>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-foreground">
            <span className="tabular-nums">
              {fmtNumber(overview.totalConversations)} conversations ({fmtNumber(overview.totalDirect)} direct · {fmtNumber(overview.totalGroup)} groups)
            </span>
            <span aria-hidden>·</span>
            <span className="tabular-nums">
              {fmtNumber(overview.totalMessages)} messages
            </span>
            <span aria-hidden>·</span>
            <span className="tabular-nums">
              {fmtNumber(overview.registeredGroupMembers)} group members
            </span>
            {overview.suspendedGroups > 0 ? (
              <>
                <span aria-hidden>·</span>
                <span className="inline-flex items-center gap-1.5 font-medium text-destructive tabular-nums">
                  <span className="h-1.5 w-1.5 rounded-full bg-destructive" aria-hidden />
                  {fmtNumber(overview.suspendedGroups)} suspended
                </span>
              </>
            ) : null}
            {openReportsCount > 0 ? (
              <>
                <span aria-hidden>·</span>
                <button
                  type="button"
                  onClick={() => switchTab("reports")}
                  className="inline-flex items-center gap-1.5 font-medium text-warning hover:underline tabular-nums"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-warning" aria-hidden />
                  {fmtNumber(openReportsCount)} open {openReportsCount === 1 ? "report" : "reports"}
                </button>
              </>
            ) : null}
          </div>
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={() => startRefresh(() => router.refresh())}
          disabled={refreshing}
        >
          <RefreshCw className={cn("h-3.5 w-3.5", refreshing && "animate-spin")} />
          Refresh
        </Button>
      </div>

      {/* Unified Card with Clean Underline Tabs */}
      <Card>
        <div className="flex items-center justify-between gap-4 border-b border-border px-4 sm:px-5">
          <div
            role="tablist"
            aria-label="Chats sections"
            className="flex items-center gap-5 overflow-x-auto"
          >
            {tabs.map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => switchTab(item.id)}
                  className={cn(
                    "relative inline-flex shrink-0 items-center gap-2 whitespace-nowrap py-3.5 text-sm font-semibold transition-colors",
                    active
                      ? "text-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <span>{item.label}</span>
                  <span
                    className={cn(
                      "rounded-md px-1.5 py-0.5 text-[11px] font-semibold tabular-nums",
                      item.alert
                        ? "bg-warning-soft text-warning"
                        : active
                          ? "bg-surface text-foreground"
                          : "bg-surface/60 text-muted-foreground",
                    )}
                  >
                    {fmtNumber(item.count)}
                  </span>
                  {active ? (
                    <span className="absolute inset-x-0 -bottom-px h-0.5 rounded-full bg-primary" />
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>

        {/* Adaptive Filter Bar */}
        {rawCounts[tab] > 0 || hasFilters ? (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-surface/25 px-4 py-3 sm:px-5">
            <div className="flex flex-1 flex-wrap items-center gap-2.5">
              <div className="min-w-[220px] flex-1 sm:max-w-xs">
                <SearchInput
                  aria-label={`Search ${tab}`}
                  placeholder={
                    tab === "conversations"
                      ? "Search title, description, or participant…"
                      : tab === "calls"
                        ? "Search conversation or caller…"
                        : tab === "polls"
                          ? "Search question, group, or creator…"
                          : tab === "lists"
                            ? "Search list, group, or creator…"
                            : "Search target, reason, or reporter…"
                  }
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setPage(1);
                  }}
                />
              </div>

              {tab === "conversations" ? (
                <>
                  <Select
                    aria-label="Filter by conversation type"
                    value={typeFilter}
                    onChange={(e) => {
                      setTypeFilter(e.target.value as "all" | ChatConversationType);
                      setPage(1);
                    }}
                    className="w-auto min-w-[136px]"
                  >
                    <option value="all">All types</option>
                    <option value="GROUP">Groups</option>
                    <option value="DIRECT">Direct</option>
                  </Select>
                  <Select
                    aria-label="Filter by status"
                    value={statusFilter}
                    onChange={(e) => {
                      setStatusFilter(e.target.value);
                      setPage(1);
                    }}
                    className="w-auto min-w-[140px]"
                  >
                    <option value="all">All statuses</option>
                    <option value="ACTIVE">Active</option>
                    <option value="SUSPENDED">Suspended</option>
                    <option value="DELETED">Deleted</option>
                  </Select>
                </>
              ) : null}

              {tab === "calls" ? (
                <Select
                  aria-label="Filter by call status"
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setPage(1);
                  }}
                  className="w-auto min-w-[140px]"
                >
                  <option value="all">All statuses</option>
                  <option value="ACCEPTED">Accepted</option>
                  <option value="ENDED">Ended</option>
                  <option value="MISSED">Missed</option>
                  <option value="REJECTED">Rejected</option>
                  <option value="RINGING">Ringing</option>
                  <option value="CANCELLED">Cancelled</option>
                </Select>
              ) : null}

              {tab === "reports" ? (
                <Select
                  aria-label="Filter by report status"
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setPage(1);
                  }}
                  className="w-auto min-w-[148px]"
                >
                  <option value="all">All statuses</option>
                  <option value="OPEN">Open</option>
                  <option value="UNDER_REVIEW">Under review</option>
                  <option value="ACTIONED">Actioned</option>
                  <option value="DISMISSED">Dismissed</option>
                </Select>
              ) : null}

              {hasFilters ? (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="text-xs font-medium text-muted-foreground hover:text-foreground"
                >
                  Clear filters
                </button>
              ) : null}
            </div>
          </div>
        ) : null}

        {/* Tab 1: Conversations */}
        {tab === "conversations" ? (
          filteredConversations.length === 0 ? (
            <EmptyTabState
              title={hasFilters ? "No matching conversations" : "No conversations yet"}
              description={
                hasFilters
                  ? "Adjust or clear your filters to see conversations."
                  : "Eventis direct messages and group chats will appear here."
              }
              hasFilters={hasFilters}
              onClear={resetFilters}
            />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Conversation</Th>
                  <Th>Type</Th>
                  <Th>Owner / participants</Th>
                  <Th className="text-right">Members</Th>
                  <Th>Created</Th>
                  <Th>Status</Th>
                  <Th className="text-right">Action</Th>
                </tr>
              </thead>
              <tbody>
                {filteredConversations.slice(startIdx, startIdx + PAGE_SIZE).map((conversation) => {
                  const title = conversationDisplayTitle(conversation);
                  const firstAvatar =
                    conversation.avatarUrl ??
                    conversation.participants.find((p) => p.profile?.avatarUrl)?.profile
                      ?.avatarUrl ??
                    null;

                  return (
                    <tr key={conversation.id}>
                      <Td>
                        <div className="flex items-center gap-3">
                          <Avatar name={title} src={firstAvatar} className="h-8 w-8 text-xs" />
                          <div className="min-w-0">
                            <p className="max-w-[240px] truncate font-semibold text-foreground">
                              {title}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {conversation.type === "GROUP"
                                ? conversation.isPublic
                                  ? "Public group"
                                  : "Private group"
                                : "Direct message"}
                            </p>
                          </div>
                        </div>
                      </Td>
                      <Td className="whitespace-nowrap text-muted-foreground">
                        {conversation.type === "GROUP" ? "Group" : "Direct"}
                      </Td>
                      <Td className="max-w-[190px] truncate text-foreground">
                        {ownerOrParticipantsLabel(conversation)}
                      </Td>
                      <Td className="text-right font-medium tabular-nums">
                        {fmtNumber(activeMembers(conversation).length)}
                      </Td>
                      <Td className="whitespace-nowrap text-xs text-muted-foreground">
                        {fmtDateTime(conversation.createdAt)}
                      </Td>
                      <Td>
                        <Badge tone={CONVERSATION_STATUS_TONE[conversation.status]} dot>
                          {formatLabel(conversation.status)}
                        </Badge>
                      </Td>
                      <Td className="text-right">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => setInspectConversationId(conversation.id)}
                        >
                          View
                        </Button>
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          )
        ) : null}

        {/* Tab 2: Calls */}
        {tab === "calls" ? (
          filteredCalls.length === 0 ? (
            <EmptyTabState
              title={hasFilters ? "No matching calls" : "No call records yet"}
              description={
                hasFilters
                  ? "Adjust or clear your filters to see call records."
                  : "Eventis voice and video calls will appear here."
              }
              hasFilters={hasFilters}
              onClear={resetFilters}
            />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Conversation</Th>
                  <Th>Caller</Th>
                  <Th>Type</Th>
                  <Th>Status</Th>
                  <Th>Started</Th>
                  <Th>Duration</Th>
                  <Th className="text-right">Action</Th>
                </tr>
              </thead>
              <tbody>
                {filteredCalls.slice(startIdx, startIdx + PAGE_SIZE).map((call) => (
                  <tr key={call.id}>
                    <Td>
                      <button
                        type="button"
                        onClick={() => setInspectConversationId(call.conversationId)}
                        className="max-w-[220px] truncate text-left font-semibold text-foreground hover:text-primary hover:underline"
                      >
                        {call.conversationTitle}
                      </button>
                      <span className="block text-xs text-muted-foreground">
                        {call.conversationType === "GROUP" ? "Group" : "Direct"}
                      </span>
                    </Td>
                    <Td>
                      <Link
                        href={`/eventis/users/${call.callerId}`}
                        className="font-medium text-foreground hover:text-primary hover:underline"
                      >
                        {call.callerName}
                      </Link>
                    </Td>
                    <Td className="whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground">
                        {call.type === "VIDEO" ? (
                          <Video className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
                        ) : (
                          <Mic className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
                        )}
                        {call.type === "VIDEO" ? "Video" : "Voice"}
                      </span>
                    </Td>
                    <Td>
                      <Badge tone={callStatusTone(call.status)} dot>
                        {formatLabel(call.status)}
                      </Badge>
                    </Td>
                    <Td className="whitespace-nowrap text-xs text-muted-foreground">
                      {fmtDateTime(call.startedAt)}
                    </Td>
                    <Td className="whitespace-nowrap text-xs text-muted-foreground tabular-nums">
                      {formatCallDuration(call.answeredAt, call.endedAt)}
                    </Td>
                    <Td className="text-right">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setInspectConversationId(call.conversationId)}
                      >
                        View
                      </Button>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )
        ) : null}

        {/* Tab 3: Polls */}
        {tab === "polls" ? (
          filteredPolls.length === 0 ? (
            <EmptyTabState
              title={hasFilters ? "No matching polls" : "No group polls yet"}
              description={
                hasFilters
                  ? "Adjust or clear your search to see polls."
                  : "Polls created inside Eventis groups will appear here."
              }
              hasFilters={hasFilters}
              onClear={resetFilters}
            />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Question</Th>
                  <Th>Group</Th>
                  <Th>Options</Th>
                  <Th className="text-right">Votes</Th>
                  <Th>Created</Th>
                  <Th className="text-right">Action</Th>
                </tr>
              </thead>
              <tbody>
                {filteredPolls.slice(startIdx, startIdx + PAGE_SIZE).map((poll) => (
                  <tr key={poll.id}>
                    <Td className="max-w-[260px]">
                      <p className="truncate font-semibold text-foreground">{poll.question}</p>
                      <p className="text-xs text-muted-foreground">by {poll.creatorName}</p>
                    </Td>
                    <Td>
                      <button
                        type="button"
                        onClick={() => setInspectConversationId(poll.conversationId)}
                        className="max-w-[180px] truncate text-left font-medium text-foreground hover:text-primary hover:underline"
                      >
                        {poll.conversationTitle}
                      </button>
                    </Td>
                    <Td className="max-w-[260px]">
                      <p className="truncate text-xs text-muted-foreground">
                        {poll.options.map((o) => `${o.text} (${o.votes})`).join(" · ") || "—"}
                      </p>
                    </Td>
                    <Td className="text-right font-medium tabular-nums">
                      {fmtNumber(poll.totalVotes)}
                    </Td>
                    <Td className="whitespace-nowrap text-xs text-muted-foreground">
                      {fmtDateTime(poll.createdAt)}
                    </Td>
                    <Td className="text-right">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setInspectConversationId(poll.conversationId)}
                      >
                        View
                      </Button>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )
        ) : null}

        {/* Tab 4: Contribution Lists */}
        {tab === "lists" ? (
          filteredLists.length === 0 ? (
            <EmptyTabState
              title={hasFilters ? "No matching lists" : "No contribution lists yet"}
              description={
                hasFilters
                  ? "Adjust or clear your search to see contribution lists."
                  : "Group contribution and Ikibina lists will appear here."
              }
              hasFilters={hasFilters}
              onClear={resetFilters}
            />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>List</Th>
                  <Th>Group</Th>
                  <Th className="text-right">Paid / entries</Th>
                  <Th className="text-right">Collected</Th>
                  <Th>Created</Th>
                  <Th className="text-right">Action</Th>
                </tr>
              </thead>
              <tbody>
                {filteredLists.slice(startIdx, startIdx + PAGE_SIZE).map((list) => (
                  <tr key={list.id}>
                    <Td className="max-w-[240px]">
                      <p className="truncate font-semibold text-foreground">{list.title}</p>
                      <p className="text-xs text-muted-foreground">by {list.creatorName}</p>
                    </Td>
                    <Td>
                      <button
                        type="button"
                        onClick={() => setInspectConversationId(list.conversationId)}
                        className="max-w-[180px] truncate text-left font-medium text-foreground hover:text-primary hover:underline"
                      >
                        {list.conversationTitle}
                      </button>
                    </Td>
                    <Td className="text-right font-medium tabular-nums">
                      {fmtNumber(list.paidEntries)} / {fmtNumber(list.totalEntries)}
                    </Td>
                    <Td className="whitespace-nowrap text-right tabular-nums">
                      <span className="font-semibold text-foreground">
                        {fmtNumber(list.totalCollected)} {list.currency}
                      </span>
                      {list.targetAmount ? (
                        <span className="block text-xs text-muted-foreground">
                          of {fmtNumber(list.targetAmount)} {list.currency}
                        </span>
                      ) : null}
                    </Td>
                    <Td className="whitespace-nowrap text-xs text-muted-foreground">
                      {fmtDateTime(list.createdAt)}
                    </Td>
                    <Td className="text-right">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setInspectConversationId(list.conversationId)}
                      >
                        View
                      </Button>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )
        ) : null}

        {/* Tab 5: Reports */}
        {tab === "reports" ? (
          filteredReports.length === 0 ? (
            <EmptyTabState
              title={hasFilters ? "No matching reports" : "No chat reports"}
              description={
                hasFilters
                  ? "Adjust or clear your filters to see reports."
                  : "Reports submitted against conversations, groups, or messages will appear here."
              }
              hasFilters={hasFilters}
              onClear={resetFilters}
            />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Target</Th>
                  <Th>Type</Th>
                  <Th>Category</Th>
                  <Th>Reported by</Th>
                  <Th>Date</Th>
                  <Th>Status</Th>
                  <Th className="text-right">Action</Th>
                </tr>
              </thead>
              <tbody>
                {filteredReports.slice(startIdx, startIdx + PAGE_SIZE).map((report) => (
                  <tr key={report.id}>
                    <Td className="max-w-[230px]">
                      <p className="truncate font-semibold text-foreground">{report.targetLabel}</p>
                      <p className="truncate text-xs text-muted-foreground">{report.reason}</p>
                    </Td>
                    <Td className="whitespace-nowrap text-muted-foreground">
                      {formatLabel(report.type)}
                    </Td>
                    <Td className="whitespace-nowrap text-muted-foreground">
                      {formatLabel(report.category)}
                    </Td>
                    <Td className="max-w-[170px] truncate">
                      <Link
                        href={`/eventis/users/${report.reporterId}`}
                        className="font-medium text-foreground hover:text-primary hover:underline"
                      >
                        {report.reporterLabel}
                      </Link>
                    </Td>
                    <Td className="whitespace-nowrap text-xs text-muted-foreground">
                      {fmtDateTime(report.createdAt)}
                    </Td>
                    <Td>
                      <Badge tone={REPORT_STATUS_TONE[report.status]} dot>
                        {formatLabel(report.status)}
                      </Badge>
                    </Td>
                    <Td className="text-right">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setInspectReportId(report.id)}
                      >
                        Review
                      </Button>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )
        ) : null}

        {activeCount > PAGE_SIZE ? (
          <Pagination page={current} total={activeCount} onPage={setPage} />
        ) : null}
      </Card>

      {/* Conversation Inspector Drawer */}
      <ConversationInspectorDrawer
        key={inspectConversationId ?? "closed"}
        conversationId={inspectConversationId}
        initialConversation={preloadedConversation}
        permissions={permissions}
        onClose={() => setInspectConversationId(null)}
        onMutated={() => router.refresh()}
      />

      {/* Report Review Drawer */}
      <ReportReviewDrawer
        key={inspectReportId ?? "closed"}
        report={activeReport}
        canManage={permissions.canManageReports}
        onClose={() => setInspectReportId(null)}
        onInspectConversation={(conversationId) => {
          setInspectReportId(null);
          setInspectConversationId(conversationId);
        }}
        onMutated={() => router.refresh()}
      />
    </div>
  );
}

function EmptyTabState({
  title,
  description,
  hasFilters,
  onClear,
}: {
  title: string;
  description: string;
  hasFilters: boolean;
  onClear: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-14 text-center">
      <p className="text-sm font-semibold text-foreground">{title}</p>
      <p className="max-w-sm text-xs leading-relaxed text-muted-foreground">{description}</p>
      {hasFilters ? (
        <Button size="sm" variant="secondary" className="mt-2" onClick={onClear}>
          Clear filters
        </Button>
      ) : null}
    </div>
  );
}

function ConversationInspectorDrawer({
  conversationId,
  initialConversation,
  permissions,
  onClose,
  onMutated,
}: {
  conversationId: string | null;
  initialConversation: ChatConversationSummary | null;
  permissions: {
    canManage: boolean;
    canSuspend: boolean;
    canDelete: boolean;
    canManageMembers: boolean;
    canManageReports: boolean;
  };
  onClose: () => void;
  onMutated: () => void;
}) {
  const [fetched, setFetched] = useState<ChatConversationSummary | null>(null);
  const [loading, setLoading] = useState(
    Boolean(conversationId) && initialConversation === null,
  );
  const [loadError, setLoadError] = useState("");
  const [pending, startTransition] = useTransition();
  const [notice, setNotice] = useState<{ ok: boolean; message: string } | null>(null);

  // Inline member action prompt (prevents silent "A reason is required" errors)
  const [memberAction, setMemberAction] = useState<{
    userId: string;
    name: string;
    kind: "transfer" | "remove";
  } | null>(null);
  const [memberReason, setMemberReason] = useState("");

  // Conversation status moderation reason
  const [statusReason, setStatusReason] = useState("");

  useEffect(() => {
    if (!conversationId || initialConversation !== null) return;
    let cancelled = false;
    void fetchChatConversationAction(conversationId).then((res) => {
      if (cancelled) return;
      setLoading(false);
      if (!res.ok) {
        setLoadError(res.message);
        return;
      }
      setFetched(res.data);
    });
    return () => {
      cancelled = true;
    };
  }, [conversationId, initialConversation]);

  const conversation = fetched ?? initialConversation;

  async function refreshConversation(id: string) {
    const res = await fetchChatConversationAction(id);
    if (res.ok) setFetched(res.data);
  }

  function submitMemberAction() {
    if (!conversation || !memberAction || !memberReason.trim()) return;
    const { userId, kind } = memberAction;
    const reason = memberReason.trim();
    setNotice(null);
    startTransition(async () => {
      const res =
        kind === "transfer"
          ? await transferOwnershipAction(conversation.id, userId, reason)
          : await removeMemberAction(conversation.id, userId, reason);
      setNotice(res);
      if (res.ok) {
        setMemberAction(null);
        setMemberReason("");
        await refreshConversation(conversation.id);
        onMutated();
      }
    });
  }

  function submitStatusChange(nextStatus: ChatConversationStatus) {
    if (!conversation || !statusReason.trim()) return;
    const reason = statusReason.trim();
    setNotice(null);
    startTransition(async () => {
      const res = await setConversationStatusAction(conversation.id, nextStatus, reason);
      setNotice(res);
      if (res.ok) {
        setStatusReason("");
        await refreshConversation(conversation.id);
        onMutated();
      }
    });
  }

  const title = conversation
    ? conversationDisplayTitle(conversation)
    : "Conversation details";

  const activeList = conversation ? activeMembers(conversation) : [];

  return (
    <Drawer
      open={conversationId !== null}
      onClose={onClose}
      title={title}
      description={
        conversation
          ? `${conversation.type === "GROUP" ? "Group" : "Direct"} · created ${fmtDateTime(conversation.createdAt)}`
          : undefined
      }
    >
      {loading ? (
        <div className="flex items-center justify-center gap-2 py-12 text-xs text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          Loading conversation…
        </div>
      ) : loadError ? (
        <div className="rounded-lg border border-destructive/30 bg-destructive-soft px-3.5 py-3 text-xs text-destructive">
          {loadError}
        </div>
      ) : conversation ? (
        <div className="space-y-6">
          {notice ? (
            <div
              role="status"
              className={cn(
                "flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs font-medium",
                notice.ok
                  ? "border-success/25 bg-success-soft text-success"
                  : "border-destructive/25 bg-destructive-soft text-destructive",
              )}
            >
              <span>{notice.message}</span>
              <button
                type="button"
                onClick={() => setNotice(null)}
                aria-label="Dismiss"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : null}

          {/* Audited Evidence Access */}
          {permissions.canManageReports ? (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface/40 px-4 py-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-foreground">
                  Transcript &amp; legal evidence
                </p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  Inspect messages, voice notes, call logs, and export signed proof.
                </p>
              </div>
              <Link
                href={`/eventis/chat/${conversation.id}/evidence`}
                className="inline-flex h-8 shrink-0 items-center justify-center rounded-lg border border-border bg-card px-3 text-xs font-semibold text-foreground transition-colors hover:bg-surface"
              >
                Open evidence
              </Link>
            </div>
          ) : null}

          {/* Summary Metadata */}
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-xl border border-border bg-surface/40 p-4 text-xs">
            <div>
              <dt className="text-muted-foreground">Status</dt>
              <dd className="mt-1">
                <Badge tone={CONVERSATION_STATUS_TONE[conversation.status]} dot>
                  {formatLabel(conversation.status)}
                </Badge>
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Type</dt>
              <dd className="mt-1 font-semibold text-foreground">
                {conversation.type === "GROUP"
                  ? conversation.isPublic
                    ? "Public group"
                    : "Private group"
                  : "Direct message"}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Created</dt>
              <dd className="mt-1 font-medium text-foreground">
                {fmtDateTime(conversation.createdAt)}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Last activity</dt>
              <dd className="mt-1 font-medium text-foreground">
                {fmtDateTime(conversation.updatedAt)}
              </dd>
            </div>
            {conversation.type === "GROUP" ? (
              <>
                <div>
                  <dt className="text-muted-foreground">Join approval</dt>
                  <dd className="mt-1 font-medium text-foreground">
                    {conversation.requiresApproval ? "Required" : "Open"}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Category</dt>
                  <dd className="mt-1 font-medium text-foreground">
                    {conversation.category || "—"}
                  </dd>
                </div>
              </>
            ) : null}
          </dl>

          {conversation.description ? (
            <div className="space-y-1">
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                Description
              </p>
              <p className="text-sm leading-relaxed text-foreground/90">
                {conversation.description}
              </p>
            </div>
          ) : null}

          {/* Participants */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                Participants ({activeList.length} active)
              </p>
              <span className="text-xs text-muted-foreground tabular-nums">
                {conversation.participants.length} total
              </span>
            </div>

            <div className="divide-y divide-border rounded-xl border border-border">
              {conversation.participants.map((participant) => {
                const name = participantName(participant);
                const isPromptingThis = memberAction?.userId === participant.userId;
                const canActOnMember =
                  permissions.canManageMembers &&
                  conversation.type === "GROUP" &&
                  participant.status === "ACTIVE" &&
                  participant.role !== "OWNER";

                return (
                  <div key={participant.userId} className="space-y-2.5 px-3.5 py-3">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <Avatar
                          name={name}
                          src={participant.profile?.avatarUrl ?? null}
                          className="h-8 w-8 text-xs"
                        />
                        <div className="min-w-0">
                          <Link
                            href={`/eventis/users/${participant.userId}`}
                            className="block truncate text-sm font-semibold text-foreground hover:text-primary hover:underline"
                          >
                            {name}
                          </Link>
                          <p className="text-xs text-muted-foreground">
                            {formatLabel(participant.role)} · {formatLabel(participant.status)}
                          </p>
                        </div>
                      </div>

                      {canActOnMember ? (
                        <div className="flex shrink-0 items-center gap-1.5">
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={pending}
                            onClick={() => {
                              setMemberAction({
                                userId: participant.userId,
                                name,
                                kind: "transfer",
                              });
                              setMemberReason("");
                            }}
                          >
                            Make owner
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={pending}
                            className="text-destructive hover:bg-destructive-soft hover:text-destructive"
                            onClick={() => {
                              setMemberAction({
                                userId: participant.userId,
                                name,
                                kind: "remove",
                              });
                              setMemberReason("");
                            }}
                          >
                            Remove
                          </Button>
                        </div>
                      ) : null}
                    </div>

                    {isPromptingThis ? (
                      <div className="space-y-2 rounded-lg border border-border bg-surface/60 p-3">
                        <p className="text-xs font-medium text-foreground">
                          {memberAction.kind === "transfer"
                            ? `Transfer group ownership to ${memberAction.name}`
                            : `Remove ${memberAction.name} from this group`}
                        </p>
                        <Input
                          value={memberReason}
                          onChange={(e) => setMemberReason(e.target.value)}
                          placeholder="Audit reason (required)…"
                          maxLength={500}
                        />
                        <div className="flex items-center justify-end gap-2">
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={pending}
                            onClick={() => {
                              setMemberAction(null);
                              setMemberReason("");
                            }}
                          >
                            Cancel
                          </Button>
                          <Button
                            size="sm"
                            variant={
                              memberAction.kind === "remove" ? "destructive" : "primary"
                            }
                            loading={pending}
                            disabled={!memberReason.trim()}
                            onClick={submitMemberAction}
                          >
                            Confirm
                          </Button>
                        </div>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Conversation Status Moderation */}
          {permissions.canSuspend || permissions.canDelete ? (
            <div className="space-y-3 rounded-xl border border-border bg-surface/40 p-4">
              <div>
                <p className="text-xs font-semibold text-foreground">
                  Conversation status
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Status changes are recorded in the admin audit log.
                </p>
              </div>
              <label className="block space-y-1.5 text-xs font-medium text-muted-foreground">
                <span>Reason (required)</span>
                <textarea
                  value={statusReason}
                  onChange={(e) => setStatusReason(e.target.value)}
                  rows={2}
                  placeholder="Policy violation, spam group, user request…"
                  className="w-full rounded-lg border border-border bg-input px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-primary focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring"
                />
              </label>
              <div className="flex flex-wrap items-center gap-2">
                {permissions.canSuspend && conversation.status !== "SUSPENDED" ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={pending}
                    disabled={!statusReason.trim()}
                    onClick={() => submitStatusChange("SUSPENDED")}
                  >
                    Suspend
                  </Button>
                ) : null}
                {permissions.canSuspend && conversation.status === "SUSPENDED" ? (
                  <Button
                    size="sm"
                    variant="success"
                    loading={pending}
                    disabled={!statusReason.trim()}
                    onClick={() => submitStatusChange("ACTIVE")}
                  >
                    Restore
                  </Button>
                ) : null}
                {permissions.canDelete && conversation.status !== "DELETED" ? (
                  <Button
                    size="sm"
                    variant="destructive"
                    loading={pending}
                    disabled={!statusReason.trim()}
                    onClick={() => submitStatusChange("DELETED")}
                  >
                    Delete
                  </Button>
                ) : null}
              </div>
            </div>
          ) : !permissions.canManage ? (
            <p className="text-xs text-muted-foreground">
              Your role has read-only access to Chats.
            </p>
          ) : null}
        </div>
      ) : null}
    </Drawer>
  );
}

function ReportReviewDrawer({
  report,
  canManage,
  onClose,
  onInspectConversation,
  onMutated,
}: {
  report: ChatReport | null;
  canManage: boolean;
  onClose: () => void;
  onInspectConversation: (conversationId: string) => void;
  onMutated: () => void;
}) {
  const [note, setNote] = useState("");
  const [reason, setReason] = useState("");
  const [notice, setNotice] = useState<{ ok: boolean; message: string } | null>(null);
  const [pending, startTransition] = useTransition();

  function submitNote() {
    if (!report || !note.trim()) return;
    setNotice(null);
    startTransition(async () => {
      const res = await addReportNoteAction(report.id, note.trim());
      setNotice(res);
      if (res.ok) {
        setNote("");
        onMutated();
      }
    });
  }

  function submitDecision(outcome: "ACTIONED" | "DISMISSED") {
    if (!report || !reason.trim()) return;
    setNotice(null);
    startTransition(async () => {
      const res = await actionReportAction(report.id, outcome, reason.trim());
      setNotice(res);
      if (res.ok) {
        setReason("");
        onMutated();
      }
    });
  }

  const linkedConversationId =
    report?.conversationId ??
    (report?.targetId &&
    (report.type === "group" || report.type === "conversation" || report.type === "message")
      ? report.targetId
      : null);

  const evidenceHref =
    report && linkedConversationId
      ? `/eventis/chat/${linkedConversationId}/evidence?${new URLSearchParams({
          caseRef: `REPORT-${report.id.slice(0, 8).toUpperCase()}`,
          reason: `Reviewing chat report: ${report.reason}`,
          ...(report.messageId ? { messageId: report.messageId } : {}),
        }).toString()}`
      : null;

  return (
    <Drawer
      open={report !== null}
      onClose={onClose}
      title={report?.targetLabel ?? "Chat report"}
      description={report ? `Submitted ${fmtDateTime(report.createdAt)}` : undefined}
    >
      {report ? (
        <div className="space-y-6">
          {notice ? (
            <div
              role="status"
              className={cn(
                "flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs font-medium",
                notice.ok
                  ? "border-success/25 bg-success-soft text-success"
                  : "border-destructive/25 bg-destructive-soft text-destructive",
              )}
            >
              <span>{notice.message}</span>
              <button
                type="button"
                onClick={() => setNotice(null)}
                aria-label="Dismiss"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge tone={REPORT_STATUS_TONE[report.status]} dot>
              {formatLabel(report.status)}
            </Badge>
            <div className="flex flex-wrap items-center gap-2">
              {linkedConversationId ? (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => onInspectConversation(linkedConversationId)}
                >
                  Inspect chat
                </Button>
              ) : null}
              {canManage && evidenceHref ? (
                <Link
                  href={evidenceHref}
                  className="inline-flex h-8 items-center justify-center rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
                >
                  Open audited evidence
                </Link>
              ) : null}
            </div>
          </div>

          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-xl border border-border bg-surface/40 p-4 text-xs">
            <div>
              <dt className="text-muted-foreground">Type</dt>
              <dd className="mt-1 font-semibold text-foreground">
                {formatLabel(report.type)}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Category</dt>
              <dd className="mt-1 font-medium text-foreground">
                {formatLabel(report.category)}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Reported by</dt>
              <dd className="mt-1">
                <Link
                  href={`/eventis/users/${report.reporterId}`}
                  className="font-semibold text-foreground hover:text-primary hover:underline"
                >
                  {report.reporterLabel}
                </Link>
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Submitted</dt>
              <dd className="mt-1 font-medium text-foreground">
                {fmtDateTime(report.createdAt)}
              </dd>
            </div>
            <div className="col-span-2">
              <dt className="text-muted-foreground">Reason</dt>
              <dd className="mt-1 text-sm font-medium text-foreground">{report.reason}</dd>
            </div>
            {report.details ? (
              <div className="col-span-2">
                <dt className="text-muted-foreground">Details</dt>
                <dd className="mt-1 whitespace-pre-wrap text-sm text-foreground/90">
                  {report.details}
                </dd>
              </div>
            ) : null}
          </dl>

          {report.type === "message" ? (
            <p className="rounded-lg border border-border bg-surface/50 px-3.5 py-2.5 text-xs text-muted-foreground">
              Message content is gated behind audited legal inspection. Use{" "}
              <span className="font-semibold text-foreground">Open audited evidence</span>{" "}
              above to review messages and voice notes under a logged case reference.
            </p>
          ) : null}

          {report.moderatorNotes ? (
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                Moderator notes
              </p>
              <div className="space-y-2">
                {report.moderatorNotes.split("\n---\n").map((entry, idx) => (
                  <p
                    key={idx}
                    className="whitespace-pre-wrap rounded-lg border border-border bg-surface/40 px-3 py-2.5 text-xs text-foreground"
                  >
                    {entry}
                  </p>
                ))}
              </div>
            </div>
          ) : null}

          {canManage && report.status !== "ACTIONED" && report.status !== "DISMISSED" ? (
            <div className="space-y-4 rounded-xl border border-border bg-surface/40 p-4">
              <div className="space-y-2">
                <label
                  htmlFor="chat-report-note-input"
                  className="block text-xs font-semibold text-foreground"
                >
                  Internal note
                </label>
                <textarea
                  id="chat-report-note-input"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  rows={2}
                  placeholder="Add context for other moderators…"
                  className="w-full rounded-lg border border-border bg-input px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-primary focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring"
                />
                <Button
                  size="sm"
                  variant="secondary"
                  loading={pending}
                  disabled={!note.trim()}
                  onClick={submitNote}
                >
                  Save note
                </Button>
              </div>

              <div className="space-y-2 border-t border-border pt-4">
                <label
                  htmlFor="chat-report-decision-input"
                  className="block text-xs font-semibold text-foreground"
                >
                  Resolution reason (required)
                </label>
                <textarea
                  id="chat-report-decision-input"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  rows={2}
                  placeholder="Explain the moderation outcome…"
                  className="w-full rounded-lg border border-border bg-input px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-primary focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring"
                />
                <div className="flex flex-wrap gap-2 pt-0.5">
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={pending}
                    disabled={!reason.trim()}
                    onClick={() => submitDecision("DISMISSED")}
                  >
                    Dismiss
                  </Button>
                  <Button
                    size="sm"
                    variant="success"
                    loading={pending}
                    disabled={!reason.trim()}
                    onClick={() => submitDecision("ACTIONED")}
                  >
                    Mark actioned
                  </Button>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </Drawer>
  );
}
