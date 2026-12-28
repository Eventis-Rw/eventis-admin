"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  FileAudio,
  FileText,
  Film,
  Image as ImageIcon,
  Lock,
  Mic,
  Printer,
  ShieldCheck,
  Video,
} from "lucide-react";

import { loadChatEvidenceAction } from "@/app/(console)/eventis/chat/actions";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, SearchInput, Select } from "@/components/ui/input";
import { Table, Td, Th } from "@/components/ui/table";
import { fmtDateTime, fmtNumber, fullName } from "@/lib/format";
import { cn } from "@/lib/utils";
import type {
  AdminChatEvidence,
  AdminEvidenceAttachment,
  AdminEvidenceCall,
  AdminEvidenceMessage,
  ChatConversationSummary,
} from "@/types";

type EvidenceTab = "timeline" | "voice" | "calls" | "media" | "deleted";

type TimelineEntry =
  | { kind: "message"; at: string; data: AdminEvidenceMessage }
  | { kind: "call"; at: string; data: AdminEvidenceCall };

function formatLabel(raw: string | null | undefined): string {
  if (!raw) return "—";
  const lower = raw.toLowerCase().replace(/_/g, " ");
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDurationMs(ms: number | null): string {
  if (!ms || ms <= 0) return "";
  const totalSec = Math.round(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

function formatDurationSec(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds) || seconds < 0) return "—";
  if (seconds < 60) return `${seconds}s`;
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  if (mins < 60) return `${mins}m ${secs}s`;
  const hrs = Math.floor(mins / 60);
  return `${hrs}h ${mins % 60}m`;
}

function callTone(status: string): "success" | "danger" | "warning" | "neutral" {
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

function conversationTitleOf(conversation: ChatConversationSummary): string {
  if (conversation.type === "GROUP") {
    return conversation.title?.trim() || "Untitled group";
  }
  const names = conversation.participants.map((p) =>
    p.profile ? fullName({ ...p.profile, phone: "" }) : "Member",
  );
  return names.length ? names.join(" & ") : "Direct conversation";
}

function isAudioAttachment(att: AdminEvidenceAttachment): boolean {
  return att.mimeType.toLowerCase().startsWith("audio/");
}

function isImageAttachment(att: AdminEvidenceAttachment): boolean {
  return att.mimeType.toLowerCase().startsWith("image/");
}

function isVideoAttachment(att: AdminEvidenceAttachment): boolean {
  return att.mimeType.toLowerCase().startsWith("video/");
}

function filterEvidenceMessages(
  list: AdminEvidenceMessage[],
  senderFilter: string,
  needle: string,
): AdminEvidenceMessage[] {
  return list.filter((m) => {
    if (senderFilter !== "all" && m.sender.id !== senderFilter) return false;
    if (!needle) return true;
    return [
      m.content ?? "",
      m.sender.name,
      m.sender.email ?? "",
      m.sender.phone ?? "",
      ...m.attachments.map((a) => a.fileName),
    ]
      .join(" ")
      .toLowerCase()
      .includes(needle);
  });
}

export function ChatEvidenceWorkspace({
  conversation,
  canAccessEvidence,
  initialCaseRef = "",
  initialReason = "",
  highlightedMessageId = null,
}: {
  conversation: ChatConversationSummary;
  canAccessEvidence: boolean;
  initialCaseRef?: string;
  initialReason?: string;
  highlightedMessageId?: string | null;
}) {
  const [caseReference, setCaseReference] = useState(initialCaseRef);
  const [reason, setReason] = useState(initialReason);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [includeDeleted, setIncludeDeleted] = useState(true);

  const [evidence, setEvidence] = useState<AdminChatEvidence | null>(null);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const [exporting, setExporting] = useState<"json" | "pdf" | null>(null);
  const [copiedHash, setCopiedHash] = useState(false);

  const [tab, setTab] = useState<EvidenceTab>("timeline");
  const [search, setSearch] = useState("");
  const [senderFilter, setSenderFilter] = useState("all");
  const [revealedImages, setRevealedImages] = useState<Record<string, boolean>>({});

  const title = conversationTitleOf(conversation);

  function buildAttachmentUrl(
    attachmentId: string,
    disposition: "inline" | "attachment",
  ): string {
    const params = new URLSearchParams({
      caseReference: evidence?.caseReference ?? caseReference.trim(),
      reason: evidence?.reason ?? reason.trim(),
      disposition,
    });
    return `/api/eventis/chat/attachments/${encodeURIComponent(attachmentId)}?${params.toString()}`;
  }

  function handleUnlock(e: React.FormEvent) {
    e.preventDefault();
    if (!canAccessEvidence || pending) return;
    setError("");
    const fromIso = fromDate ? new Date(`${fromDate}T00:00:00.000Z`).toISOString() : undefined;
    const toIso = toDate ? new Date(`${toDate}T23:59:59.999Z`).toISOString() : undefined;

    startTransition(async () => {
      const res = await loadChatEvidenceAction(conversation.id, {
        caseReference,
        reason,
        mode: "inspect",
        includeDeleted,
        limit: 1000,
        ...(fromIso ? { from: fromIso } : {}),
        ...(toIso ? { to: toIso } : {}),
      });
      if (!res.ok) {
        setError(res.message);
        return;
      }
      setEvidence(res.data);
      setRevealedImages({});
    });
  }

  async function handleExportJson() {
    if (!evidence || exporting) return;
    setExporting("json");
    setError("");
    const res = await loadChatEvidenceAction(conversation.id, {
      caseReference: evidence.caseReference,
      reason: evidence.reason,
      mode: "export_json",
      includeDeleted,
      limit: 2000,
    });
    setExporting(null);
    const payload = res.ok ? res.data : evidence;
    if (!res.ok) setError(res.message);

    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const safeCase = evidence.caseReference.replace(/[^a-zA-Z0-9_-]+/g, "-");
    const a = document.createElement("a");
    a.href = url;
    a.download = `eventis-chat-evidence-${safeCase}-${conversation.id.slice(0, 8)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  async function handlePrintPdf() {
    if (!evidence || exporting) return;
    setExporting("pdf");
    setError("");
    await loadChatEvidenceAction(conversation.id, {
      caseReference: evidence.caseReference,
      reason: evidence.reason,
      mode: "export_pdf",
      includeDeleted,
      limit: 1000,
    });
    setExporting(null);
    window.print();
  }

  async function copyIntegrityHash() {
    if (!evidence) return;
    try {
      await navigator.clipboard.writeText(evidence.integrity.sha256);
      setCopiedHash(true);
      window.setTimeout(() => setCopiedHash(false), 1800);
    } catch {
      // Ignore clipboard failures in restricted contexts
    }
  }

  const needle = search.trim().toLowerCase();

  const timeline = useMemo<TimelineEntry[]>(() => {
    if (!evidence) return [];
    const items: TimelineEntry[] = [
      ...evidence.messages.map((m) => ({
        kind: "message" as const,
        at: m.createdAt,
        data: m,
      })),
      ...evidence.calls.map((c) => ({
        kind: "call" as const,
        at: c.startedAt,
        data: c,
      })),
    ];
    items.sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());
    return items;
  }, [evidence]);

  const voiceMessages = useMemo(
    () =>
      (evidence?.messages ?? []).filter(
        (m) =>
          m.type === "AUDIO" ||
          m.type === "VOICE" ||
          m.attachments.some(isAudioAttachment),
      ),
    [evidence],
  );

  const mediaMessages = useMemo(
    () =>
      (evidence?.messages ?? []).filter((m) =>
        m.attachments.some((att) => !isAudioAttachment(att)),
      ),
    [evidence],
  );

  const deletedMessages = useMemo(
    () => (evidence?.messages ?? []).filter((m) => m.deletedAt !== null),
    [evidence],
  );

  const filteredTimeline = useMemo(() => {
    return timeline.filter((entry) => {
      if (senderFilter !== "all") {
        const actorId =
          entry.kind === "message" ? entry.data.sender.id : entry.data.caller.id;
        if (actorId !== senderFilter) return false;
      }
      if (!needle) return true;
      if (entry.kind === "message") {
        const m = entry.data;
        return [
          m.content ?? "",
          m.sender.name,
          m.sender.email ?? "",
          m.sender.phone ?? "",
          m.poll?.question ?? "",
          m.list?.title ?? "",
          ...m.attachments.map((a) => a.fileName),
        ]
          .join(" ")
          .toLowerCase()
          .includes(needle);
      }
      const c = entry.data;
      return [c.caller.name, c.caller.phone ?? "", c.type, c.status]
        .join(" ")
        .toLowerCase()
        .includes(needle);
    });
  }, [timeline, senderFilter, needle]);

  const filteredVoice = useMemo(
    () => filterEvidenceMessages(voiceMessages, senderFilter, needle),
    [voiceMessages, senderFilter, needle],
  );
  const filteredMedia = useMemo(
    () => filterEvidenceMessages(mediaMessages, senderFilter, needle),
    [mediaMessages, senderFilter, needle],
  );
  const filteredDeleted = useMemo(
    () => filterEvidenceMessages(deletedMessages, senderFilter, needle),
    [deletedMessages, senderFilter, needle],
  );

  const filteredCalls = useMemo(() => {
    return (evidence?.calls ?? []).filter((c) => {
      if (senderFilter !== "all" && c.caller.id !== senderFilter) return false;
      if (!needle) return true;
      return [c.caller.name, c.caller.phone ?? "", c.caller.email ?? "", c.type, c.status]
        .join(" ")
        .toLowerCase()
        .includes(needle);
    });
  }, [evidence, senderFilter, needle]);

  return (
    <div className="space-y-6 print:space-y-4 print:bg-white print:text-black">
      {/* Top Breadcrumb & Title */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-4 print:border-neutral-300">
        <div className="space-y-1.5">
          <Link
            href="/eventis/chat"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground print:hidden"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> Back to Chats
          </Link>
          <h1 className="text-2xl font-bold tracking-tight text-foreground print:text-black">
            {title}
          </h1>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-foreground print:text-neutral-600">
            <span>
              {conversation.type === "GROUP"
                ? conversation.isPublic
                  ? "Public group"
                  : "Private group"
                : "Direct conversation"}
            </span>
            <span aria-hidden>·</span>
            <span>Status: {formatLabel(conversation.status)}</span>
            <span aria-hidden>·</span>
            <span>Created {fmtDateTime(conversation.createdAt)}</span>
            <span aria-hidden>·</span>
            <span className="font-mono text-[11px]">ID: {conversation.id}</span>
          </div>
        </div>

        {evidence ? (
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <Button
              size="sm"
              variant="secondary"
              loading={exporting === "json"}
              disabled={exporting !== null}
              onClick={handleExportJson}
            >
              <Download className="h-3.5 w-3.5" />
              Export JSON
            </Button>
            <Button
              size="sm"
              variant="secondary"
              loading={exporting === "pdf"}
              disabled={exporting !== null}
              onClick={handlePrintPdf}
            >
              <Printer className="h-3.5 w-3.5" />
              Print / Save PDF
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setEvidence(null);
                setError("");
              }}
            >
              <Lock className="h-3.5 w-3.5" />
              Lock
            </Button>
          </div>
        ) : null}
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive-soft px-4 py-3 text-xs font-medium text-destructive print:hidden"
        >
          {error}
        </div>
      ) : null}

      {/* Step 1: Break-Glass Audit Gate */}
      {!evidence ? (
        <Card className="mx-auto max-w-2xl p-6">
          <div className="flex items-start gap-3 border-b border-border pb-4">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-surface text-primary">
              <ShieldCheck className="h-4 w-4" aria-hidden />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-bold text-foreground">
                Audited evidence access
              </h2>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Private messages, voice notes, media attachments, and call detail records are
                protected by audit logging. Enter a case reference and justification to unlock
                this conversation for investigation or regulatory disclosure.
              </p>
            </div>
          </div>

          {!canAccessEvidence ? (
            <p className="mt-4 text-xs text-muted-foreground">
              Your account does not have the <code>chat:moderation:manage</code> permission
              required to inspect private transcripts.
            </p>
          ) : (
            <form onSubmit={handleUnlock} className="mt-5 space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="evidence-case-ref"
                  className="block text-xs font-semibold text-foreground"
                >
                  Case or report reference *
                </label>
                <Input
                  id="evidence-case-ref"
                  value={caseReference}
                  onChange={(e) => setCaseReference(e.target.value)}
                  placeholder="e.g. RIB-2026-041 or REPORT-8F3A2B"
                  maxLength={120}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="evidence-reason"
                  className="block text-xs font-semibold text-foreground"
                >
                  Justification / legal basis *
                </label>
                <textarea
                  id="evidence-reason"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  rows={3}
                  placeholder="e.g. Reviewing harassment report #142 or preparing official regulatory proof..."
                  maxLength={500}
                  required
                  className="w-full rounded-lg border border-border bg-input px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-primary focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="evidence-from"
                    className="block text-xs font-medium text-muted-foreground"
                  >
                    From date (optional)
                  </label>
                  <Input
                    id="evidence-from"
                    type="date"
                    value={fromDate}
                    onChange={(e) => setFromDate(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="evidence-to"
                    className="block text-xs font-medium text-muted-foreground"
                  >
                    To date (optional)
                  </label>
                  <Input
                    id="evidence-to"
                    type="date"
                    value={toDate}
                    onChange={(e) => setToDate(e.target.value)}
                  />
                </div>
              </div>

              <label className="flex items-center gap-2.5 text-xs text-foreground">
                <input
                  type="checkbox"
                  checked={includeDeleted}
                  onChange={(e) => setIncludeDeleted(e.target.checked)}
                  className="h-4 w-4 rounded border-border accent-primary"
                />
                <span>Include messages soft-deleted by users</span>
              </label>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                <p className="text-[11px] text-muted-foreground">
                  Every transcript view, voice note playback, and export is permanently logged.
                </p>
                <Button
                  type="submit"
                  size="sm"
                  loading={pending}
                  disabled={caseReference.trim().length < 2 || reason.trim().length < 3}
                >
                  Unlock audited transcript
                </Button>
              </div>
            </form>
          )}
        </Card>
      ) : (
        /* Step 2: Unlocked Compliance Evidence Workspace */
        <div className="space-y-6 print:space-y-5">
          {/* Official Chain-of-Custody Banner */}
          <Card className="p-4 sm:p-5 print:border-neutral-300 print:shadow-none">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <dl className="grid flex-1 gap-x-6 gap-y-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <dt className="text-muted-foreground print:text-neutral-600">
                    Case reference
                  </dt>
                  <dd className="mt-0.5 font-bold text-foreground print:text-black">
                    {evidence.caseReference}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground print:text-neutral-600">
                    Inspected by
                  </dt>
                  <dd className="mt-0.5 font-medium text-foreground print:text-black">
                    {evidence.auditedBy.name}
                    {evidence.auditedBy.email ? (
                      <span className="block text-[11px] text-muted-foreground">
                        {evidence.auditedBy.email}
                      </span>
                    ) : null}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground print:text-neutral-600">
                    Generated at
                  </dt>
                  <dd className="mt-0.5 font-medium text-foreground print:text-black">
                    {fmtDateTime(evidence.generatedAt)}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground print:text-neutral-600">
                    Evidence contents
                  </dt>
                  <dd className="mt-0.5 font-medium text-foreground tabular-nums print:text-black">
                    {fmtNumber(evidence.summary.returnedMessages)} messages ·{" "}
                    {fmtNumber(evidence.summary.voiceNotes)} voice notes ·{" "}
                    {fmtNumber(evidence.summary.calls)} calls
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-muted-foreground print:text-neutral-600">
                    Justification
                  </dt>
                  <dd className="mt-0.5 text-foreground print:text-black">
                    {evidence.reason}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-muted-foreground print:text-neutral-600">
                    Integrity fingerprint ({evidence.integrity.algorithm})
                  </dt>
                  <dd className="mt-0.5 flex items-center gap-2">
                    <code className="break-all font-mono text-[11px] text-foreground print:text-black">
                      {evidence.integrity.sha256}
                    </code>
                    <button
                      type="button"
                      onClick={copyIntegrityHash}
                      title="Copy SHA-256 hash"
                      className="shrink-0 rounded p-1 text-muted-foreground hover:bg-surface hover:text-foreground print:hidden"
                    >
                      {copiedHash ? (
                        <Check className="h-3.5 w-3.5 text-success" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </dd>
                </div>
              </dl>
            </div>
            {evidence.summary.truncated ? (
              <p className="mt-3 border-t border-border pt-2.5 text-xs text-warning">
                Showing the first {fmtNumber(evidence.summary.returnedMessages)} of{" "}
                {fmtNumber(evidence.summary.totalMessages)} messages in range. Use the date
                filter or Export JSON for larger slices.
              </p>
            ) : null}
          </Card>

          {/* Verified Participants Identity Table */}
          <Card className="print:border-neutral-300 print:shadow-none">
            <div className="border-b border-border px-4 py-3 sm:px-5">
              <h2 className="text-sm font-bold text-foreground print:text-black">
                Verified participants ({evidence.participants.length})
              </h2>
            </div>
            <Table>
              <thead>
                <tr>
                  <Th>Participant</Th>
                  <Th>Phone</Th>
                  <Th>Email</Th>
                  <Th>Role</Th>
                  <Th>Joined</Th>
                  <Th>User ID</Th>
                </tr>
              </thead>
              <tbody>
                {evidence.participants.map((p) => (
                  <tr key={p.userId}>
                    <Td>
                      <div className="flex items-center gap-2.5">
                        <Avatar
                          name={p.name}
                          src={p.avatarUrl}
                          className="h-7 w-7 text-[11px] print:hidden"
                        />
                        <div className="min-w-0">
                          <Link
                            href={`/eventis/users/${p.userId}`}
                            className="font-semibold text-foreground hover:text-primary hover:underline print:text-black"
                          >
                            {p.name}
                          </Link>
                          {p.username ? (
                            <span className="block text-xs text-muted-foreground">
                              @{p.username}
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </Td>
                    <Td className="whitespace-nowrap font-mono text-xs">
                      {p.phone || "—"}
                    </Td>
                    <Td className="max-w-[200px] truncate text-xs">{p.email || "—"}</Td>
                    <Td className="whitespace-nowrap text-xs text-muted-foreground">
                      {formatLabel(p.role)} · {formatLabel(p.participantStatus)}
                    </Td>
                    <Td className="whitespace-nowrap text-xs text-muted-foreground">
                      {fmtDateTime(p.joinedAt)}
                    </Td>
                    <Td className="font-mono text-[11px] text-muted-foreground">
                      {p.userId}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card>

          {/* Related Reports (if any) */}
          {evidence.reports.length > 0 ? (
            <Card className="print:border-neutral-300 print:shadow-none">
              <div className="border-b border-border px-4 py-3 sm:px-5">
                <h2 className="text-sm font-bold text-foreground print:text-black">
                  Filed reports on this conversation ({evidence.reports.length})
                </h2>
              </div>
              <div className="divide-y divide-border">
                {evidence.reports.map((r) => (
                  <div
                    key={r.id}
                    className="flex flex-wrap items-start justify-between gap-3 px-4 py-3 text-xs sm:px-5"
                  >
                    <div className="space-y-1">
                      <p className="font-semibold text-foreground print:text-black">
                        {r.reason}{" "}
                        {r.category ? (
                          <span className="font-normal text-muted-foreground">
                            · {formatLabel(r.category)}
                          </span>
                        ) : null}
                      </p>
                      {r.details ? (
                        <p className="text-muted-foreground">{r.details}</p>
                      ) : null}
                      <p className="text-[11px] text-muted-foreground">
                        Reported by {r.reporterName} on {fmtDateTime(r.createdAt)}
                        {r.messageId ? ` · Message ${r.messageId.slice(0, 8)}` : ""}
                      </p>
                    </div>
                    <Badge tone="neutral">{formatLabel(r.status)}</Badge>
                  </div>
                ))}
              </div>
            </Card>
          ) : null}

          {/* Main Evidence Timeline, Voice Notes, Calls, Media & Deleted */}
          <Card className="print:border-neutral-300 print:shadow-none">
            <div className="flex items-center justify-between gap-4 border-b border-border px-4 sm:px-5 print:hidden">
              <div
                role="tablist"
                aria-label="Evidence sections"
                className="flex items-center gap-5 overflow-x-auto"
              >
                {(
                  [
                    { id: "timeline", label: "All timeline", count: timeline.length },
                    { id: "voice", label: "Voice notes", count: voiceMessages.length },
                    {
                      id: "calls",
                      label: "Voice & video calls",
                      count: evidence.calls.length,
                    },
                    { id: "media", label: "Media & files", count: mediaMessages.length },
                    {
                      id: "deleted",
                      label: "Deleted messages",
                      count: deletedMessages.length,
                    },
                  ] as const
                ).map((item) => {
                  const active = tab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setTab(item.id)}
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
                          active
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

            {/* Filter Bar */}
            <div className="flex flex-wrap items-center gap-2.5 border-b border-border bg-surface/25 px-4 py-3 sm:px-5 print:hidden">
              <div className="min-w-[220px] flex-1 sm:max-w-sm">
                <SearchInput
                  aria-label="Search transcript"
                  placeholder="Search message text, filenames, or sender…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <Select
                aria-label="Filter by participant"
                value={senderFilter}
                onChange={(e) => setSenderFilter(e.target.value)}
                className="w-auto min-w-[180px]"
              >
                <option value="all">All participants</option>
                {evidence.participants.map((p) => (
                  <option key={p.userId} value={p.userId}>
                    {p.name}
                  </option>
                ))}
              </Select>
              {search.trim() || senderFilter !== "all" ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setSenderFilter("all");
                  }}
                  className="text-xs font-medium text-muted-foreground hover:text-foreground"
                >
                  Clear filters
                </button>
              ) : null}
            </div>

            {/* Tab: All Timeline */}
            {tab === "timeline" ? (
              filteredTimeline.length === 0 ? (
                <EmptyEvidenceState label="No messages or calls match these filters." />
              ) : (
                <div className="divide-y divide-border">
                  {filteredTimeline.map((entry) =>
                    entry.kind === "message" ? (
                      <EvidenceMessageRow
                        key={`m-${entry.data.id}`}
                        message={entry.data}
                        highlighted={entry.data.id === highlightedMessageId}
                        buildAttachmentUrl={buildAttachmentUrl}
                        revealedImages={revealedImages}
                        onRevealImage={(id) =>
                          setRevealedImages((prev) => ({ ...prev, [id]: true }))
                        }
                      />
                    ) : (
                      <EvidenceCallRow key={`c-${entry.data.id}`} call={entry.data} />
                    ),
                  )}
                </div>
              )
            ) : null}

            {/* Tab: Voice Notes */}
            {tab === "voice" ? (
              filteredVoice.length === 0 ? (
                <EmptyEvidenceState label="No voice notes found in this conversation." />
              ) : (
                <div className="divide-y divide-border">
                  {filteredVoice.map((message) => (
                    <EvidenceMessageRow
                      key={message.id}
                      message={message}
                      highlighted={message.id === highlightedMessageId}
                      buildAttachmentUrl={buildAttachmentUrl}
                      revealedImages={revealedImages}
                      onRevealImage={(id) =>
                        setRevealedImages((prev) => ({ ...prev, [id]: true }))
                      }
                    />
                  ))}
                </div>
              )
            ) : null}

            {/* Tab: Voice & Video Calls (CDRs) */}
            {tab === "calls" ? (
              <div>
                <div className="border-b border-border bg-surface/20 px-4 py-2.5 text-xs text-muted-foreground sm:px-5">
                  Call Detail Records (caller, type, timestamps, status, and duration) are
                  preserved. Live WebRTC/LiveKit call audio and video streams are not recorded.
                </div>
                {filteredCalls.length === 0 ? (
                  <EmptyEvidenceState label="No voice or video calls recorded in this conversation." />
                ) : (
                  <Table>
                    <thead>
                      <tr>
                        <Th>Caller</Th>
                        <Th>Contact</Th>
                        <Th>Type</Th>
                        <Th>Status</Th>
                        <Th>Started</Th>
                        <Th>Ended</Th>
                        <Th className="text-right">Duration</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredCalls.map((call) => (
                        <tr key={call.id}>
                          <Td className="font-semibold text-foreground">
                            <Link
                              href={`/eventis/users/${call.caller.id}`}
                              className="hover:text-primary hover:underline"
                            >
                              {call.caller.name}
                            </Link>
                          </Td>
                          <Td className="text-xs text-muted-foreground">
                            {call.caller.phone || call.caller.email || "—"}
                          </Td>
                          <Td className="whitespace-nowrap">
                            <span className="inline-flex items-center gap-1.5 text-xs font-medium">
                              {call.type === "VIDEO" ? (
                                <Video className="h-3.5 w-3.5 text-muted-foreground" />
                              ) : (
                                <Mic className="h-3.5 w-3.5 text-muted-foreground" />
                              )}
                              {call.type === "VIDEO" ? "Video call" : "Voice call"}
                            </span>
                          </Td>
                          <Td>
                            <Badge tone={callTone(call.status)} dot>
                              {formatLabel(call.status)}
                            </Badge>
                          </Td>
                          <Td className="whitespace-nowrap text-xs text-muted-foreground">
                            {fmtDateTime(call.startedAt)}
                          </Td>
                          <Td className="whitespace-nowrap text-xs text-muted-foreground">
                            {call.endedAt ? fmtDateTime(call.endedAt) : "—"}
                          </Td>
                          <Td className="whitespace-nowrap text-right text-xs font-medium tabular-nums">
                            {formatDurationSec(call.durationSeconds)}
                          </Td>
                        </tr>
                      ))}
                    </tbody>
                  </Table>
                )}
              </div>
            ) : null}

            {/* Tab: Media & Files */}
            {tab === "media" ? (
              filteredMedia.length === 0 ? (
                <EmptyEvidenceState label="No images, videos, or documents found." />
              ) : (
                <div className="divide-y divide-border">
                  {filteredMedia.map((message) => (
                    <EvidenceMessageRow
                      key={message.id}
                      message={message}
                      highlighted={message.id === highlightedMessageId}
                      buildAttachmentUrl={buildAttachmentUrl}
                      revealedImages={revealedImages}
                      onRevealImage={(id) =>
                        setRevealedImages((prev) => ({ ...prev, [id]: true }))
                      }
                    />
                  ))}
                </div>
              )
            ) : null}

            {/* Tab: Deleted Messages */}
            {tab === "deleted" ? (
              filteredDeleted.length === 0 ? (
                <EmptyEvidenceState label="No soft-deleted messages in this conversation." />
              ) : (
                <div className="divide-y divide-border">
                  {filteredDeleted.map((message) => (
                    <EvidenceMessageRow
                      key={message.id}
                      message={message}
                      highlighted={message.id === highlightedMessageId}
                      buildAttachmentUrl={buildAttachmentUrl}
                      revealedImages={revealedImages}
                      onRevealImage={(id) =>
                        setRevealedImages((prev) => ({ ...prev, [id]: true }))
                      }
                    />
                  ))}
                </div>
              )
            ) : null}
          </Card>
        </div>
      )}
    </div>
  );
}

function EmptyEvidenceState({ label }: { label: string }) {
  return (
    <div className="px-6 py-12 text-center text-xs text-muted-foreground">{label}</div>
  );
}

function EvidenceCallRow({ call }: { call: AdminEvidenceCall }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 bg-surface/20 px-4 py-3 text-xs sm:px-5">
      <div className="flex items-center gap-3">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-surface text-muted-foreground">
          {call.type === "VIDEO" ? (
            <Video className="h-4 w-4" aria-hidden />
          ) : (
            <Mic className="h-4 w-4" aria-hidden />
          )}
        </div>
        <div>
          <p className="font-semibold text-foreground print:text-black">
            {call.type === "VIDEO" ? "Video call" : "Voice call"} started by{" "}
            {call.caller.name}
          </p>
          <p className="text-[11px] text-muted-foreground">
            {call.caller.phone || call.caller.email || call.caller.id.slice(0, 8)} ·{" "}
            {fmtDateTime(call.startedAt)}
            {call.durationSeconds !== null
              ? ` · Duration ${formatDurationSec(call.durationSeconds)}`
              : ""}
          </p>
        </div>
      </div>
      <Badge tone={callTone(call.status)} dot>
        {formatLabel(call.status)}
      </Badge>
    </div>
  );
}

function EvidenceMessageRow({
  message,
  highlighted,
  buildAttachmentUrl,
  revealedImages,
  onRevealImage,
}: {
  message: AdminEvidenceMessage;
  highlighted: boolean;
  buildAttachmentUrl: (id: string, disposition: "inline" | "attachment") => string;
  revealedImages: Record<string, boolean>;
  onRevealImage: (id: string) => void;
}) {
  return (
    <article
      className={cn(
        "space-y-2.5 px-4 py-4 sm:px-5",
        highlighted && "border-l-2 border-l-warning bg-warning-soft/20",
        message.deletedAt && "bg-destructive-soft/10",
      )}
    >
      {/* Message Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Link
            href={`/eventis/users/${message.sender.id}`}
            className="font-bold text-foreground hover:text-primary hover:underline print:text-black"
          >
            {message.sender.name}
          </Link>
          <span className="text-muted-foreground">
            {message.sender.phone || message.sender.email || message.sender.id.slice(0, 8)}
          </span>
          {message.deletedAt ? (
            <Badge tone="danger">Deleted {fmtDateTime(message.deletedAt)}</Badge>
          ) : null}
          {message.editedAt ? <Badge tone="neutral">Edited</Badge> : null}
          {message.forwardedFromId ? <Badge tone="neutral">Forwarded</Badge> : null}
          {message.reportCount > 0 ? (
            <Badge tone="warning">
              Reported ({message.reportCount})
            </Badge>
          ) : null}
          {highlighted ? <Badge tone="warning">Reported message</Badge> : null}
        </div>
        <div className="flex items-center gap-2 text-[11px] text-muted-foreground tabular-nums">
          <span>{fmtDateTime(message.createdAt)}</span>
          <span className="font-mono text-[10px]">#{message.id.slice(0, 8)}</span>
        </div>
      </div>

      {/* Reply Context */}
      {message.replyTo ? (
        <div className="rounded-md border-l-2 border-border bg-surface/40 px-3 py-1.5 text-xs text-muted-foreground">
          Replying to{" "}
          <span className="font-medium text-foreground/80">
            {message.replyTo.content?.slice(0, 120) || `[${formatLabel(message.replyTo.type)}]`}
          </span>
        </div>
      ) : null}

      {/* Message Text Body */}
      {message.content ? (
        <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground print:text-black">
          {message.content}
        </p>
      ) : null}

      {/* Poll Summary */}
      {message.poll ? (
        <div className="rounded-lg border border-border bg-surface/40 p-3 text-xs">
          <p className="font-semibold text-foreground">Poll: {message.poll.question}</p>
          <p className="mt-1 text-muted-foreground">
            {message.poll.options.map((o) => `${o.text} (${o.votes})`).join(" · ")} —{" "}
            {fmtNumber(message.poll.totalVotes)} total votes
          </p>
        </div>
      ) : null}

      {/* Contribution List Summary */}
      {message.list ? (
        <div className="rounded-lg border border-border bg-surface/40 p-3 text-xs">
          <p className="font-semibold text-foreground">
            Contribution list: {message.list.title}
          </p>
          <p className="mt-1 text-muted-foreground">
            {message.list.paidEntries}/{message.list.totalEntries} paid ·{" "}
            {fmtNumber(message.list.totalCollected)} {message.list.currency}
            {message.list.targetAmount
              ? ` of ${fmtNumber(message.list.targetAmount)} ${message.list.currency}`
              : ""}
          </p>
        </div>
      ) : null}

      {/* Attachments (Voice Notes, Images, Videos, Files) */}
      {message.attachments.length > 0 ? (
        <div className="space-y-2.5 pt-1">
          {message.attachments.map((att) => {
            const audio = isAudioAttachment(att);
            const image = isImageAttachment(att);
            const video = isVideoAttachment(att);
            const inlineUrl = buildAttachmentUrl(att.id, "inline");
            const downloadUrl = buildAttachmentUrl(att.id, "attachment");
            const duration = formatDurationMs(att.durationMs);

            if (audio) {
              return (
                <div
                  key={att.id}
                  className="max-w-lg space-y-2 rounded-xl border border-border bg-surface/40 p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
                      <FileAudio className="h-3.5 w-3.5 text-primary" aria-hidden />
                      Voice note {duration ? `(${duration})` : ""}
                    </span>
                    <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                      <span>{formatBytes(att.sizeBytes)}</span>
                      <a
                        href={downloadUrl}
                        download={att.fileName}
                        className="inline-flex items-center gap-1 font-semibold text-primary hover:underline print:hidden"
                      >
                        <Download className="h-3 w-3" /> Download
                      </a>
                    </div>
                  </div>
                  <audio
                    controls
                    preload="none"
                    src={inlineUrl}
                    className="h-9 w-full print:hidden"
                  />
                  <p className="font-mono text-[10px] text-muted-foreground">
                    {att.fileName} · {att.mimeType} · ID {att.id}
                  </p>
                </div>
              );
            }

            if (image) {
              const revealed = Boolean(revealedImages[att.id]);
              return (
                <div
                  key={att.id}
                  className="max-w-md space-y-2 rounded-xl border border-border bg-surface/40 p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                      <ImageIcon className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
                      <span className="max-w-[200px] truncate">{att.fileName}</span>
                    </span>
                    <div className="flex items-center gap-2.5 text-[11px] text-muted-foreground print:hidden">
                      <span>{formatBytes(att.sizeBytes)}</span>
                      {!revealed ? (
                        <button
                          type="button"
                          onClick={() => onRevealImage(att.id)}
                          className="font-semibold text-foreground hover:text-primary hover:underline"
                        >
                          Preview
                        </button>
                      ) : null}
                      <a
                        href={downloadUrl}
                        download={att.fileName}
                        className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                      >
                        <Download className="h-3 w-3" /> Download
                      </a>
                    </div>
                  </div>
                  {revealed ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={inlineUrl}
                      alt={att.fileName}
                      className="max-h-72 rounded-lg border border-border object-contain"
                    />
                  ) : null}
                </div>
              );
            }

            if (video) {
              return (
                <div
                  key={att.id}
                  className="max-w-lg space-y-2 rounded-xl border border-border bg-surface/40 p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                      <Film className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
                      <span className="max-w-[220px] truncate">{att.fileName}</span>
                    </span>
                    <div className="flex items-center gap-2 text-[11px] text-muted-foreground print:hidden">
                      <span>{formatBytes(att.sizeBytes)}</span>
                      <a
                        href={downloadUrl}
                        download={att.fileName}
                        className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                      >
                        <Download className="h-3 w-3" /> Download
                      </a>
                    </div>
                  </div>
                  <video
                    controls
                    preload="none"
                    src={inlineUrl}
                    className="max-h-72 w-full rounded-lg border border-border print:hidden"
                  />
                </div>
              );
            }

            return (
              <div
                key={att.id}
                className="flex max-w-lg flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface/40 px-3 py-2.5 text-xs"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <FileText className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                  <div className="min-w-0">
                    <p className="truncate font-medium text-foreground">{att.fileName}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {att.mimeType} · {formatBytes(att.sizeBytes)}
                    </p>
                  </div>
                </div>
                <a
                  href={downloadUrl}
                  download={att.fileName}
                  className="inline-flex shrink-0 items-center gap-1 font-semibold text-primary hover:underline print:hidden"
                >
                  <Download className="h-3.5 w-3.5" /> Download
                </a>
              </div>
            );
          })}
        </div>
      ) : null}
    </article>
  );
}
