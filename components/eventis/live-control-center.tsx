"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Coins,
  Gift,
  Mic,
  PhoneCall,
  Power,
  Radio,
  ShieldAlert,
  Video,
} from "lucide-react";

import { StatCard } from "@/components/shared/stat-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Dialog } from "@/components/ui/overlay";
import { EmptyState } from "@/components/ui/states";
import { Table, Td, Th } from "@/components/ui/table";
import {
  forceEndLiveRoomAction,
  updateLiveFeatureFlagsAction,
} from "@/lib/eventis/platform-actions";
import type { AdminLiveRoomsPayload } from "@/lib/eventis/platform-data";
import { fmtDateTime, fmtNumber } from "@/lib/format";

export function LiveControlCenter({
  data,
  canManageSettings,
  canManageRooms,
}: {
  data: AdminLiveRoomsPayload;
  canManageSettings: boolean;
  canManageRooms: boolean;
}) {
  const [flags, setFlags] = useState(data.config);
  const [notice, setNotice] = useState<{ ok: boolean; message: string } | null>(null);
  const [endingRoomId, setEndingRoomId] = useState<string | null>(null);
  const [endReason, setEndReason] = useState("");
  const [pending, startTransition] = useTransition();

  const totalViewers = data.liveRooms.reduce((sum, r) => sum + r.viewers, 0);
  const freeMode = !flags.coinsEnabled && !flags.giftsEnabled;

  function toggleFlag(key: "coinsEnabled" | "giftsEnabled" | "liveEnabled") {
    const nextValue = !flags[key];
    setFlags((prev) => ({ ...prev, [key]: nextValue }));
    startTransition(async () => {
      const res = await updateLiveFeatureFlagsAction({ [key]: nextValue });
      setNotice(res);
      if (!res.ok) {
        setFlags((prev) => ({ ...prev, [key]: !nextValue }));
      }
    });
  }

  function confirmForceEnd() {
    if (!endingRoomId) return;
    const roomId = endingRoomId;
    startTransition(async () => {
      const res = await forceEndLiveRoomAction(roomId, endReason || "Ended by administrator");
      setNotice(res);
      setEndingRoomId(null);
      setEndReason("");
    });
  }

  return (
    <div className="space-y-6">
      {notice ? (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 rounded-xl px-4 py-3 text-sm font-medium ${
            notice.ok ? "bg-success-soft text-success" : "bg-destructive-soft text-destructive"
          }`}
        >
          <span className="flex items-center gap-2">
            {notice.ok ? <CheckCircle2 className="h-4 w-4" /> : <ShieldAlert className="h-4 w-4" />}
            {notice.message}
          </span>
          <button type="button" className="text-xs underline" onClick={() => setNotice(null)}>
            Dismiss
          </button>
        </div>
      ) : null}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Active Live Rooms"
          value={`${data.liveRooms.length} / ${data.capacity}`}
          icon={Radio}
          tone={data.liveRooms.length > 0 ? "success" : "neutral"}
          hint={data.configured ? "LiveKit connected" : "LiveKit not configured"}
        />
        <StatCard
          label="Live Viewers"
          value={fmtNumber(totalViewers)}
          icon={Video}
          hint="Across all active broadcasts"
        />
        <StatCard
          label="Active Group Calls"
          value={fmtNumber(data.activeGroupCallRooms.length)}
          icon={PhoneCall}
          hint="Voice & video chat calls"
        />
        <StatCard
          label="Monetization Mode"
          value={freeMode ? "Free Live" : "Monetized"}
          icon={Coins}
          tone={freeMode ? "neutral" : "success"}
          hint={`Coins ${flags.coinsEnabled ? "ON" : "OFF"} · Gifts ${flags.giftsEnabled ? "ON" : "OFF"}`}
        />
      </section>

      <Card>
        <CardHeader
          title="Live Feature Switches"
          description="Enable or disable Coins, Virtual Gifting, or Live Streaming in real time across Mobile and API."
          action={
            <Link href="/eventis/live/host-requests" className="text-xs font-semibold text-primary hover:underline">
              Go-live requests →
            </Link>
          }
        />
        <div className="grid gap-4 p-5 md:grid-cols-3">
          <FeatureToggleCard
            icon={Coins}
            title="Coins System"
            description="Controls coin wallets, recharge sheets, and Paypack coin purchases."
            enabled={flags.coinsEnabled}
            disabled={!canManageSettings || pending}
            onToggle={() => toggleFlag("coinsEnabled")}
          />
          <FeatureToggleCard
            icon={Gift}
            title="Virtual Gifting"
            description="Controls gift tray, gift sending, and live creator revenue sharing."
            enabled={flags.giftsEnabled}
            disabled={!canManageSettings || pending}
            onToggle={() => toggleFlag("giftsEnabled")}
          />
          <FeatureToggleCard
            icon={Radio}
            title="Live Streaming"
            description="Master switch allowing approved hosts to start new live rooms."
            enabled={flags.liveEnabled}
            disabled={!canManageSettings || pending}
            onToggle={() => toggleFlag("liveEnabled")}
          />
        </div>
      </Card>

      <Card>
        <CardHeader
          title="Active Live Broadcasts"
          description="Real-time view of every room currently live on Eventis. Force-ending disconnects all participants immediately."
        />
        {data.liveRooms.length === 0 ? (
          <EmptyState
            title="No active live broadcasts"
            description={
              data.configured
                ? "When a host goes live on mobile, the stream appears here in real time."
                : "LiveKit is not configured on this API instance yet."
            }
          />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Broadcast</Th>
                <Th>Host</Th>
                <Th>Mode</Th>
                <Th className="text-right">Viewers</Th>
                <Th>Started</Th>
                <Th className="text-right">Control</Th>
              </tr>
            </thead>
            <tbody>
              {data.liveRooms.map((room) => (
                <tr key={room.id}>
                  <Td>
                    <span className="block font-semibold">{room.title}</span>
                    <span className="block text-xs text-muted-foreground">{room.id}</span>
                  </Td>
                  <Td>
                    <Link
                      href={`/eventis/users/${room.host.id}`}
                      className="font-medium text-primary hover:underline"
                    >
                      {room.host.name}
                    </Link>
                  </Td>
                  <Td>
                    <Badge tone="info" className="capitalize">
                      {room.mode === "video" ? (
                        <span className="inline-flex items-center gap-1"><Video className="h-3 w-3" /> Video</span>
                      ) : (
                        <span className="inline-flex items-center gap-1"><Mic className="h-3 w-3" /> Voice</span>
                      )}
                    </Badge>
                  </Td>
                  <Td className="text-right tabular-nums">
                    {fmtNumber(room.viewers)} <span className="text-xs text-muted-foreground">({room.participants} total)</span>
                  </Td>
                  <Td className="whitespace-nowrap text-muted-foreground">{fmtDateTime(room.startedAt)}</Td>
                  <Td className="text-right">
                    {canManageRooms ? (
                      <Button
                        variant="destructive"
                        size="sm"
                        onClick={() => setEndingRoomId(room.id)}
                      >
                        <Power className="h-3.5 w-3.5" /> Force End
                      </Button>
                    ) : null}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>

      <Card>
        <CardHeader
          title="Active Group Calls (LiveKit)"
          description="Live voice and video calls happening right now inside chat groups."
        />
        {data.activeGroupCallRooms.length === 0 ? (
          <EmptyState title="No active group calls" description="Ongoing group voice and video calls appear here." />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Room</Th>
                <Th>Mode</Th>
                <Th className="text-right">Participants</Th>
                <Th className="text-right">Control</Th>
              </tr>
            </thead>
            <tbody>
              {data.activeGroupCallRooms.map((call) => (
                <tr key={call.roomName}>
                  <Td className="font-mono text-xs">{call.roomName}</Td>
                  <Td><Badge tone="neutral" className="capitalize">{call.mode}</Badge></Td>
                  <Td className="text-right tabular-nums">{call.participants}</Td>
                  <Td className="text-right">
                    {canManageRooms ? (
                      <Button
                        variant="destructive"
                        size="sm"
                        onClick={() => setEndingRoomId(call.roomName)}
                      >
                        <Power className="h-3.5 w-3.5" /> End Call
                      </Button>
                    ) : null}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>

      <Dialog
        open={endingRoomId !== null}
        onClose={() => (pending ? undefined : setEndingRoomId(null))}
        title="Force-end this live room?"
        description={endingRoomId ?? undefined}
        footer={
          <>
            <Button variant="secondary" onClick={() => setEndingRoomId(null)} disabled={pending}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={confirmForceEnd} loading={pending}>
              End Room Now
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            This immediately closes the LiveKit room and disconnects the host and all viewers. This action is written to the audit log.
          </p>
          <label className="block space-y-1 text-sm">
            Reason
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

function FeatureToggleCard({
  icon: Icon,
  title,
  description,
  enabled,
  disabled,
  onToggle,
}: {
  icon: typeof Coins;
  title: string;
  description: string;
  enabled: boolean;
  disabled: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="flex flex-col justify-between gap-4 rounded-xl border border-border bg-surface p-4">
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 font-semibold">
            <Icon className="h-4 w-4 text-primary" />
            {title}
          </span>
          <Badge tone={enabled ? "success" : "neutral"} dot>
            {enabled ? "Enabled" : "Disabled"}
          </Badge>
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">{description}</p>
      </div>
      <Button
        variant={enabled ? "secondary" : "primary"}
        size="sm"
        disabled={disabled}
        onClick={onToggle}
      >
        {enabled ? `Disable ${title}` : `Enable ${title}`}
      </Button>
    </div>
  );
}
