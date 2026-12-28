"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { RefreshCw, X } from "lucide-react";

import {
  actionReportAction,
  addReportNoteAction,
} from "@/app/(console)/eventis/chat/actions";
import {
  resolveReportAction,
  updateSupportTicketStatusAction,
} from "@/app/(console)/eventis/moderation/actions";
import { PAGE_SIZE, Pagination } from "@/components/shared/pagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SearchInput, Select } from "@/components/ui/input";
import { Dialog } from "@/components/ui/overlay";
import { Table, Td, Th } from "@/components/ui/table";
import type {
  AdminUserBlock,
  ModerationCaseStatus,
  UnifiedModerationCase,
} from "@/lib/eventis/moderation-data";
import { fmtDateTime, fmtNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AuditEntry } from "@/types";

type ModerationTab = "all" | "events" | "chats" | "blocks" | "enforcement";

const CASE_STATUS_TONE: Record<
  ModerationCaseStatus,
  "warning" | "info" | "success" | "neutral"
> = {
  open: "warning",
  in_review: "info",
  resolved: "success",
  dismissed: "neutral",
};

const CASE_STATUS_LABEL: Record<ModerationCaseStatus, string> = {
  open: "Open",
  in_review: "In review",
  resolved: "Resolved",
  dismissed: "Dismissed",
};

const TARGET_TYPE_LABEL: Record<UnifiedModerationCase["targetType"], string> = {
  event: "Event",
  user: "User",
  group: "Group",
  conversation: "Conversation",
  message: "Message",
  safety: "Safety ticket",
};

