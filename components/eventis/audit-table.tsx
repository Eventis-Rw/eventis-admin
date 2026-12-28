"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Download, RefreshCw } from "lucide-react";

import { PAGE_SIZE, Pagination } from "@/components/shared/pagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SearchInput, Select } from "@/components/ui/input";
import { Dialog } from "@/components/ui/overlay";
import { Table, Td, Th } from "@/components/ui/table";
import { fmtDateTime, fmtNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AuditEntry } from "@/types";

type AuditCategory =
  | "all"
  | "users"
  | "organisers"
  | "events"
  | "payments"
  | "comms"
  | "safety"
  | "settings";

const CATEGORY_LABELS: Record<Exclude<AuditCategory, "all">, string> = {
  users: "Users & roles",
  organisers: "Organisers",
  events: "Events & stories",
  payments: "Payments & plans",
  comms: "Chats & live",
  safety: "Reports & safety",
  settings: "Settings",
};

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function classifyAuditEntry(entry: AuditEntry): Exclude<AuditCategory, "all"> {
  const key = `${entry.action} ${entry.target}`.toLowerCase();
  if (
    key.includes("report") ||
    key.includes("evidence") ||
    key.includes("support_status") ||
    key.includes("moderation")
  ) {
    return "safety";
  }
  if (
    key.includes("chat.") ||
    key.includes("live.") ||
    key.includes("conversation")
  ) {
    return "comms";
  }
  if (
    key.includes("payment") ||
    key.includes("plan") ||
    key.includes("catalog") ||
    key.includes("installment") ||
    key.includes("booking") ||
    key.includes("refund") ||
    key.includes("subscription")
  ) {
    return "payments";
  }
  if (
    key.includes("organis") ||
    key.includes("application") ||
    key.includes("promotion") ||
    key.includes("verification")
  ) {
    return "organisers";
  }
  if (key.includes("event") || key.includes("story") || key.includes("comment")) {
    return "events";
  }
  if (
    key.includes("setting") ||
    key.includes("console_role") ||
    key.includes("console.role") ||
    key.includes("role")
  ) {
    return "settings";
  }
  return "users";
}

const ACTION_LABELS: Record<string, string> = {
  "eventis.settings.update": "Updated platform settings",
  "console.role.create": "Created staff role",
  "console.role.update": "Updated staff role",
  "console.role.delete": "Deleted staff role",
  "console.role.assign": "Assigned staff role",
  "console.admin.create": "Created staff account",
  "console.admin.promote": "Promoted user to staff",
  "console.admin.password_reset": "Reset staff password",
  "console.admin.status_change": "Changed staff status",
  "console.admin.sessions_revoked": "Revoked staff sessions",
  "admin.account.password_change": "Changed own password",
  "admin.account.sessions_revoked": "Revoked own sessions",
  "eventis.admin.report": "Reviewed event report",
  "eventis.admin.support_status": "Updated safety ticket",
  "event.comment.delete": "Deleted event comment",
  "booking.refund": "Refunded ticket booking",
  "booking.cancel": "Cancelled ticket booking",
  "booking.tickets.resend": "Resent booking tickets",
  "chat.admin.conversation.status": "Updated conversation status",
  "chat.admin.member.remove": "Removed group member",
  "chat.admin.group.transfer_ownership": "Transferred group ownership",
  "chat.admin.report.assign": "Assigned chat report",
  "chat.admin.report.note": "Added note to chat report",
  "chat.admin.report.decide": "Decided chat report",
  "chat.admin.evidence.inspect": "Inspected chat evidence",
  "chat.admin.evidence.export_json": "Exported chat evidence (JSON)",
  "chat.admin.evidence.export_pdf": "Printed chat evidence (PDF)",
  "chat.admin.evidence.attachment": "Accessed chat attachment",
  "live.room.updated": "Updated live room",
  "live.room.ended": "Ended live room",
  "account.deletion.requested": "Requested account deletion",
  "account.deletion.cancelled": "Cancelled account deletion",
  "account.deletion.completed": "Completed account deletion",
  "account.deletion.reactivation_requested": "Requested account reactivation",
};

