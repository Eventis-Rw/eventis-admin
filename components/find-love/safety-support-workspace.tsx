"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { CheckCircle2, Lock, Send, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, SearchInput, Select } from "@/components/ui/input";
import { Dialog, Drawer } from "@/components/ui/overlay";
import { EmptyState } from "@/components/ui/states";
import { Table, Td, Th } from "@/components/ui/table";
import { updateSupportTicketAction } from "@/lib/find-love/actions";
import {
  saveMembershipCommand,
  type LiveMembershipSnapshot,
} from "@/lib/find-love/membership-actions";
import {
  applyMembershipCommand,
  type Command,
  type Demo,
  type Report,
} from "@/lib/find-love/membership-demo";
import type {
  SupportTicket,
  TicketPriority,
  TicketStatus,
} from "@/lib/find-love/types";
import { cn } from "@/lib/utils";

type TabId = "reports" | "support";
type ReportDecision = "resolve" | "dismiss" | "suspend" | "ban";

const DECISION_OPTIONS: {
  id: ReportDecision;
  label: string;
  hint: string;
  destructive?: boolean;
}[] = [
  {
    id: "resolve",
    label: "Resolve",
    hint: "Close report without account restriction",
  },
  {
    id: "dismiss",
    label: "Dismiss",
    hint: "No policy violation found",
  },
  {
    id: "suspend",
    label: "Suspend account",
    hint: "Temporarily block member access",
    destructive: true,
  },
  {
    id: "ban",
    label: "Ban account",
    hint: "Permanently restrict member access",
    destructive: true,
  },
];

function StatusDot({
  tone,
  label,
}: {
  tone: "success" | "warning" | "danger" | "neutral";
  label: string;
}) {
  const textClass =
    tone === "success"
      ? "text-success"
      : tone === "warning"
        ? "text-warning"
        : tone === "danger"
          ? "text-destructive"
          : "text-muted-foreground";
  const dotClass =
    tone === "success"
      ? "bg-success"
      : tone === "warning"
        ? "bg-warning"
        : tone === "danger"
          ? "bg-destructive"
          : "bg-muted-foreground/60";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 text-[13px] font-semibold capitalize",
        textClass,
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", dotClass)} aria-hidden />
      {label}
    </span>
  );
}