function formatLabel(raw: string | null | undefined): string {
  if (!raw) return "—";
  const lower = raw.toLowerCase().replace(/[._]/g, " ");
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

function filterModerationCases(
  sourceList: UnifiedModerationCase[],
  typeFilter: string,
  statusFilter: string,
  needle: string,
): UnifiedModerationCase[] {
  return sourceList.filter((item) => {
    if (typeFilter !== "all" && item.targetType !== typeFilter) return false;
    if (statusFilter !== "all" && item.status !== statusFilter) return false;
    if (!needle) return true;
    return [
      item.targetLabel,
      item.reason,
      item.details,
      item.reporterName,
      item.category ?? "",
      item.reference ?? "",
    ]
      .join(" ")
      .toLowerCase()
      .includes(needle);
  });
}

export function ModerationWorkspace({
  cases,
  blocks,
  enforcementLog,
  permissions,
}: {
  cases: UnifiedModerationCase[];
  blocks: AdminUserBlock[];
  enforcementLog: AuditEntry[];
  permissions: {
    canManageReports: boolean;
    canManageChatReports: boolean;
  };
}) {
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();

  const [tab, setTab] = useState<ModerationTab>("all");
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [page, setPage] = useState(1);

  const [selectedCaseKey, setSelectedCaseKey] = useState<string | null>(null);

  const eventCases = useMemo(
    () => cases.filter((c) => c.source === "event_report"),
    [cases],
  );
  const chatUserCases = useMemo(
    () => cases.filter((c) => c.source === "chat_report"),
    [cases],
  );
  const openCasesCount = useMemo(
    () => cases.filter((c) => c.status === "open" || c.status === "in_review").length,
    [cases],
  );
  const resolvedCasesCount = useMemo(
    () => cases.filter((c) => c.status === "resolved").length,
    [cases],
  );

  const needle = query.trim().toLowerCase();

  const filteredAll = useMemo(
    () => filterModerationCases(cases, typeFilter, statusFilter, needle),
    [cases, typeFilter, statusFilter, needle],
  );
  const filteredEvents = useMemo(
    () => filterModerationCases(eventCases, "all", statusFilter, needle),
    [eventCases, statusFilter, needle],
  );
  const filteredChats = useMemo(
    () => filterModerationCases(chatUserCases, "all", statusFilter, needle),
    [chatUserCases, statusFilter, needle],
  );

  const filteredBlocks = useMemo(
    () =>
      blocks.filter((b) => {
        if (!needle) return true;
        return [
          b.blockerName,
          b.blockedName,
          b.blockedEmail ?? "",
          b.blockedPhone ?? "",
        ]
          .join(" ")
          .toLowerCase()
          .includes(needle);
      }),
    [blocks, needle],
  );

  const filteredLog = useMemo(
    () =>
      enforcementLog.filter((entry) => {
        if (!needle) return true;
        return [entry.actorName, entry.action, entry.target]
          .join(" ")
          .toLowerCase()
          .includes(needle);
      }),
    [enforcementLog, needle],
  );

  const rawCounts: Record<ModerationTab, number> = {
    all: cases.length,
    events: eventCases.length,
    chats: chatUserCases.length,
    blocks: blocks.length,
    enforcement: enforcementLog.length,
  };

  const activeListLength =
    tab === "all"
      ? filteredAll.length
      : tab === "events"
        ? filteredEvents.length
        : tab === "chats"
          ? filteredChats.length
          : tab === "blocks"
            ? filteredBlocks.length
            : filteredLog.length;

  const totalPages = Math.max(1, Math.ceil(activeListLength / PAGE_SIZE));
  const current = Math.min(page, totalPages);
  const startIdx = (current - 1) * PAGE_SIZE;
  const hasFilters = Boolean(query.trim()) || typeFilter !== "all" || statusFilter !== "all";

  function switchTab(next: ModerationTab) {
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

  const selectedCase = useMemo(
    () =>
      selectedCaseKey
        ? (cases.find((c) => `${c.source}:${c.id}` === selectedCaseKey) ?? null)
        : null,
    [cases, selectedCaseKey],
  );

  const tabs: { id: ModerationTab; label: string; count: number; alert?: boolean }[] = [
    { id: "all", label: "All cases", count: cases.length, alert: openCasesCount > 0 },
    { id: "events", label: "Events", count: eventCases.length },
    { id: "chats", label: "Chats & users", count: chatUserCases.length },
    { id: "blocks", label: "User blocks", count: blocks.length },
    { id: "enforcement", label: "Enforcement log", count: enforcementLog.length },
  ];

  const activeCasesForTab =
    tab === "all" ? filteredAll : tab === "events" ? filteredEvents : filteredChats;

  return (
    <div className="space-y-6">
      {/* Clean Header + Single-Line Telemetry */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Complaints
          </h1>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-foreground">
            <span
              className={cn(
                "inline-flex items-center gap-1.5 tabular-nums",
                openCasesCount > 0 ? "font-medium text-warning" : "text-foreground",
              )}
            >
              <span
                className={cn(
                  "h-1.5 w-1.5 rounded-full",
                  openCasesCount > 0 ? "bg-warning" : "bg-success",
                )}
                aria-hidden
              />
              {fmtNumber(openCasesCount)} open {openCasesCount === 1 ? "case" : "cases"}
            </span>
            <span aria-hidden>·</span>
            <span className="tabular-nums">{fmtNumber(resolvedCasesCount)} resolved</span>
            <span aria-hidden>·</span>
            <span className="tabular-nums">{fmtNumber(blocks.length)} user blocks</span>
            <span aria-hidden>·</span>
            <span className="tabular-nums">
              {fmtNumber(enforcementLog.length)} enforcement actions
            </span>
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
            aria-label="Complaint queues"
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
          <div className="flex flex-wrap items-center gap-2.5 border-b border-border bg-surface/25 px-4 py-3 sm:px-5">
            <div className="min-w-[220px] flex-1 sm:max-w-xs">
              <SearchInput
                aria-label={`Search ${tab}`}
                placeholder={
                  tab === "blocks"
                    ? "Search blocker, blocked user, phone, or email…"
                    : tab === "enforcement"
                      ? "Search actor, action, or target…"
                      : "Search target, reason, or reporter…"
                }
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
              />
            </div>

            {tab === "all" ? (
              <Select
                aria-label="Filter by target type"
                value={typeFilter}
                onChange={(e) => {
                  setTypeFilter(e.target.value);
                  setPage(1);
                }}
                className="w-auto min-w-[144px]"
              >
                <option value="all">All types</option>
                <option value="event">Events</option>
                <option value="user">Users</option>
                <option value="group">Groups</option>
                <option value="conversation">Conversations</option>
                <option value="message">Messages</option>
                <option value="safety">Safety tickets</option>
              </Select>
            ) : null}

            {tab === "all" || tab === "events" || tab === "chats" ? (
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
                <option value="open">Open</option>
                <option value="in_review">In review</option>
                <option value="resolved">Resolved</option>
                <option value="dismissed">Dismissed</option>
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
        ) : null}

        {/* Cases Tables (All / Events / Chats & Users) */}
        {tab === "all" || tab === "events" || tab === "chats" ? (
          activeCasesForTab.length === 0 ? (
            <EmptyQueueState
              title={hasFilters ? "No matching complaints" : "No open complaints"}
              description={
                hasFilters
                  ? "Adjust or clear your filters to see other complaints."
                  : tab === "events"
                    ? "Event complaints submitted from the mobile app will appear here."
                    : tab === "chats"
                      ? "User, group, conversation, and message complaints will appear here."
                      : "Complaints across events, users, chats, and safety tickets will appear here."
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
                  <Th>Reason</Th>
                  <Th>Reported by</Th>
                  <Th>Submitted</Th>
                  <Th>Status</Th>
                  <Th className="text-right">Action</Th>
                </tr>
              </thead>
              <tbody>
                {activeCasesForTab
                  .slice(startIdx, startIdx + PAGE_SIZE)
                  .map((item) => (
                    <tr key={`${item.source}:${item.id}`}>
                      <Td className="max-w-[230px]">
                        <p className="truncate font-semibold text-foreground">
                          {item.targetLabel}
                        </p>
                        {item.category ? (
                          <p className="text-xs text-muted-foreground">
                            {formatLabel(item.category)}
                          </p>
                        ) : null}
                      </Td>
                      <Td className="whitespace-nowrap text-muted-foreground">
                        {TARGET_TYPE_LABEL[item.targetType]}
                      </Td>
                      <Td className="max-w-[240px]">
                        <p className="truncate text-foreground">{item.reason}</p>
                        {item.details ? (
                          <p className="truncate text-xs text-muted-foreground">
                            {item.details}
                          </p>
                        ) : null}
                      </Td>
                      <Td className="max-w-[170px] truncate">
                        <Link
                          href={`/eventis/users/${item.reporterId}`}
                          className="font-medium text-foreground hover:text-primary hover:underline"
                        >
                          {item.reporterName}
                        </Link>
                      </Td>
                      <Td className="whitespace-nowrap text-xs text-muted-foreground">
                        {fmtDateTime(item.createdAt)}
                      </Td>
                      <Td>
                        <Badge tone={CASE_STATUS_TONE[item.status]} dot>
                          {CASE_STATUS_LABEL[item.status]}
                        </Badge>
                      </Td>
                      <Td className="text-right">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => setSelectedCaseKey(`${item.source}:${item.id}`)}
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

        {/* User Blocks Tab */}
        {tab === "blocks" ? (
          filteredBlocks.length === 0 ? (
            <EmptyQueueState
              title={hasFilters ? "No matching block records" : "No user blocks recorded"}
              description={
                hasFilters
                  ? "Adjust or clear your search to see user blocks."
                  : "When members block another account on mobile, it is tracked here to flag repeat offenders."
              }
              hasFilters={hasFilters}
              onClear={resetFilters}
            />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Blocked user</Th>
                  <Th>Contact</Th>
                  <Th>Blocked by</Th>
                  <Th className="text-right">Total blocks</Th>
                  <Th>Account status</Th>
                  <Th>Date</Th>
                  <Th className="text-right">Action</Th>
                </tr>
              </thead>
              <tbody>
                {filteredBlocks.slice(startIdx, startIdx + PAGE_SIZE).map((block) => (
                  <tr key={block.id}>
                    <Td className="max-w-[200px] truncate font-semibold text-foreground">
                      <Link
                        href={`/eventis/users/${block.blockedId}`}
                        className="hover:text-primary hover:underline"
                      >
                        {block.blockedName}
                      </Link>
                    </Td>
                    <Td className="max-w-[190px] truncate text-xs text-muted-foreground">
                      {block.blockedPhone || block.blockedEmail || "—"}
                    </Td>
                    <Td className="max-w-[180px] truncate">
                      <Link
                        href={`/eventis/users/${block.blockerId}`}
                        className="text-foreground hover:text-primary hover:underline"
                      >
                        {block.blockerName}
                      </Link>
                    </Td>
                    <Td className="text-right">
                      <Badge
                        tone={block.blockedByCount >= 3 ? "danger" : "neutral"}
                        className="tabular-nums"
                      >
                        {fmtNumber(block.blockedByCount)}
                      </Badge>
                    </Td>
                    <Td>
                      <Badge
                        tone={block.blockedUserStatus === "ACTIVE" ? "success" : "danger"}
                        dot
                      >
                        {formatLabel(block.blockedUserStatus)}
                      </Badge>
                    </Td>
                    <Td className="whitespace-nowrap text-xs text-muted-foreground">
                      {fmtDateTime(block.createdAt)}
                    </Td>
                    <Td className="text-right">
                      <Link
                        href={`/eventis/users/${block.blockedId}`}
                        className="inline-flex h-8 items-center justify-center rounded-lg border border-border bg-surface/60 px-3 text-xs font-semibold text-foreground transition-colors hover:bg-surface"
                      >
                        View
                      </Link>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )
        ) : null}

        {/* Enforcement Log Tab */}
        {tab === "enforcement" ? (
          filteredLog.length === 0 ? (
            <EmptyQueueState
              title={hasFilters ? "No matching enforcement actions" : "No enforcement actions yet"}
              description={
                hasFilters
                  ? "Adjust or clear your search to see enforcement history."
                  : "Resolved reports, removed comments, deleted stories, suspended chats, and evidence inspections appear here."
              }
              hasFilters={hasFilters}
              onClear={resetFilters}
            />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Action</Th>
                  <Th>Target</Th>
                  <Th>Moderator</Th>
                  <Th>Date</Th>
                </tr>
              </thead>
              <tbody>
                {filteredLog.slice(startIdx, startIdx + PAGE_SIZE).map((entry) => (
                  <tr key={entry.id}>
                    <Td className="font-semibold text-foreground">
                      {formatLabel(entry.action)}
                    </Td>
                    <Td className="max-w-[260px] truncate font-mono text-xs text-muted-foreground">
                      {entry.target}
                    </Td>
                    <Td className="max-w-[180px] truncate text-foreground">
                      {entry.actorName}
                    </Td>
                    <Td className="whitespace-nowrap text-xs text-muted-foreground">
                      {fmtDateTime(entry.createdAt)}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )
        ) : null}

        {activeListLength > PAGE_SIZE ? (
          <Pagination page={current} total={activeListLength} onPage={setPage} />
        ) : null}
      </Card>

      {/* Senior-Grade Case Review Modal */}
      <ModerationCaseModal
        key={selectedCaseKey ?? "closed"}
        item={selectedCase}
        permissions={permissions}
        onClose={() => setSelectedCaseKey(null)}
        onMutated={() => router.refresh()}
      />
    </div>
  );
}

function EmptyQueueState({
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
      <p className="max-w-sm text-xs leading-relaxed text-muted-foreground">
        {description}
      </p>
      {hasFilters ? (
        <Button size="sm" variant="secondary" className="mt-2" onClick={onClear}>
          Clear filters
        </Button>
      ) : null}
    </div>
  );
}

function ModerationCaseModal({
  item,
  permissions,
  onClose,
  onMutated,
}: {
  item: UnifiedModerationCase | null;
  permissions: {
    canManageReports: boolean;
    canManageChatReports: boolean;
  };
  onClose: () => void;
  onMutated: () => void;
}) {
  const [note, setNote] = useState("");
  const [decisionReason, setDecisionReason] = useState("");
  const [notice, setNotice] = useState<{ ok: boolean; message: string } | null>(null);
  const [pending, startTransition] = useTransition();

  if (!item) return null;

  const isActionable = item.status === "open" || item.status === "in_review";
  const canActOnThis =
    item.source === "chat_report"
      ? permissions.canManageChatReports
      : permissions.canManageReports;

  const evidenceHref =
    item.conversationId
      ? `/eventis/chat/${item.conversationId}/evidence?${new URLSearchParams({
          caseRef: `REPORT-${item.id.slice(0, 8).toUpperCase()}`,
          reason: `Moderation review: ${item.reason}`,
          ...(item.messageId ? { messageId: item.messageId } : {}),
        }).toString()}`
      : null;

  const targetHref =
    item.source === "event_report" && item.targetId
      ? `/eventis/events/${item.targetId}`
      : item.targetType === "user" && item.targetId
        ? `/eventis/users/${item.targetId}`
        : null;

  function handleResolveEvent(outcome: "resolved" | "dismissed") {
    if (!item) return;
    setNotice(null);
    startTransition(async () => {
      const res = await resolveReportAction(item.id, outcome);
      setNotice(res);
      if (res.ok) onMutated();
    });
  }

  function handleAddNote() {
    if (!item || !note.trim()) return;
    setNotice(null);
    startTransition(async () => {
      const res = await addReportNoteAction(item.id, note.trim());
      setNotice(res);
      if (res.ok) {
        setNote("");
        onMutated();
      }
    });
  }

  function handleChatDecision(outcome: "ACTIONED" | "DISMISSED") {
    if (!item || !decisionReason.trim()) return;
    setNotice(null);
    startTransition(async () => {
      const res = await actionReportAction(item.id, outcome, decisionReason.trim());
      setNotice(res);
      if (res.ok) {
        setDecisionReason("");
        onMutated();
      }
    });
  }

  function handleSupportStatus(nextStatus: "IN_PROGRESS" | "RESOLVED") {
    if (!item) return;
    setNotice(null);
    startTransition(async () => {
      const res = await updateSupportTicketStatusAction(
        item.id,
        nextStatus,
        decisionReason.trim() || undefined,
      );
      setNotice(res);
      if (res.ok) {
        setDecisionReason("");
        onMutated();
      }
    });
  }

  const footer = (
    <div className="flex w-full flex-wrap items-center justify-between gap-2.5">
      <Button size="sm" variant="ghost" onClick={onClose} disabled={pending}>
        Close
      </Button>

      {canActOnThis && isActionable ? (
        <div className="flex flex-wrap items-center gap-2">
          {item.source === "event_report" ? (
            <>
              <Button
                size="sm"
                variant="secondary"
                disabled={pending}
                onClick={() => handleResolveEvent("dismissed")}
              >
                Dismiss
              </Button>
              <Button
                size="sm"
                variant="success"
                loading={pending}
                onClick={() => handleResolveEvent("resolved")}
              >
                Mark resolved
              </Button>
            </>
          ) : null}

          {item.source === "chat_report" ? (
            <>
              <Button
                size="sm"
                variant="secondary"
                disabled={pending || !decisionReason.trim()}
                onClick={() => handleChatDecision("DISMISSED")}
              >
                Dismiss
              </Button>
              <Button
                size="sm"
                variant="success"
                loading={pending}
                disabled={!decisionReason.trim()}
                onClick={() => handleChatDecision("ACTIONED")}
              >
                Mark actioned
              </Button>
            </>
          ) : null}

          {item.source === "support_ticket" ? (
            <>
              {item.status === "open" ? (
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={pending}
                  onClick={() => handleSupportStatus("IN_PROGRESS")}
                >
                  Mark in progress
                </Button>
              ) : null}
              <Button
                size="sm"
                variant="success"
                loading={pending}
                onClick={() => handleSupportStatus("RESOLVED")}
              >
                Mark resolved
              </Button>
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );

  return (
    <Dialog
      open
      onClose={onClose}
      size="xl"
      title={item.targetLabel}
      description={`${TARGET_TYPE_LABEL[item.targetType]} · Submitted ${fmtDateTime(item.createdAt)}`}
      footer={footer}
    >
      <div className="space-y-5">
        {notice ? (
          <div
            role="status"
            className={cn(
              "flex items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5 text-xs font-medium",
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

        {/* Status & Quick Investigation Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Badge tone={CASE_STATUS_TONE[item.status]} dot>
              {CASE_STATUS_LABEL[item.status]}
            </Badge>
            <span className="font-mono text-[11px] text-muted-foreground">
              Case #{item.id.slice(0, 8).toUpperCase()}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {targetHref ? (
              <Link
                href={targetHref}
                className="inline-flex h-8 items-center justify-center rounded-lg border border-border bg-surface/60 px-3 text-xs font-semibold text-foreground transition-colors hover:bg-surface"
              >
                {item.source === "event_report" ? "Open event" : "Inspect user"}
              </Link>
            ) : null}
            {evidenceHref && permissions.canManageChatReports ? (
              <Link
                href={evidenceHref}
                className="inline-flex h-8 items-center justify-center rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
              >
                Open audited evidence
              </Link>
            ) : null}
          </div>
        </div>

        {/* Structured Case Metadata */}
        <dl className="grid gap-x-6 gap-y-3 rounded-xl border border-border/80 bg-surface/35 p-4 text-xs sm:grid-cols-2">
          <div>
            <dt className="text-muted-foreground">Reported by</dt>
            <dd className="mt-1">
              <Link
                href={`/eventis/users/${item.reporterId}`}
                className="font-semibold text-foreground hover:text-primary hover:underline"
              >
                {item.reporterName}
              </Link>
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Category</dt>
            <dd className="mt-1 font-medium text-foreground">
              {item.category ? formatLabel(item.category) : TARGET_TYPE_LABEL[item.targetType]}
            </dd>
          </div>
          {item.contactEmail ? (
            <div>
              <dt className="text-muted-foreground">Contact email</dt>
              <dd className="mt-1 font-medium text-foreground">{item.contactEmail}</dd>
            </div>
          ) : null}
          {item.reference ? (
            <div>
              <dt className="text-muted-foreground">Reference</dt>
              <dd className="mt-1 font-mono text-foreground">{item.reference}</dd>
            </div>
          ) : null}
        </dl>

        {/* Report Statement */}
        <div className="space-y-2 rounded-xl border border-border/80 p-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
            Report statement
          </p>
          <p className="text-sm font-semibold text-foreground">{item.reason}</p>
          {item.details ? (
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
              {item.details}
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">No additional details provided.</p>
          )}
        </div>

        {/* Existing Moderator Notes (Chat/User reports) */}
        {item.moderatorNotes ? (
          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
              Moderator notes
            </p>
            <div className="space-y-2">
              {item.moderatorNotes.split("\n---\n").map((entry, idx) => (
                <p
                  key={idx}
                  className="whitespace-pre-wrap rounded-lg border border-border/80 bg-surface/35 px-3.5 py-2.5 text-xs text-foreground"
                >
                  {entry}
                </p>
              ))}
            </div>
          </div>
        ) : null}

        {/* Internal Note Composer (for Chat/User reports while open) */}
        {item.source === "chat_report" && canActOnThis && isActionable ? (
          <div className="space-y-2 rounded-xl border border-border/80 bg-surface/25 p-4">
            <label
              htmlFor="mod-internal-note"
              className="block text-xs font-semibold text-foreground"
            >
              Add internal note
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id="mod-internal-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Context for other moderators…"
                className="h-9 flex-1 rounded-lg border border-border bg-input px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-primary focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring"
              />
              <Button
                size="sm"
                variant="secondary"
                disabled={pending || !note.trim()}
                onClick={handleAddNote}
              >
                Save note
              </Button>
            </div>
          </div>
        ) : null}

        {/* Resolution Reason (required for Chat/User reports, optional for Support tickets) */}
        {(item.source === "chat_report" || item.source === "support_ticket") &&
        canActOnThis &&
        isActionable ? (
          <div className="space-y-1.5">
            <label
              htmlFor="mod-decision-reason"
              className="block text-xs font-semibold text-foreground"
            >
              Resolution note{" "}
              {item.source === "chat_report" ? "(required)" : "(optional)"}
            </label>
            <textarea
              id="mod-decision-reason"
              value={decisionReason}
              onChange={(e) => setDecisionReason(e.target.value)}
              rows={2}
              placeholder="Document the decision taken for the audit trail…"
              className="w-full rounded-lg border border-border bg-input px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-primary focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring"
            />
          </div>
        ) : null}
      </div>
    </Dialog>
  );
}