function humanizeAction(action: string): string {
  const mapped = ACTION_LABELS[action];
  if (mapped) return mapped;
  const cleaned = action
    .replace(/^(eventis|chat|live|findlove)\.admin\./i, "")
    .replace(/[._-]+/g, " ")
    .trim();
  if (!cleaned) return action;
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

function formatTargetDisplay(entry: AuditEntry): { label: string; ref: string | null } {
  const raw = entry.target || "";
  const [rawType, rawId] = raw.split(" · ");
  const subjectRaw = entry.subjectType || rawType || "";
  const idRaw = entry.subjectId || rawId || null;

  const subjectLabel = subjectRaw
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .trim();
  const formattedSubject = subjectLabel
    ? subjectLabel.charAt(0).toUpperCase() + subjectLabel.slice(1).toLowerCase()
    : "Record";

  const shortRef = idRaw
    ? UUID_RE.test(idRaw)
      ? `#${idRaw.slice(0, 8)}`
      : idRaw
    : null;

  return { label: formattedSubject, ref: shortRef };
}

function formatChangeValue(value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "string" || typeof value === "number") return String(value);
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function csvCell(value: string): string {
  const escaped = value.replace(/"/g, '""');
  return `"${escaped}"`;
}

export function AuditTable({
  entries,
  embedded = false,
}: {
  entries: AuditEntry[];
  embedded?: boolean;
}) {
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();

  const [category, setCategory] = useState<AuditCategory>("all");
  const [actorFilter, setActorFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const enriched = useMemo(
    () => entries.map((entry) => ({ ...entry, category: classifyAuditEntry(entry) })),
    [entries],
  );

  const actors = useMemo(() => {
    const map = new Map<string, string>();
    for (const e of entries) {
      if (!map.has(e.actorId)) map.set(e.actorId, e.actorName);
    }
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [entries]);

  const categoryCounts = useMemo(() => {
    const counts: Record<AuditCategory, number> = {
      all: enriched.length,
      users: 0,
      organisers: 0,
      events: 0,
      payments: 0,
      comms: 0,
      safety: 0,
      settings: 0,
    };
    for (const item of enriched) counts[item.category] += 1;
    return counts;
  }, [enriched]);

  const needle = query.trim().toLowerCase();

  const filtered = useMemo(
    () =>
      enriched.filter((entry) => {
        if (category !== "all" && entry.category !== category) return false;
        if (actorFilter !== "all" && entry.actorId !== actorFilter) return false;
        if (!needle) return true;
        return [
          entry.action,
          humanizeAction(entry.action),
          entry.target,
          entry.actorName,
          entry.id,
        ]
          .join(" ")
          .toLowerCase()
          .includes(needle);
      }),
    [enriched, category, actorFilter, needle],
  );

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, totalPages);
  const rows = filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const selected = enriched.find((e) => e.id === selectedId) ?? null;
  const hasFilters =
    Boolean(query.trim()) || actorFilter !== "all" || category !== "all";

  function resetFilters() {
    setQuery("");
    setActorFilter("all");
    setCategory("all");
    setPage(1);
  }

  function exportCsv() {
    const header = ["Timestamp", "Administrator", "Category", "Action", "Target", "Entry ID"];
    const lines = [
      header.map(csvCell).join(","),
      ...filtered.map((entry) =>
        [
          entry.createdAt,
          entry.actorName,
          CATEGORY_LABELS[entry.category],
          entry.action,
          entry.target,
          entry.id,
        ]
          .map(csvCell)
          .join(","),
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `eventis-audit-log-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  const tabs: { id: AuditCategory; label: string; count: number }[] = [
    { id: "all", label: "All", count: categoryCounts.all },
    { id: "safety", label: "Reports & safety", count: categoryCounts.safety },
    { id: "comms", label: "Chats & live", count: categoryCounts.comms },
    { id: "payments", label: "Payments & plans", count: categoryCounts.payments },
    { id: "organisers", label: "Organisers", count: categoryCounts.organisers },
    { id: "events", label: "Events & stories", count: categoryCounts.events },
    { id: "users", label: "Users & roles", count: categoryCounts.users },
    { id: "settings", label: "Settings", count: categoryCounts.settings },
  ];

  const latestAt = entries[0]?.createdAt;

  const content = (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-surface/25 px-4 py-3 sm:px-5">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="min-w-[220px] flex-1 sm:max-w-xs">
            <SearchInput
              aria-label="Search audit log"
              placeholder="Search action, target, or admin…"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(1);
              }}
            />
          </div>

          <Select
            aria-label="Filter by category"
            value={category}
            onChange={(event) => {
              setCategory(event.target.value as AuditCategory);
              setPage(1);
            }}
            className="w-auto min-w-[164px]"
          >
            {tabs.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label} ({fmtNumber(t.count)})
              </option>
            ))}
          </Select>

          <Select
            aria-label="Filter by administrator"
            value={actorFilter}
            onChange={(event) => {
              setActorFilter(event.target.value);
              setPage(1);
            }}
            className="w-auto min-w-[170px]"
          >
            <option value="all">All administrators</option>
            {actors.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </Select>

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

        {embedded ? (
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={filtered.length === 0}
              onClick={exportCsv}
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </Button>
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
        ) : null}
      </div>

      {rows.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 px-6 py-14 text-center">
          <p className="text-sm font-semibold text-foreground">
            {hasFilters ? "No matching audit entries" : "No audit entries yet"}
          </p>
          <p className="max-w-sm text-xs leading-relaxed text-muted-foreground">
            {hasFilters
              ? "Adjust or clear your filters to see more entries."
              : "Administrative actions across Eventis are recorded here automatically."}
          </p>
          {hasFilters ? (
            <Button size="sm" variant="secondary" className="mt-2" onClick={resetFilters}>
              Clear filters
            </Button>
          ) : null}
        </div>
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>Date &amp; time</Th>
              <Th>Administrator</Th>
              <Th>Category</Th>
              <Th>Event</Th>
              <Th>Target</Th>
              <Th className="text-right">Action</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((entry) => {
              const target = formatTargetDisplay(entry);
              return (
                <tr key={entry.id}>
                  <Td className="whitespace-nowrap text-xs text-muted-foreground">
                    {fmtDateTime(entry.createdAt)}
                  </Td>
                  <Td className="max-w-[170px] truncate">
                    {UUID_RE.test(entry.actorId) ? (
                      <Link
                        href={`/eventis/users/${entry.actorId}`}
                        className="font-medium text-foreground hover:text-primary hover:underline"
                      >
                        {entry.actorName}
                      </Link>
                    ) : (
                      <span className="font-medium text-foreground">{entry.actorName}</span>
                    )}
                  </Td>
                  <Td className="whitespace-nowrap text-xs font-medium text-muted-foreground">
                    {CATEGORY_LABELS[entry.category]}
                  </Td>
                  <Td className="max-w-[260px] truncate font-semibold text-foreground">
                    {humanizeAction(entry.action)}
                  </Td>
                  <Td className="max-w-[220px] truncate text-xs text-foreground">
                    <span>{target.label}</span>
                    {target.ref ? (
                      <span className="ml-1.5 font-mono text-[11px] text-muted-foreground">
                        {target.ref}
                      </span>
                    ) : null}
                  </Td>
                  <Td className="text-right">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => setSelectedId(entry.id)}
                    >
                      View
                    </Button>
                  </Td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      )}

      {filtered.length > PAGE_SIZE ? (
        <Pagination page={current} total={filtered.length} onPage={setPage} />
      ) : null}
    </>
  );

  const detailModal = (
    <Dialog
      open={selected !== null}
      onClose={() => setSelectedId(null)}
      size="lg"
      title={selected ? humanizeAction(selected.action) : "Audit entry"}
      description={
        selected ? `Entry #${selected.id} · ${fmtDateTime(selected.createdAt)}` : undefined
      }
      footer={
        <Button size="sm" variant="secondary" onClick={() => setSelectedId(null)}>
          Close
        </Button>
      }
    >
      {selected ? (
        <div className="space-y-5">
          <dl className="grid gap-x-6 gap-y-3 rounded-xl border border-border/80 bg-surface/35 p-4 text-xs sm:grid-cols-2">
            <div>
              <dt className="text-muted-foreground">Administrator</dt>
              <dd className="mt-1 font-semibold text-foreground">
                {UUID_RE.test(selected.actorId) ? (
                  <Link
                    href={`/eventis/users/${selected.actorId}`}
                    className="hover:text-primary hover:underline"
                  >
                    {selected.actorName}
                  </Link>
                ) : (
                  selected.actorName
                )}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Category</dt>
              <dd className="mt-1">
                <Badge tone="neutral">{CATEGORY_LABELS[selected.category]}</Badge>
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Action key</dt>
              <dd className="mt-1 font-mono text-foreground">{selected.action}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Recorded at</dt>
              <dd className="mt-1 font-medium text-foreground">
                {fmtDateTime(selected.createdAt)}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-muted-foreground">Target</dt>
              <dd className="mt-1 break-all font-mono text-foreground">
                {selected.target}
              </dd>
            </div>
          </dl>

          {selected.changes && Object.keys(selected.changes).length > 0 ? (
            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                Recorded details &amp; changes
              </p>
              <div className="divide-y divide-border/70 rounded-xl border border-border/80 bg-surface/20">
                {Object.entries(selected.changes).map(([k, v]) => (
                  <div
                    key={k}
                    className="grid gap-2 px-4 py-2.5 text-xs sm:grid-cols-[150px_1fr]"
                  >
                    <span className="font-mono text-muted-foreground">{k}</span>
                    <span className="break-all font-medium text-foreground">
                      {formatChangeValue(v)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              No additional change metadata recorded for this entry.
            </p>
          )}
        </div>
      ) : null}
    </Dialog>
  );

  if (embedded) {
    return (
      <>
        {content}
        {detailModal}
      </>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Audit log
          </h1>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-foreground">
            <span className="tabular-nums">
              {fmtNumber(entries.length)} recorded{" "}
              {entries.length === 1 ? "action" : "actions"}
            </span>
            <span aria-hidden>·</span>
            <span className="tabular-nums">
              {fmtNumber(actors.length)}{" "}
              {actors.length === 1 ? "administrator" : "administrators"}
            </span>
            {latestAt ? (
              <>
                <span aria-hidden>·</span>
                <span>Latest {fmtDateTime(latestAt)}</span>
              </>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            disabled={filtered.length === 0}
            onClick={exportCsv}
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </Button>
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
      </div>

      <Card>{content}</Card>
      {detailModal}
    </div>
  );
}