export function SafetySupportWorkspace({
  initialSnapshot,
  initialDemo,
  initialTickets,
  initialTab = "reports",
  live,
}: {
  initialSnapshot?: LiveMembershipSnapshot;
  initialDemo?: Demo;
  initialTickets: SupportTicket[];
  initialTab?: TabId;
  live: boolean;
}) {
  const [activeTab, setActiveTab] = useState<TabId>(initialTab);
  const [snapshot, setSnapshot] = useState<LiveMembershipSnapshot | undefined>(
    initialSnapshot,
  );
  const [demoState, setDemoState] = useState<Demo | undefined>(initialDemo);
  const [notice, setNotice] = useState<{ ok: boolean; message: string } | null>(
    null,
  );

  // Safety reports state
  const [reportFilter, setReportFilter] = useState<
    "open" | "all" | "resolved" | "dismissed"
  >("open");
  const [reportSearch, setReportSearch] = useState("");
  const [selectedReport, setSelectedReport] = useState<Report | null>(null);
  const [decision, setDecision] = useState<ReportDecision>("resolve");
  const [reason, setReason] = useState("");
  const [savingReport, setSavingReport] = useState(false);

  // Support tickets state
  const [tickets, setTickets] = useState<SupportTicket[]>(initialTickets);
  const [selectedTicket, setSelectedTicket] = useState<SupportTicket | null>(
    null,
  );
  const [ticketStatus, setTicketStatus] = useState<TicketStatus | "all">("all");
  const [ticketPriority, setTicketPriority] = useState<TicketPriority | "all">(
    "all",
  );
  const [ticketSearch, setTicketSearch] = useState("");
  const [replyText, setReplyText] = useState("");
  const [noteText, setNoteText] = useState("");
  const [ticketPending, startTicketTransition] = useTransition();

  const state = snapshot?.state ?? demoState;
  const membersById = useMemo(
    () => new Map((state?.members ?? []).map((m) => [m.id, m])),
    [state?.members],
  );

  const reports = useMemo(() => state?.reports ?? [], [state?.reports]);
  const openReportsCount = reports.filter((r) => r.status === "open").length;
  const openTicketsCount = tickets.filter(
    (t) => t.status === "open" || t.status === "in_progress",
  ).length;

  const filteredReports = useMemo(() => {
    const q = reportSearch.trim().toLowerCase();
    return reports.filter((r) => {
      if (reportFilter !== "all" && r.status !== reportFilter) return false;
      if (!q) return true;
      const member = membersById.get(r.memberId);
      return `${r.id} ${r.category} ${r.details} ${member?.name ?? ""} ${member?.username ?? ""}`
        .toLowerCase()
        .includes(q);
    });
  }, [reports, reportFilter, reportSearch, membersById]);

  const filteredTickets = useMemo(() => {
    const q = ticketSearch.trim().toLowerCase();
    return tickets.filter((t) => {
      if (ticketStatus !== "all" && t.status !== ticketStatus) return false;
      if (ticketPriority !== "all" && t.priority !== ticketPriority)
        return false;
      if (!q) return true;
      return `${t.ticketNumber} ${t.subject} ${t.userName} ${t.userId} ${t.category}`
        .toLowerCase()
        .includes(q);
    });
  }, [tickets, ticketStatus, ticketPriority, ticketSearch]);

  const ticketStats = useMemo(
    () => ({
      open: tickets.filter((t) => t.status === "open").length,
      inProgress: tickets.filter((t) => t.status === "in_progress").length,
      urgent: tickets.filter(
        (t) =>
          (t.priority === "high" || t.priority === "urgent") &&
          t.status !== "resolved",
      ).length,
      resolved: tickets.filter((t) => t.status === "resolved").length,
    }),
    [tickets],
  );

  function switchTab(next: TabId) {
    setActiveTab(next);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (next === "reports") {
        url.searchParams.delete("tab");
      } else {
        url.searchParams.set("tab", next);
      }
      window.history.replaceState(null, "", url.toString());
    }
  }

  function openReportReview(report: Report) {
    setSelectedReport(report);
    setDecision("resolve");
    setReason("");
  }

  async function handleSaveReportDecision(e?: React.FormEvent) {
    e?.preventDefault();
    if (!selectedReport || savingReport || !reason.trim()) return;
    setSavingReport(true);
    setNotice(null);

    const command: Command = {
      type: "report",
      id: selectedReport.id,
      decision,
      reason: reason.trim(),
    };

    try {
      if (live && snapshot) {
        const res = await saveMembershipCommand(
          command,
          snapshot.revision,
          crypto.randomUUID(),
        );
        if (!res.ok) {
          setNotice({ ok: false, message: res.error });
          setSavingReport(false);
          return;
        }
        setSnapshot(res.data);
      } else if (demoState) {
        setDemoState(
          applyMembershipCommand(
            demoState,
            command,
            Date.now(),
            crypto.randomUUID(),
          ),
        );
      }
      setSelectedReport(null);
      setNotice({ ok: true, message: "Moderation decision recorded." });
    } catch (err) {
      setNotice({
        ok: false,
        message:
          err instanceof Error ? err.message : "Could not record decision.",
      });
    } finally {
      setSavingReport(false);
    }
  }

  function handleSendReply(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedTicket || !replyText.trim() || ticketPending) return;
    const text = replyText.trim();
    setNotice(null);
    startTicketTransition(async () => {
      const formData = new FormData();
      formData.set("ticketId", selectedTicket.id);
      formData.set("replyContent", text);
      formData.set("actor", "Support");

      const res = await updateSupportTicketAction(formData);
      if (!res.success) {
        setNotice({ ok: false, message: res.error ?? "Could not send reply." });
        return;
      }
      const updated = ("ticket" in res ? res.ticket : undefined) ?? {
        ...selectedTicket,
        messages: [
          ...selectedTicket.messages,
          {
            id: `msg_${Date.now()}`,
            senderName: "Support",
            isStaff: true,
            content: text,
            timestamp: new Date().toISOString(),
          },
        ],
      };
      setSelectedTicket(updated);
      setTickets((prev) =>
        prev.map((t) => (t.id === selectedTicket.id ? updated : t)),
      );
      setReplyText("");
    });
  }

  function handleAddNote(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedTicket || !noteText.trim() || ticketPending) return;
    const text = noteText.trim();
    setNotice(null);
    startTicketTransition(async () => {
      const formData = new FormData();
      formData.set("ticketId", selectedTicket.id);
      formData.set("internalNote", text);
      formData.set("actor", "Admin");

      const res = await updateSupportTicketAction(formData);
      if (!res.success) {
        setNotice({ ok: false, message: res.error ?? "Could not add note." });
        return;
      }
      const updated = ("ticket" in res ? res.ticket : undefined) ?? {
        ...selectedTicket,
        internalNotes: [
          ...selectedTicket.internalNotes,
          {
            id: `note_${Date.now()}`,
            authorName: "Admin",
            note: text,
            timestamp: new Date().toISOString(),
          },
        ],
      };
      setSelectedTicket(updated);
      setTickets((prev) =>
        prev.map((t) => (t.id === selectedTicket.id ? updated : t)),
      );
      setNoteText("");
    });
  }

  function handleTicketStatus(nextStatus: TicketStatus) {
    if (!selectedTicket || ticketPending) return;
    setNotice(null);
    startTicketTransition(async () => {
      const formData = new FormData();
      formData.set("ticketId", selectedTicket.id);
      formData.set("status", nextStatus);
      const res = await updateSupportTicketAction(formData);
      if (!res.success) {
        setNotice({
          ok: false,
          message: res.error ?? "Could not update ticket status.",
        });
        return;
      }
      const updated = ("ticket" in res ? res.ticket : undefined) ?? {
        ...selectedTicket,
        status: nextStatus,
      };
      setSelectedTicket(updated);
      setTickets((prev) =>
        prev.map((t) => (t.id === selectedTicket.id ? updated : t)),
      );
    });
  }

  const reportedMember = selectedReport
    ? membersById.get(selectedReport.memberId)
    : undefined;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Safety &amp; support
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Review member safety reports, enforce account restrictions, and reply to support tickets.
          </p>
        </div>
        <div className="flex items-center gap-3 text-[13px] tabular-nums text-muted-foreground">
          <span>
            <strong className="font-semibold text-foreground">
              {openReportsCount}
            </strong>{" "}
            open reports
          </span>
          <span aria-hidden>·</span>
          <span>
            <strong className="font-semibold text-foreground">
              {openTicketsCount}
            </strong>{" "}
            active tickets
          </span>
        </div>
      </div>

      {/* Underline Tabs */}
      <div
        role="tablist"
        aria-label="Safety and support sections"
        className="flex items-center gap-6 border-b border-border"
      >
        {(
          [
            {
              id: "reports" as const,
              label: "Safety reports",
              count: openReportsCount,
            },
            {
              id: "support" as const,
              label: "Support tickets",
              count: openTicketsCount,
            },
          ] as const
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => switchTab(tab.id)}
              className={cn(
                "-mb-px inline-flex items-center gap-2 border-b-2 pb-3 text-[15px] font-semibold transition-colors",
                active
                  ? "border-primary text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              <span>{tab.label}</span>
              {tab.count > 0 ? (
                <span
                  className={cn(
                    "tabular-nums text-xs font-semibold",
                    active ? "text-primary" : "text-muted-foreground",
                  )}
                >
                  {tab.count}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {/* Inline Feedback */}
      {notice ? (
        <div
          role="status"
          className={cn(
            "flex items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-sm font-medium",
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
            className="opacity-80 hover:opacity-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      {/* TAB 1: SAFETY REPORTS */}
      {activeTab === "reports" ? (
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: "open", label: "Open" },
                  { id: "all", label: "All" },
                  { id: "resolved", label: "Resolved" },
                  { id: "dismissed", label: "Dismissed" },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setReportFilter(item.id)}
                  className={cn(
                    "rounded-lg px-3 py-1.5 text-[13px] font-semibold transition-colors",
                    reportFilter === item.id
                      ? "bg-surface text-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <SearchInput
              className="w-full sm:w-72"
              aria-label="Search reports"
              placeholder="Search case, member, or category"
              value={reportSearch}
              onChange={(e) => setReportSearch(e.target.value)}
            />
          </div>

          {filteredReports.length === 0 ? (
            <EmptyState
              title="No safety reports"
              description={
                reportFilter === "open"
                  ? "There are no open reports waiting for review."
                  : "No safety reports match the current filter."
              }
            />
          ) : (
            <Table className="min-w-0">
              <thead>
                <tr>
                  <Th>Case</Th>
                  <Th>Reported member</Th>
                  <Th>Category</Th>
                  <Th>Summary</Th>
                  <Th>Status</Th>
                  <Th className="text-right">Action</Th>
                </tr>
              </thead>
              <tbody>
                {filteredReports.map((report) => {
                  const member = membersById.get(report.memberId);
                  return (
                    <tr key={report.id}>
                      <Td className="font-mono text-[13px] font-semibold text-foreground">
                        {report.id}
                      </Td>
                      <Td>
                        {member ? (
                          <Link
                            href={`/find-love/users/${member.id}`}
                            className="group block"
                          >
                            <span className="text-[14px] font-semibold text-foreground group-hover:text-primary">
                              {member.name}
                            </span>
                            <span className="block text-[13px] text-muted-foreground">
                              @{member.username}
                            </span>
                          </Link>
                        ) : (
                          <span className="text-sm text-muted-foreground">
                            {report.memberId}
                          </span>
                        )}
                      </Td>
                      <Td className="text-sm font-medium capitalize text-foreground">
                        {report.category}
                      </Td>
                      <Td className="max-w-xs truncate text-[13px] text-muted-foreground">
                        {report.details}
                      </Td>
                      <Td className="whitespace-nowrap">
                        <StatusDot
                          tone={
                            report.status === "open"
                              ? "warning"
                              : report.status === "resolved"
                                ? "success"
                                : "neutral"
                          }
                          label={report.status}
                        />
                      </Td>
                      <Td className="whitespace-nowrap text-right">
                        {report.status === "open" ? (
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() => openReportReview(report)}
                          >
                            Review
                          </Button>
                        ) : (
                          <span className="text-[13px] text-muted-foreground">
                            Closed
                          </span>
                        )}
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          )}
        </Card>
      ) : null}

      {/* TAB 2: SUPPORT TICKETS */}
      {activeTab === "support" ? (
        <div className="space-y-5">
          {/* Compact 4-Card Summary */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: "Open", value: ticketStats.open },
              { label: "In progress", value: ticketStats.inProgress },
              { label: "High priority", value: ticketStats.urgent },
              { label: "Resolved", value: ticketStats.resolved },
            ].map((stat) => (
              <Card key={stat.label} className="px-5 py-4">
                <p className="text-[13px] font-medium text-muted-foreground">
                  {stat.label}
                </p>
                <p className="mt-1.5 text-2xl font-bold tabular-nums text-foreground">
                  {stat.value}
                </p>
              </Card>
            ))}
          </div>

          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3.5">
              <SearchInput
                className="w-full sm:w-80"
                aria-label="Search tickets"
                placeholder="Search ticket ref, subject, or member"
                value={ticketSearch}
                onChange={(e) => setTicketSearch(e.target.value)}
              />
              <div className="flex items-center gap-2.5">
                <Select
                  className="w-40"
                  aria-label="Filter ticket status"
                  value={ticketStatus}
                  onChange={(e) =>
                    setTicketStatus(e.target.value as TicketStatus | "all")
                  }
                >
                  <option value="all">All statuses</option>
                  <option value="open">Open</option>
                  <option value="in_progress">In progress</option>
                  <option value="resolved">Resolved</option>
                </Select>
                <Select
                  className="w-40"
                  aria-label="Filter ticket priority"
                  value={ticketPriority}
                  onChange={(e) =>
                    setTicketPriority(e.target.value as TicketPriority | "all")
                  }
                >
                  <option value="all">All priorities</option>
                  <option value="urgent">Urgent</option>
                  <option value="high">High</option>
                  <option value="normal">Normal</option>
                  <option value="low">Low</option>
                </Select>
              </div>
            </div>

            {filteredTickets.length === 0 ? (
              <EmptyState
                title="No support tickets"
                description="No member support requests match the current filter."
              />
            ) : (
              <Table className="min-w-0">
                <thead>
                  <tr>
                    <Th>Ticket</Th>
                    <Th>Subject</Th>
                    <Th>Member</Th>
                    <Th>Priority</Th>
                    <Th>Status</Th>
                    <Th>Created</Th>
                    <Th className="text-right">Action</Th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTickets.map((t) => (
                    <tr key={t.id}>
                      <Td className="font-mono text-[13px] font-semibold text-foreground">
                        {t.ticketNumber}
                      </Td>
                      <Td className="max-w-xs">
                        <p className="truncate text-[14px] font-semibold text-foreground">
                          {t.subject}
                        </p>
                        <p className="text-[13px] capitalize text-muted-foreground">
                          {t.category.replace("_", " ")}
                          {t.assignedTo ? ` · ${t.assignedTo}` : ""}
                        </p>
                      </Td>
                      <Td>
                        <Link
                          href={`/find-love/users/${t.userId}`}
                          className="text-[14px] font-semibold text-foreground hover:text-primary"
                        >
                          {t.userName}
                        </Link>
                      </Td>
                      <Td className="whitespace-nowrap text-[13px] font-semibold capitalize">
                        <span
                          className={cn(
                            t.priority === "urgent" || t.priority === "high"
                              ? "text-destructive"
                              : "text-muted-foreground",
                          )}
                        >
                          {t.priority}
                        </span>
                      </Td>
                      <Td className="whitespace-nowrap">
                        <StatusDot
                          tone={
                            t.status === "resolved"
                              ? "success"
                              : t.status === "open"
                                ? "warning"
                                : "neutral"
                          }
                          label={t.status.replace("_", " ")}
                        />
                      </Td>
                      <Td className="whitespace-nowrap text-[13px] tabular-nums text-muted-foreground">
                        {new Date(t.createdAt).toLocaleDateString("en-GB", {
                          day: "2-digit",
                          month: "short",
                        })}
                      </Td>
                      <Td className="whitespace-nowrap text-right">
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => setSelectedTicket(t)}
                        >
                          Open
                        </Button>
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Card>
        </div>
      ) : null}

      {/* Review Report Modal */}
      <Dialog
        open={Boolean(selectedReport)}
        onClose={() => {
          if (!savingReport) setSelectedReport(null);
        }}
        size="xl"
        title={
          selectedReport ? `Review report ${selectedReport.id}` : "Review report"
        }
        description="Record a moderation outcome. Account suspensions and bans take effect immediately."
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={savingReport}
              onClick={() => setSelectedReport(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant={
                decision === "suspend" || decision === "ban"
                  ? "destructive"
                  : "primary"
              }
              size="sm"
              loading={savingReport}
              disabled={!reason.trim()}
              onClick={() => void handleSaveReportDecision()}
            >
              Record decision
            </Button>
          </>
        }
      >
        {selectedReport ? (
          <form className="space-y-4" onSubmit={handleSaveReportDecision}>
            {/* Context strip */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface/60 px-4 py-3 text-[13px]">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-foreground">
                  {reportedMember?.name ?? selectedReport.memberId}
                </span>
                {reportedMember ? (
                  <span className="text-muted-foreground">
                    @{reportedMember.username}
                  </span>
                ) : null}
                <span className="text-muted-foreground">·</span>
                <span className="capitalize text-muted-foreground">
                  {selectedReport.category}
                </span>
              </div>
              {reportedMember ? (
                <Link
                  href={`/find-love/users/${reportedMember.id}`}
                  className="font-semibold text-primary hover:underline"
                >
                  Open profile
                </Link>
              ) : null}
            </div>

            <div className="rounded-xl border border-border px-4 py-3 text-sm leading-relaxed text-foreground">
              {selectedReport.details}
            </div>

            {/* Horizontal Decision Chips */}
            <div className="space-y-1.5">
              <span className="text-xs font-medium text-muted-foreground">
                Moderation decision
              </span>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {DECISION_OPTIONS.map((opt) => {
                  const active = decision === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setDecision(opt.id)}
                      className={cn(
                        "rounded-xl border px-3.5 py-2.5 text-left transition-colors",
                        active
                          ? opt.destructive
                            ? "border-destructive bg-destructive-soft/40"
                            : "border-primary bg-primary/[0.06]"
                          : "border-border hover:bg-surface/40",
                      )}
                    >
                      <p
                        className={cn(
                          "text-sm font-semibold",
                          active && opt.destructive
                            ? "text-destructive"
                            : "text-foreground",
                        )}
                      >
                        {opt.label}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {opt.hint}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-muted-foreground">
                Audit note
              </span>
              <Input
                required
                placeholder="Reason recorded in the audit log"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </label>
          </form>
        ) : null}
      </Dialog>

      {/* Support Ticket Drawer */}
      <Drawer
        open={Boolean(selectedTicket)}
        onClose={() => setSelectedTicket(null)}
        title={
          selectedTicket
            ? `${selectedTicket.ticketNumber} · ${selectedTicket.subject}`
            : "Support ticket"
        }
        description={
          selectedTicket
            ? `${selectedTicket.userName} · ${selectedTicket.category.replace("_", " ")}`
            : undefined
        }
      >
        {selectedTicket ? (
          <div className="space-y-6 pb-6 pt-1">
            {/* Status Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface/60 px-4 py-3">
              <StatusDot
                tone={
                  selectedTicket.status === "resolved"
                    ? "success"
                    : selectedTicket.status === "open"
                      ? "warning"
                      : "neutral"
                }
                label={selectedTicket.status.replace("_", " ")}
              />
              <div className="flex items-center gap-2">
                <Link
                  href={`/find-love/users/${selectedTicket.userId}`}
                  className="text-[13px] font-semibold text-muted-foreground hover:text-foreground"
                >
                  View member
                </Link>
                {selectedTicket.status !== "resolved" ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={ticketPending}
                    onClick={() => handleTicketStatus("resolved")}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
                    Resolve
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={ticketPending}
                    onClick={() => handleTicketStatus("in_progress")}
                  >
                    Reopen
                  </Button>
                )}
              </div>
            </div>

            {/* Messages */}
            <div className="space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Conversation
              </h3>
              <div className="space-y-2.5">
                {selectedTicket.messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={cn(
                      "rounded-xl border p-3.5 text-sm leading-relaxed",
                      msg.isStaff
                        ? "ml-4 border-primary/25 bg-primary/[0.05]"
                        : "mr-4 border-border bg-surface/40",
                    )}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                      <span
                        className={cn(
                          "font-semibold",
                          msg.isStaff ? "text-primary" : "text-foreground",
                        )}
                      >
                        {msg.senderName}
                      </span>
                      <span className="tabular-nums">
                        {new Date(msg.timestamp).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                    <p className="mt-1.5 text-foreground">{msg.content}</p>
                  </div>
                ))}
              </div>

              <form onSubmit={handleSendReply} className="space-y-2.5 pt-1">
                <textarea
                  rows={3}
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Write a reply to the member..."
                  className="w-full resize-none rounded-xl border border-border bg-input p-3 text-sm text-foreground placeholder:text-muted-foreground/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
                <div className="flex justify-end">
                  <Button
                    type="submit"
                    size="sm"
                    loading={ticketPending}
                    disabled={!replyText.trim()}
                  >
                    <Send className="h-3.5 w-3.5" aria-hidden />
                    Send reply
                  </Button>
                </div>
              </form>
            </div>

            {/* Internal Staff Notes */}
            <div className="space-y-3 border-t border-border pt-4">
              <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <Lock className="h-3.5 w-3.5" aria-hidden />
                <span>Internal notes</span>
              </div>

              {selectedTicket.internalNotes.length > 0 ? (
                <div className="space-y-2">
                  {selectedTicket.internalNotes.map((note) => (
                    <div
                      key={note.id}
                      className="rounded-xl border border-border bg-surface/50 px-3.5 py-2.5 text-[13px]"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                        <span className="font-semibold text-foreground">
                          {note.authorName}
                        </span>
                        <span className="tabular-nums">
                          {new Date(note.timestamp).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </div>
                      <p className="mt-1 text-foreground">{note.note}</p>
                    </div>
                  ))}
                </div>
              ) : null}

              <form onSubmit={handleAddNote} className="flex items-center gap-2">
                <Input
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  placeholder="Add an internal note..."
                />
                <Button
                  type="submit"
                  variant="secondary"
                  size="sm"
                  loading={ticketPending}
                  disabled={!noteText.trim()}
                >
                  Add
                </Button>
              </form>
            </div>
          </div>
        ) : null}
      </Drawer>
    </div>
  );
}
