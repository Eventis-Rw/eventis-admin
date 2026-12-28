"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";

import {
  actionReportAction,
  addReportNoteAction,
} from "@/app/(console)/eventis/chat/actions";
import { PAGE_SIZE, Pagination } from "@/components/shared/pagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SearchInput, Select } from "@/components/ui/input";
import { Drawer } from "@/components/ui/overlay";
import { Table, Td, Th } from "@/components/ui/table";
import { fmtDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ChatReport, ChatReportStatus } from "@/types";

const STATUS_TONE: Record<ChatReportStatus, "warning" | "success" | "neutral" | "danger"> = {
  OPEN: "warning",
  UNDER_REVIEW: "warning",
  REVIEWED: "neutral",
  ACTIONED: "success",
  DISMISSED: "neutral",
};

function formatLabel(raw: string | null | undefined): string {
  if (!raw) return "—";
  const lower = raw.toLowerCase().replace(/_/g, " ");
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

export function ChatReportsTable({
  reports,
  canManage,
}: {
  reports: ChatReport[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<"all" | ChatReportStatus>("all");
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [notice, setNotice] = useState<{ ok: boolean; message: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const needle = query.trim().toLowerCase();
  const filtered = useMemo(
    () =>
      reports.filter((report) => {
        if (status !== "all" && report.status !== status) return false;
        if (!needle) return true;
        return [report.targetLabel, report.reason, report.details, report.reporterLabel]
          .join(" ")
          .toLowerCase()
          .includes(needle);
      }),
    [reports, status, needle],
  );

  const current = Math.min(page, Math.max(1, Math.ceil(filtered.length / PAGE_SIZE)));
  const rows = filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const selected = reports.find((r) => r.id === selectedId) ?? null;
  const hasFilters = Boolean(query.trim()) || status !== "all";

  function open(id: string) {
    setSelectedId(id);
    setReason("");
    setNote("");
    setNotice(null);
  }

  function decide(outcome: "ACTIONED" | "DISMISSED") {
    if (!selected || !reason.trim()) return;
    startTransition(async () => {
      const res = await actionReportAction(selected.id, outcome, reason.trim());
      setNotice(res);
      if (res.ok) {
        setReason("");
        router.refresh();
      }
    });
  }

  function addNote() {
    if (!selected || !note.trim()) return;
    startTransition(async () => {
      const res = await addReportNoteAction(selected.id, note.trim());
      setNotice(res);
      if (res.ok) {
        setNote("");
        router.refresh();
      }
    });
  }

  return (
    <>
      <Card>
        {reports.length > 0 || hasFilters ? (
          <div className="flex flex-wrap items-center gap-2.5 border-b border-border bg-surface/25 px-4 py-3 sm:px-5">
            <div className="min-w-[220px] flex-1 sm:max-w-xs">
              <SearchInput
                aria-label="Search reports"
                placeholder="Search target, reason, or reporter…"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setPage(1);
                }}
              />
            </div>
            <Select
              aria-label="Filter by status"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value as "all" | ChatReportStatus);
                setPage(1);
              }}
              className="w-auto min-w-[152px]"
            >
              <option value="all">All statuses</option>
              <option value="OPEN">Open</option>
              <option value="UNDER_REVIEW">Under review</option>
              <option value="ACTIONED">Actioned</option>
              <option value="DISMISSED">Dismissed</option>
            </Select>
            {hasFilters ? (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setStatus("all");
                  setPage(1);
                }}
                className="text-xs font-medium text-muted-foreground hover:text-foreground"
              >
                Clear filters
              </button>
            ) : null}
          </div>
        ) : null}

        {rows.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 px-6 py-14 text-center">
            <p className="text-sm font-semibold text-foreground">
              {hasFilters ? "No matching reports" : "No chat reports"}
            </p>
            <p className="max-w-sm text-xs leading-relaxed text-muted-foreground">
              {hasFilters
                ? "Adjust or clear your filters to see reports."
                : "Reports submitted against conversations, groups, or messages will appear here."}
            </p>
          </div>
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
              {rows.map((report) => (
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
                    <Badge tone={STATUS_TONE[report.status]} dot>
                      {formatLabel(report.status)}
                    </Badge>
                  </Td>
                  <Td className="text-right">
                    <Button size="sm" variant="secondary" onClick={() => open(report.id)}>
                      Review
                    </Button>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}

        {filtered.length > PAGE_SIZE ? (
          <Pagination page={current} total={filtered.length} onPage={setPage} />
        ) : null}
      </Card>

      <Drawer
        open={selected !== null}
        onClose={() => setSelectedId(null)}
        title={selected?.targetLabel ?? "Chat report"}
        description={selected ? `Submitted ${fmtDateTime(selected.createdAt)}` : undefined}
      >
        {selected ? (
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
                <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss">
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <Badge tone={STATUS_TONE[selected.status]} dot>
                {formatLabel(selected.status)}
              </Badge>
              {canManage &&
              (selected.conversationId ||
                (selected.targetId &&
                  (selected.type === "group" ||
                    selected.type === "conversation" ||
                    selected.type === "message"))) ? (
                <Link
                  href={`/eventis/chat/${selected.conversationId ?? selected.targetId}/evidence?${new URLSearchParams(
                    {
                      caseRef: `REPORT-${selected.id.slice(0, 8).toUpperCase()}`,
                      reason: `Reviewing chat report: ${selected.reason}`,
                      ...(selected.messageId ? { messageId: selected.messageId } : {}),
                    },
                  ).toString()}`}
                  className="inline-flex h-8 items-center justify-center rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
                >
                  Open audited evidence
                </Link>
              ) : null}
            </div>

            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-xl border border-border bg-surface/40 p-4 text-xs">
              <div>
                <dt className="text-muted-foreground">Type</dt>
                <dd className="mt-1 font-semibold text-foreground">{formatLabel(selected.type)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Category</dt>
                <dd className="mt-1 font-medium text-foreground">{formatLabel(selected.category)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Reported by</dt>
                <dd className="mt-1">
                  <Link
                    href={`/eventis/users/${selected.reporterId}`}
                    className="font-semibold text-foreground hover:text-primary hover:underline"
                  >
                    {selected.reporterLabel}
                  </Link>
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Submitted</dt>
                <dd className="mt-1 font-medium text-foreground">{fmtDateTime(selected.createdAt)}</dd>
              </div>
              <div className="col-span-2">
                <dt className="text-muted-foreground">Reason</dt>
                <dd className="mt-1 text-sm font-medium text-foreground">{selected.reason}</dd>
              </div>
              {selected.details ? (
                <div className="col-span-2">
                  <dt className="text-muted-foreground">Details</dt>
                  <dd className="mt-1 whitespace-pre-wrap text-sm text-foreground/90">
                    {selected.details}
                  </dd>
                </div>
              ) : null}
            </dl>

            {selected.type === "message" ? (
              <p className="rounded-lg border border-border bg-surface/50 px-3.5 py-2.5 text-xs text-muted-foreground">
                Message content is gated behind audited legal inspection. Use{" "}
                <span className="font-semibold text-foreground">Open audited evidence</span>{" "}
                above to review messages and voice notes under a logged case reference.
              </p>
            ) : null}

            {selected.moderatorNotes ? (
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                  Moderator notes
                </p>
                <div className="space-y-2">
                  {selected.moderatorNotes.split("\n---\n").map((entry, idx) => (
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

            {canManage && selected.status !== "ACTIONED" && selected.status !== "DISMISSED" ? (
              <div className="space-y-4 rounded-xl border border-border bg-surface/40 p-4">
                <div className="space-y-2">
                  <label
                    className="block text-xs font-semibold text-foreground"
                    htmlFor="chat-report-note"
                  >
                    Internal note
                  </label>
                  <textarea
                    id="chat-report-note"
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                    rows={2}
                    placeholder="Add context for other moderators…"
                    className="w-full rounded-lg border border-border bg-input px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-primary focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring"
                  />
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={pending}
                    onClick={addNote}
                    disabled={!note.trim()}
                  >
                    Save note
                  </Button>
                </div>
                <div className="space-y-2 border-t border-border pt-4">
                  <label
                    className="block text-xs font-semibold text-foreground"
                    htmlFor="chat-report-reason"
                  >
                    Resolution reason (required)
                  </label>
                  <textarea
                    id="chat-report-reason"
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                    rows={2}
                    placeholder="Explain the moderation outcome…"
                    className="w-full rounded-lg border border-border bg-input px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-primary focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring"
                  />
                  <div className="flex flex-wrap gap-2 pt-0.5">
                    <Button
                      variant="secondary"
                      size="sm"
                      loading={pending}
                      onClick={() => decide("DISMISSED")}
                      disabled={!reason.trim()}
                    >
                      Dismiss
                    </Button>
                    <Button
                      variant="success"
                      size="sm"
                      loading={pending}
                      onClick={() => decide("ACTIONED")}
                      disabled={!reason.trim()}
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
    </>
  );
}
