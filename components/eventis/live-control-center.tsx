"use client";

import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, Mic, RefreshCw, Video, X } from "lucide-react";

import { PAGE_SIZE, Pagination } from "@/components/shared/pagination";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, SearchInput, Select } from "@/components/ui/input";
import { Dialog, Drawer } from "@/components/ui/overlay";
import { Table, Td, Th } from "@/components/ui/table";
import {
  fetchLiveRoomDetailsAction,
  forceEndLiveRoomAction,
  moderateLiveParticipantAction,
  updateLiveFeatureFlagsAction,
  updateLiveRoomSettingsAction,
} from "@/lib/eventis/platform-actions";
import type {
  AdminLiveParticipant,
  AdminLiveRoomDetails,
  AdminLiveRoomsPayload,
} from "@/lib/eventis/platform-data";
import { fmtDateTime, fmtNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

type LiveTab = "broadcasts" | "calls";

function Switch({
  checked,
  disabled,
  onChange,
  ariaLabel,
  label,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
  ariaLabel?: string;
  label?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel ?? label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="inline-flex shrink-0 items-center gap-2 text-xs font-medium text-foreground disabled:opacity-55"
    >
      <span
        className={cn(
          "relative inline-flex h-5 w-9 items-center rounded-full border transition-colors",
          checked ? "border-primary bg-primary" : "border-border bg-surface",
        )}
      >
        <span
          className={cn(
            "inline-block h-3.5 w-3.5 rounded-full transition-transform",
            checked
              ? "translate-x-[18px] bg-primary-foreground"
              : "translate-x-[2px] bg-muted-foreground/70",
          )}
        />
      </span>
      {label ? <span>{label}</span> : null}
    </button>
  );
}

export function LiveControlCenter({
  data,
  canManageSettings,
  canManageRooms,
}: {
  data: AdminLiveRoomsPayload;
  canManageSettings: boolean;
  canManageRooms: boolean;
}) {
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const [pending, startTransition] = useTransition();

  const [liveEnabled, setLiveEnabled] = useState(data.config.liveEnabled);
  const [tab, setTab] = useState<LiveTab>("broadcasts");
  const [query, setQuery] = useState("");
  const [modeFilter, setModeFilter] = useState<"all" | "video" | "voice">("all");
  const [page, setPage] = useState(1);

  const [notice, setNotice] = useState<{ ok: boolean; message: string } | null>(null);
  const [inspectingId, setInspectingId] = useState<string | null>(null);
  const [endingTarget, setEndingTarget] = useState<{
    id: string;
    label: string;
    kind: "broadcast" | "call";
  } | null>(null);
  const [endReason, setEndReason] = useState("");

  const totalViewers = useMemo(
    () => data.liveRooms.reduce((sum, r) => sum + r.viewers, 0),
    [data.liveRooms],
  );

  const needle = query.trim().toLowerCase();

  const filteredBroadcasts = useMemo(
    () =>
      data.liveRooms.filter((room) => {
        if (modeFilter !== "all" && room.mode !== modeFilter) return false;
        if (!needle) return true;
        return [room.title, room.host.name, room.id].some((v) =>
          v?.toLowerCase().includes(needle),
        );
      }),
    [data.liveRooms, modeFilter, needle],
  );

  const filteredCalls = useMemo(
    () =>
      data.activeGroupCallRooms.filter((call) => {
        if (modeFilter !== "all" && call.mode !== modeFilter) return false;
        if (!needle) return true;
        return call.roomName.toLowerCase().includes(needle);
      }),
    [data.activeGroupCallRooms, modeFilter, needle],
  );

  const rawTabCount =
    tab === "broadcasts" ? data.liveRooms.length : data.activeGroupCallRooms.length;
  const activeCount =
    tab === "broadcasts" ? filteredBroadcasts.length : filteredCalls.length;
  const totalPages = Math.max(1, Math.ceil(activeCount / PAGE_SIZE));
  const current = Math.min(page, totalPages);
  const startIdx = (current - 1) * PAGE_SIZE;
  const hasFilters = Boolean(query.trim()) || modeFilter !== "all";

  function switchTab(next: LiveTab) {
    setTab(next);
    setPage(1);
  }

  function resetFilters() {
    setQuery("");
    setModeFilter("all");
    setPage(1);
  }

  function toggleLiveEnabled(nextValue: boolean) {
    if (!canManageSettings || pending) return;
    setLiveEnabled(nextValue);
    setNotice(null);
    startTransition(async () => {
      const res = await updateLiveFeatureFlagsAction({ liveEnabled: nextValue });
      setNotice(res);
      if (!res.ok) {
        setLiveEnabled(!nextValue);
      } else {
        router.refresh();
      }
    });
  }

  function confirmForceEnd() {
    if (!endingTarget || pending) return;
    const targetId = endingTarget.id;
    setNotice(null);
    startTransition(async () => {
      const res = await forceEndLiveRoomAction(
        targetId,
        endReason.trim() || "Ended by administrator",
      );
      setNotice(res);
      setEndingTarget(null);
      setEndReason("");
      if (inspectingId === targetId) setInspectingId(null);
      if (res.ok) router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      {/* Clean Header with Inline Telemetry + Live Master Switch */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Live rooms
          </h1>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
              <span
                className={cn(
                  "h-1.5 w-1.5 rounded-full",
                  data.configured ? "bg-success" : "bg-muted-foreground/60",
                )}
                aria-hidden
              />
              {data.configured ? "LiveKit connected" : "LiveKit not configured"}
            </span>
            <span aria-hidden>·</span>
            <span className="tabular-nums">
              {fmtNumber(data.liveRooms.length)} / {fmtNumber(data.capacity)} rooms
            </span>
            <span aria-hidden>·</span>
            <span className="tabular-nums">
              {fmtNumber(totalViewers)} {totalViewers === 1 ? "viewer" : "viewers"}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {canManageSettings ? (
            <div className="flex items-center gap-2 rounded-lg border border-border bg-surface/50 px-3 py-1.5">
              <Switch
                checked={liveEnabled}
                disabled={pending}
                onChange={toggleLiveEnabled}
                label={liveEnabled ? "Live enabled" : "Live paused"}
              />
            </div>
          ) : null}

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

      {/* Inline Feedback */}
      {notice ? (
        <div
          role="status"
          className={cn(
            "flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-xs font-medium",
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
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      {/* Full-Width Active Rooms Table */}
      <Card className="overflow-hidden">
        <div className="flex flex-col border-b border-border sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-1 px-4 pt-1">
            {(
              [
                {
                  id: "broadcasts" as const,
                  label: "Broadcasts",
                  count: data.liveRooms.length,
                },
                {
                  id: "calls" as const,
                  label: "Group calls",
                  count: data.activeGroupCallRooms.length,
                },
              ] as const
            ).map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => switchTab(item.id)}
                  className={cn(
                    "relative whitespace-nowrap px-3 py-3 text-xs font-semibold transition-colors",
                    active
                      ? "text-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <span>{item.label}</span>
                  <span className="ml-1.5 tabular-nums text-muted-foreground">
                    {fmtNumber(item.count)}
                  </span>
                  {active ? (
                    <span className="absolute inset-x-2 bottom-0 h-[2px] rounded-full bg-primary" />
                  ) : null}
                </button>
              );
            })}
          </div>

          {rawTabCount > 0 ? (
            <div className="flex flex-wrap items-center gap-2 border-t border-border/60 p-3 sm:border-t-0">
              <div className="w-full sm:w-56">
                <SearchInput
                  aria-label="Search live rooms"
                  placeholder="Filter by host, title, room…"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setPage(1);
                  }}
                />
              </div>
              <div className="w-full sm:w-32">
                <Select
                  aria-label="Filter by mode"
                  value={modeFilter}
                  onChange={(e) => {
                    setModeFilter(e.target.value as "all" | "video" | "voice");
                    setPage(1);
                  }}
                >
                  <option value="all">All modes</option>
                  <option value="video">Video</option>
                  <option value="voice">Voice</option>
                </Select>
              </div>
              {hasFilters ? (
                <Button size="sm" variant="ghost" onClick={resetFilters}>
                  <X className="h-3.5 w-3.5" />
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>

        {tab === "broadcasts" ? (
          filteredBroadcasts.length === 0 ? (
            <div className="px-6 py-16 text-center">
              <p className="text-sm font-medium text-foreground">
                {hasFilters ? "No broadcasts match your filter" : "No active broadcasts"}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {hasFilters
                  ? "Clear your search to view all active rooms."
                  : data.configured
                    ? "Active live streams started on mobile appear here with full host, viewer, and moderation controls."
                    : "Configure LiveKit on the API server to enable live rooms."}
              </p>
            </div>
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Broadcast</Th>
                  <Th>Host</Th>
                  <Th>Mode</Th>
                  <Th className="text-right">Watching</Th>
                  <Th>Chat</Th>
                  <Th>Started</Th>
                  <Th className="text-right">Action</Th>
                </tr>
              </thead>
              <tbody>
                {filteredBroadcasts
                  .slice(startIdx, startIdx + PAGE_SIZE)
                  .map((room) => (
                    <tr key={room.id}>
                      <Td>
                        <div className="flex items-center gap-2">
                          <span
                            className="h-1.5 w-1.5 shrink-0 rounded-full bg-success"
                            aria-hidden
                          />
                          <button
                            type="button"
                            onClick={() => setInspectingId(room.id)}
                            className="max-w-[230px] truncate text-left text-sm font-semibold text-foreground hover:text-primary"
                          >
                            {room.title}
                          </button>
                        </div>
                      </Td>
                      <Td>
                        <Link
                          href={`/eventis/users/${room.host.id}`}
                          className="inline-flex items-center gap-2 text-xs font-medium text-foreground hover:text-primary"
                        >
                          <Avatar
                            name={room.host.name}
                            src={room.host.avatar ?? null}
                            className="h-6 w-6 shrink-0"
                          />
                          <span className="max-w-[160px] truncate">
                            {room.host.name}
                          </span>
                        </Link>
                      </Td>
                      <Td className="whitespace-nowrap text-xs capitalize text-foreground">
                        {room.mode}
                      </Td>
                      <Td className="whitespace-nowrap text-right text-xs tabular-nums">
                        <span className="font-semibold text-foreground">
                          {fmtNumber(room.viewers)}
                        </span>
                        <span className="text-muted-foreground">
                          {" "}
                          ({fmtNumber(room.participants)} in room)
                        </span>
                      </Td>
                      <Td className="whitespace-nowrap text-xs text-muted-foreground">
                        {room.chatEnabled ? "Open" : "Muted"}
                      </Td>
                      <Td className="whitespace-nowrap text-xs tabular-nums text-muted-foreground">
                        {fmtDateTime(room.startedAt)}
                      </Td>
                      <Td className="whitespace-nowrap text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setInspectingId(room.id)}
                            className="inline-flex items-center rounded-lg border border-border bg-surface/65 px-2.5 py-1.5 text-xs font-semibold text-foreground transition-colors hover:border-primary/45 hover:text-primary"
                          >
                            Manage
                          </button>
                          {canManageRooms ? (
                            <button
                              type="button"
                              onClick={() =>
                                setEndingTarget({
                                  id: room.id,
                                  label: room.title,
                                  kind: "broadcast",
                                })
                              }
                              className="inline-flex items-center rounded-lg px-2 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-destructive-soft hover:text-destructive"
                            >
                              End
                            </button>
                          ) : null}
                        </div>
                      </Td>
                    </tr>
                  ))}
              </tbody>
            </Table>
          )
        ) : filteredCalls.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <p className="text-sm font-medium text-foreground">
              {hasFilters ? "No group calls match your filter" : "No active group calls"}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Ongoing group voice and video calls appear here in real time.
            </p>
          </div>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Room</Th>
                <Th>Mode</Th>
                <Th className="text-right">Participants</Th>
                <Th className="text-right">Action</Th>
              </tr>
            </thead>
            <tbody>
              {filteredCalls.slice(startIdx, startIdx + PAGE_SIZE).map((call) => (
                <tr key={call.roomName}>
                  <Td className="font-mono text-xs font-medium text-foreground">
                    {call.roomName}
                  </Td>
                  <Td className="whitespace-nowrap text-xs capitalize text-foreground">
                    {call.mode}
                  </Td>
                  <Td className="whitespace-nowrap text-right text-xs font-semibold tabular-nums text-foreground">
                    {fmtNumber(call.participants)}
                  </Td>
                  <Td className="whitespace-nowrap text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setInspectingId(call.roomName)}
                        className="inline-flex items-center rounded-lg border border-border bg-surface/65 px-2.5 py-1.5 text-xs font-semibold text-foreground transition-colors hover:border-primary/45 hover:text-primary"
                      >
                        View
                      </button>
                      {canManageRooms ? (
                        <button
                          type="button"
                          onClick={() =>
                            setEndingTarget({
                              id: call.roomName,
                              label: call.roomName,
                              kind: "call",
                            })
                          }
                          className="inline-flex items-center rounded-lg px-2 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-destructive-soft hover:text-destructive"
                        >
                          End
                        </button>
                      ) : null}
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}

        {activeCount > PAGE_SIZE ? (
          <Pagination page={current} total={activeCount} onPage={setPage} />
        ) : null}
      </Card>

      {/* Live Room Control Drawer (Who is live, who is watching, moderation) */}
      <LiveRoomInspectorDrawer
        key={inspectingId ?? "closed"}
        roomId={inspectingId}
        canManageRooms={canManageRooms}
        onClose={() => setInspectingId(null)}
        onRequestEnd={(target) => setEndingTarget(target)}
        onMutated={() => router.refresh()}
      />

      {/* Force-End Confirmation Modal */}
      <Dialog
        open={endingTarget !== null}
        onClose={() => {
          if (!pending) {
            setEndingTarget(null);
            setEndReason("");
          }
        }}
        title={
          endingTarget?.kind === "call" ? "End group call?" : "End live broadcast?"
        }
        description={endingTarget?.label}
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={pending}
              onClick={() => {
                setEndingTarget(null);
                setEndReason("");
              }}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              loading={pending}
              onClick={confirmForceEnd}
            >
              End now
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-xs leading-relaxed text-muted-foreground">
            Disconnects all participants immediately and records the action in the audit log.
          </p>
          <label className="block space-y-1.5 text-xs font-medium text-muted-foreground">
            <span>Reason (optional)</span>
            <Input
              value={endReason}
              onChange={(e) => setEndReason(e.target.value)}
              placeholder="Policy violation, stuck room, host request…"
              maxLength={500}
            />
          </label>
        </div>
      </Dialog>
    </div>
  );
}

function LiveRoomInspectorDrawer({
  roomId,
  canManageRooms,
  onClose,
  onRequestEnd,
  onMutated,
}: {
  roomId: string | null;
  canManageRooms: boolean;
  onClose: () => void;
  onRequestEnd: (target: { id: string; label: string; kind: "broadcast" | "call" }) => void;
  onMutated: () => void;
}) {
  const [details, setDetails] = useState<AdminLiveRoomDetails | null>(null);
  const [loading, setLoading] = useState(Boolean(roomId));
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);
  const [viewerSearch, setViewerSearch] = useState("");
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const loadDetails = useCallback(async (id: string) => {
    setLoading(true);
    setError("");
    const res = await fetchLiveRoomDetailsAction(id);
    setLoading(false);
    if (!res.ok || !res.data) {
      setError(res.message);
      return;
    }
    setDetails(res.data);
  }, []);

  useEffect(() => {
    if (!roomId) return;
    let cancelled = false;
    void fetchLiveRoomDetailsAction(roomId).then((res) => {
      if (cancelled) return;
      setLoading(false);
      if (!res.ok || !res.data) {
        setError(res.message);
        return;
      }
      setDetails(res.data);
    });
    return () => {
      cancelled = true;
    };
  }, [roomId]);

  const onStage = useMemo(
    () =>
      (details?.participants ?? []).filter(
        (p) => p.role === "host" || p.role === "cohost" || p.role === "caller",
      ),
    [details],
  );

  const viewers = useMemo(() => {
    const list = (details?.participants ?? []).filter((p) => p.role === "viewer");
    const q = viewerSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter((v) =>
      [v.name, v.email, v.phone].some((s) => s?.toLowerCase().includes(q)),
    );
  }, [details, viewerSearch]);

  const totalViewersCount = useMemo(
    () => (details?.participants ?? []).filter((p) => p.role === "viewer").length,
    [details],
  );

  async function handleToggleChat(nextEnabled: boolean) {
    if (!roomId || !details || busyKey) return;
    setBusyKey("chat");
    setFeedback(null);
    const res = await updateLiveRoomSettingsAction(roomId, { chatEnabled: nextEnabled });
    setBusyKey(null);
    setFeedback(res);
    if (res.ok) {
      setDetails((prev) =>
        prev ? { ...prev, room: { ...prev.room, chatEnabled: nextEnabled } } : prev,
      );
      onMutated();
    }
  }

  async function handleModerate(
    participant: AdminLiveParticipant,
    action: "remove_from_stage" | "mute_chat" | "unmute_chat" | "kick" | "block",
  ) {
    if (!roomId || busyKey) return;
    setBusyKey(`${participant.identity}:${action}`);
    setFeedback(null);
    const res = await moderateLiveParticipantAction(roomId, participant.identity, action);
    setBusyKey(null);
    setFeedback(res);
    if (res.ok) {
      await loadDetails(roomId);
      onMutated();
    }
  }

  return (
    <Drawer
      open={roomId !== null}
      onClose={onClose}
      title={details?.room.title ?? "Live room"}
      description={
        details
          ? `${details.room.kind === "call" ? "Group call" : "Broadcast"} · ${details.room.mode} · ${fmtNumber(details.participants.length)} connected`
          : undefined
      }
      footer={
        details && canManageRooms ? (
          <>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={loading}
              onClick={() => roomId && void loadDetails(roomId)}
            >
              <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
              Refresh
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={() =>
                onRequestEnd({
                  id: details.room.id,
                  label: details.room.title,
                  kind: details.room.kind,
                })
              }
            >
              {details.room.kind === "call" ? "End call" : "End broadcast"}
            </Button>
          </>
        ) : undefined
      }
    >
      {loading && !details ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        </div>
      ) : error && !details ? (
        <p className="rounded-lg border border-destructive/25 bg-destructive-soft px-3.5 py-2.5 text-xs font-medium text-destructive">
          {error}
        </p>
      ) : details ? (
        <div className="space-y-6">
          {feedback ? (
            <p
              role="status"
              className={cn(
                "rounded-lg border px-3 py-2 text-xs font-medium",
                feedback.ok
                  ? "border-success/25 bg-success-soft text-success"
                  : "border-destructive/25 bg-destructive-soft text-destructive",
              )}
            >
              {feedback.message}
            </p>
          ) : null}

          {/* Room Summary + Chat Toggle */}
          <dl className="divide-y divide-border/70 rounded-xl border border-border bg-surface/35 text-xs">
            {details.room.host ? (
              <div className="flex items-center justify-between gap-4 px-4 py-2.5">
                <dt className="text-muted-foreground">Host</dt>
                <dd>
                  <Link
                    href={`/eventis/users/${details.room.host.id}`}
                    className="font-semibold text-foreground hover:text-primary"
                  >
                    {details.room.host.name}
                  </Link>
                </dd>
              </div>
            ) : null}
            {details.room.startedAt ? (
              <div className="flex items-center justify-between gap-4 px-4 py-2.5">
                <dt className="text-muted-foreground">Started</dt>
                <dd className="tabular-nums text-foreground">
                  {fmtDateTime(details.room.startedAt)}
                </dd>
              </div>
            ) : null}
            {details.room.kind === "broadcast" ? (
              <div className="flex items-center justify-between gap-4 px-4 py-2.5">
                <dt className="text-muted-foreground">Live chat</dt>
                <dd>
                  <Switch
                    checked={details.room.chatEnabled}
                    disabled={!canManageRooms || busyKey !== null}
                    onChange={(next) => void handleToggleChat(next)}
                    label={details.room.chatEnabled ? "Open" : "Muted"}
                  />
                </dd>
              </div>
            ) : null}
          </dl>

          {/* On Stage / Active Speakers */}
          <section className="space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {details.room.kind === "call"
                ? `Participants (${fmtNumber(onStage.length)})`
                : `On Stage (${fmtNumber(onStage.length)})`}
            </h3>
            {onStage.length === 0 ? (
              <p className="text-xs text-muted-foreground">No active broadcasters found.</p>
            ) : (
              <ul className="divide-y divide-border rounded-xl border border-border">
                {onStage.map((p) => (
                  <li
                    key={p.identity}
                    className="flex items-center justify-between gap-3 px-3.5 py-3"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Avatar
                        name={p.name}
                        src={p.avatarUrl}
                        className="h-7 w-7 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          {p.userId ? (
                            <Link
                              href={`/eventis/users/${p.userId}`}
                              className="truncate text-xs font-semibold text-foreground hover:text-primary"
                            >
                              {p.name}
                            </Link>
                          ) : (
                            <span className="truncate text-xs font-semibold text-foreground">
                              {p.name}
                            </span>
                          )}
                          <span className="text-[11px] font-medium capitalize text-muted-foreground">
                            · {p.role}
                          </span>
                        </div>
                        <div className="mt-0.5 flex items-center gap-2 text-[11px] text-muted-foreground">
                          {p.isPublishingVideo ? (
                            <span className="inline-flex items-center gap-1 text-foreground">
                              <Video className="h-3 w-3" aria-hidden /> Cam
                            </span>
                          ) : null}
                          {p.isPublishingAudio ? (
                            <span className="inline-flex items-center gap-1 text-foreground">
                              <Mic className="h-3 w-3" aria-hidden /> Mic
                            </span>
                          ) : null}
                          {p.joinedAt ? (
                            <span className="tabular-nums">
                              Joined {fmtDateTime(p.joinedAt)}
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    {canManageRooms && p.role !== "host" ? (
                      <div className="flex shrink-0 items-center gap-1">
                        {p.role === "cohost" ? (
                          <button
                            type="button"
                            disabled={busyKey !== null}
                            onClick={() => void handleModerate(p, "remove_from_stage")}
                            className="rounded-lg border border-border bg-surface/65 px-2 py-1 text-[11px] font-semibold text-foreground transition-colors hover:border-primary/45 hover:text-primary disabled:opacity-50"
                          >
                            Drop stage
                          </button>
                        ) : null}
                        <button
                          type="button"
                          disabled={busyKey !== null}
                          onClick={() => void handleModerate(p, "kick")}
                          className="rounded-lg px-2 py-1 text-[11px] font-medium text-destructive transition-colors hover:bg-destructive-soft disabled:opacity-50"
                        >
                          Kick
                        </button>
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Watching Now (Viewers) */}
          {details.room.kind === "broadcast" ? (
            <section className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Watching Now ({fmtNumber(totalViewersCount)})
                </h3>
              </div>

              {totalViewersCount > 5 ? (
                <SearchInput
                  aria-label="Search viewers"
                  placeholder="Search watching users…"
                  value={viewerSearch}
                  onChange={(e) => setViewerSearch(e.target.value)}
                />
              ) : null}

              {viewers.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  {viewerSearch.trim()
                    ? "No viewers match your search."
                    : "No viewers watching right now."}
                </p>
              ) : (
                <ul className="divide-y divide-border rounded-xl border border-border">
                  {viewers.map((viewer) => (
                    <li
                      key={viewer.identity}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <Avatar
                          name={viewer.name}
                          src={viewer.avatarUrl}
                          className="h-7 w-7 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            {viewer.userId ? (
                              <Link
                                href={`/eventis/users/${viewer.userId}`}
                                className="truncate text-xs font-semibold text-foreground hover:text-primary"
                              >
                                {viewer.name}
                              </Link>
                            ) : (
                              <span className="truncate text-xs font-semibold text-foreground">
                                {viewer.name}
                              </span>
                            )}
                            {!viewer.canPublishData ? (
                              <span className="text-[10.5px] font-medium text-warning">
                                · Chat muted
                              </span>
                            ) : null}
                          </div>
                          <p className="truncate text-[11px] text-muted-foreground">
                            {viewer.email || viewer.phone || "Viewer"}
                            {viewer.joinedAt ? ` · ${fmtDateTime(viewer.joinedAt)}` : ""}
                          </p>
                        </div>
                      </div>

                      {canManageRooms ? (
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            disabled={busyKey !== null}
                            onClick={() =>
                              void handleModerate(
                                viewer,
                                viewer.canPublishData ? "mute_chat" : "unmute_chat",
                              )
                            }
                            className="rounded-lg border border-border bg-surface/65 px-2 py-1 text-[11px] font-medium text-foreground transition-colors hover:border-primary/45 hover:text-primary disabled:opacity-50"
                          >
                            {viewer.canPublishData ? "Mute" : "Unmute"}
                          </button>
                          <button
                            type="button"
                            disabled={busyKey !== null}
                            onClick={() => void handleModerate(viewer, "kick")}
                            className="rounded-lg px-2 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-surface hover:text-foreground disabled:opacity-50"
                          >
                            Kick
                          </button>
                          <button
                            type="button"
                            disabled={busyKey !== null}
                            onClick={() => void handleModerate(viewer, "block")}
                            className="rounded-lg px-2 py-1 text-[11px] font-medium text-destructive transition-colors hover:bg-destructive-soft disabled:opacity-50"
                          >
                            Block
                          </button>
                        </div>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ) : null}
        </div>
      ) : null}
    </Drawer>
  );
}
