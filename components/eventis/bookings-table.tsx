"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  DoorOpen,
  QrCode,
  RotateCcw,
  ShieldAlert,
  Ticket,
  Users,
  Wallet,
} from "lucide-react";

import { PAGE_SIZE, Pagination } from "@/components/shared/pagination";
import { StatCard } from "@/components/shared/stat-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, SearchInput, Select } from "@/components/ui/input";
import { Dialog, Drawer } from "@/components/ui/overlay";
import { EmptyState } from "@/components/ui/states";
import { Table, Td, Th } from "@/components/ui/table";
import { refundBookingAction } from "@/lib/eventis/platform-actions";
import type { AdminBookingsPayload } from "@/lib/eventis/platform-data";
import { fmtDateTime, fmtNumber } from "@/lib/format";

function orderTone(status: string): "success" | "warning" | "danger" | "neutral" {
  if (status === "CONFIRMED") return "success";
  if (status === "PENDING_PAYMENT") return "warning";
  if (status === "CANCELLED" || status === "FAILED" || status === "EXPIRED") return "danger";
  return "neutral";
}

function passTone(status: string): "success" | "info" | "danger" {
  if (status === "CHECKED_IN") return "info";
  if (status === "CANCELLED") return "danger";
  return "success";
}

export function BookingsTable({
  payload,
  canManage,
}: {
  payload: AdminBookingsPayload;
  canManage: boolean;
}) {
  const [tab, setTab] = useState<"orders" | "checkins" | "scanners">("orders");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [refundOpen, setRefundOpen] = useState(false);
  const [refundReason, setRefundReason] = useState("");
  const [notice, setNotice] = useState<{ ok: boolean; message: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const needle = query.trim().toLowerCase();
  const filteredOrders = payload.orders.filter((order) => {
    if (status !== "all" && order.status !== status) return false;
    if (!needle) return true;
    return [order.reference, order.eventTitle, order.userName, order.userEmail, order.tierName].some(
      (value) => value?.toLowerCase().includes(needle),
    );
  });

  const current = Math.min(page, Math.max(1, Math.ceil(filteredOrders.length / PAGE_SIZE)));
  const rows = filteredOrders.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const selected = payload.orders.find((order) => order.id === selectedId) ?? null;

  function submitRefund() {
    if (!selected) return;
    startTransition(async () => {
      const res = await refundBookingAction(
        selected.id,
        refundReason.trim() || "Cancelled/refunded by administrator",
      );
      setNotice(res);
      setRefundOpen(false);
      setRefundReason("");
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
          label="Confirmed Revenue"
          value={`${fmtNumber(Number(payload.summary.totalRevenueMinor))} ${payload.summary.currency}`}
          icon={Wallet}
          tone="success"
          hint={`${payload.summary.confirmedOrders} confirmed · ${payload.summary.pendingOrders} pending`}
        />
        <StatCard
          label="Ticket Orders"
          value={fmtNumber(payload.summary.totalOrders)}
          icon={Ticket}
          hint={`${payload.summary.refundedOrders} refunded · ${payload.summary.cancelledOrders} cancelled/failed`}
        />
        <StatCard
          label="Door Check-Ins"
          value={`${fmtNumber(payload.summary.checkedInPasses)} / ${fmtNumber(payload.summary.totalPasses)}`}
          icon={QrCode}
          hint="Checked-in passes of total issued"
        />
        <StatCard
          label="Gates & Staff"
          value={`${payload.summary.activeGates} open gates`}
          icon={DoorOpen}
          hint={`${payload.summary.scannerStaffCount} scanner staff accounts`}
        />
      </section>

      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant={tab === "orders" ? "primary" : "secondary"}
          onClick={() => setTab("orders")}
        >
          <Ticket className="h-4 w-4" /> Orders &amp; Tickets ({payload.orders.length})
        </Button>
        <Button
          size="sm"
          variant={tab === "checkins" ? "primary" : "secondary"}
          onClick={() => setTab("checkins")}
        >
          <QrCode className="h-4 w-4" /> Gate Check-In Log ({payload.recentCheckIns.length})
        </Button>
        <Button
          size="sm"
          variant={tab === "scanners" ? "primary" : "secondary"}
          onClick={() => setTab("scanners")}
        >
          <Users className="h-4 w-4" /> Scanner Staff ({payload.scannerStaff.length})
        </Button>
      </div>

      {tab === "orders" ? (
        <Card>
          <div className="grid gap-3 border-b border-border p-4 sm:grid-cols-[1fr_200px]">
            <SearchInput
              aria-label="Search bookings"
              placeholder="Search order code, event, customer, tier…"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(1);
              }}
            />
            <Select
              aria-label="Filter by status"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(1);
              }}
            >
              <option value="all">All statuses</option>
              <option value="CONFIRMED">Confirmed</option>
              <option value="PENDING_PAYMENT">Pending payment</option>
              <option value="REFUNDED">Refunded</option>
              <option value="CANCELLED">Cancelled</option>
              <option value="FAILED">Failed</option>
              <option value="EXPIRED">Expired</option>
            </Select>
          </div>

          {rows.length === 0 ? (
            <EmptyState
              title="No ticket orders found"
              description="Ticket orders placed in the mobile app will appear here in real time."
            />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Order Code</Th>
                  <Th>Event</Th>
                  <Th>Customer</Th>
                  <Th>Tier / Seat</Th>
                  <Th className="text-right">Qty</Th>
                  <Th className="text-right">Total</Th>
                  <Th>Status</Th>
                  <Th>Booked</Th>
                </tr>
              </thead>
              <tbody>
                {rows.map((order) => (
                  <tr
                    key={order.id}
                    className="cursor-pointer hover:bg-muted/60"
                    onClick={() => setSelectedId(order.id)}
                  >
                    <Td className="font-mono text-xs font-semibold">{order.reference}</Td>
                    <Td className="max-w-[200px] truncate font-medium">{order.eventTitle}</Td>
                    <Td className="max-w-[160px] truncate">{order.userName}</Td>
                    <Td className="max-w-[160px] truncate text-xs text-muted-foreground">
                      {order.tierName}
                      {order.tableLabel ? ` · ${order.tableLabel}` : ""}
                    </Td>
                    <Td className="text-right tabular-nums">{order.quantity}</Td>
                    <Td className="whitespace-nowrap text-right tabular-nums">
                      {fmtNumber(Number(order.totalAmountMinor))} {order.currency}
                    </Td>
                    <Td>
                      <Badge tone={orderTone(order.status)} dot>
                        {order.status.replace(/_/g, " ")}
                      </Badge>
                    </Td>
                    <Td className="whitespace-nowrap text-muted-foreground">
                      {fmtDateTime(order.createdAt)}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
          <Pagination page={current} total={filteredOrders.length} onPage={setPage} />
        </Card>
      ) : null}

      {tab === "checkins" ? (
        <Card>
          {payload.recentCheckIns.length === 0 ? (
            <EmptyState
              title="No door scans yet"
              description="Every ticket scan by event gate scanners will appear here."
            />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Event</Th>
                  <Th>Ticket</Th>
                  <Th>Gate</Th>
                  <Th>Staff</Th>
                  <Th>Result</Th>
                  <Th>Scanned</Th>
                </tr>
              </thead>
              <tbody>
                {payload.recentCheckIns.map((log) => (
                  <tr key={log.id}>
                    <Td className="max-w-[200px] truncate font-medium">{log.eventTitle}</Td>
                    <Td className="font-mono text-xs">{log.ticketCode ?? "—"}</Td>
                    <Td>{log.gateName}</Td>
                    <Td>{log.staffName}</Td>
                    <Td>
                      <Badge
                        tone={
                          log.action === "CHECK_IN"
                            ? "success"
                            : log.action === "CHECK_OUT"
                              ? "info"
                              : "danger"
                        }
                      >
                        {log.action.replace(/_/g, " ")}
                      </Badge>
                    </Td>
                    <Td className="whitespace-nowrap text-muted-foreground">
                      {fmtDateTime(log.scannedAt)}
                      {log.syncedFromOffline ? " (offline sync)" : ""}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
      ) : null}

      {tab === "scanners" ? (
        <Card>
          {payload.scannerStaff.length === 0 ? (
            <EmptyState
              title="No scanner staff accounts yet"
              description="Gate scanner staff invited by organisers appear here."
            />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Staff Member</Th>
                  <Th>Status</Th>
                  <Th>Assigned Events</Th>
                  <Th className="text-right">Scans</Th>
                  <Th>Last Login</Th>
                </tr>
              </thead>
              <tbody>
                {payload.scannerStaff.map((staff) => (
                  <tr key={staff.id}>
                    <Td>
                      <span className="block font-semibold">{staff.name}</span>
                      <span className="block text-xs text-muted-foreground">{staff.email}</span>
                    </Td>
                    <Td>
                      <Badge tone={staff.status === "ACTIVE" ? "success" : "neutral"}>
                        {staff.status}
                      </Badge>
                    </Td>
                    <Td className="max-w-[260px] truncate text-xs text-muted-foreground">
                      {staff.events.length ? staff.events.join(", ") : "None"}
                    </Td>
                    <Td className="text-right tabular-nums">{fmtNumber(staff.scansCount)}</Td>
                    <Td className="whitespace-nowrap text-muted-foreground">
                      {staff.lastLoginAt ? fmtDateTime(staff.lastLoginAt) : "Never"}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
      ) : null}

      <Drawer
        open={selected !== null}
        onClose={() => setSelectedId(null)}
        title={selected?.reference ?? ""}
        description={selected ? `Order ${selected.id}` : undefined}
        footer={
          selected &&
          canManage &&
          selected.status !== "REFUNDED" &&
          selected.status !== "CANCELLED" ? (
            <Button variant="destructive" onClick={() => setRefundOpen(true)}>
              <RotateCcw className="h-4 w-4" />{" "}
              {selected.status === "CONFIRMED" ? "Refund & cancel passes" : "Cancel order"}
            </Button>
          ) : null
        }
      >
        {selected ? (
          <div className="space-y-5">
            <Badge tone={orderTone(selected.status)} dot>
              {selected.status.replace(/_/g, " ")}
            </Badge>
            <dl className="grid grid-cols-[115px_1fr] gap-x-3 gap-y-2.5 text-sm">
              <dt className="text-muted-foreground">Event</dt>
              <dd className="font-medium">{selected.eventTitle}</dd>
              <dt className="text-muted-foreground">Customer</dt>
              <dd className="font-medium">
                <Link href={`/eventis/users/${selected.userId}`} className="text-primary hover:underline">
                  {selected.userName}
                </Link>
              </dd>
              <dt className="text-muted-foreground">Contact</dt>
              <dd className="text-muted-foreground">
                {selected.userEmail ?? selected.userPhone ?? "—"}
              </dd>
              <dt className="text-muted-foreground">Payment</dt>
              <dd className="font-medium">
                {fmtNumber(Number(selected.totalAmountMinor))} {selected.currency} ({selected.paymentMethod})
              </dd>
              <dt className="text-muted-foreground">Booked</dt>
              <dd>{fmtDateTime(selected.createdAt)}</dd>
              {selected.paidAt ? (
                <>
                  <dt className="text-muted-foreground">Paid</dt>
                  <dd>{fmtDateTime(selected.paidAt)}</dd>
                </>
              ) : null}
              {selected.refundReason ? (
                <>
                  <dt className="text-muted-foreground">Refund note</dt>
                  <dd className="text-destructive">{selected.refundReason}</dd>
                </>
              ) : null}
            </dl>

            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Issued Passes ({selected.tickets.length})
              </p>
              <ul className="divide-y divide-border rounded-xl border border-border">
                {selected.tickets.map((ticket) => (
                  <li key={ticket.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                    <span>
                      <span className="block font-mono text-xs font-semibold">{ticket.code}</span>
                      <span className="block text-xs text-muted-foreground">
                        {ticket.attendeeName} · {ticket.tier}
                        {ticket.seatLabel ? ` · ${ticket.seatLabel}` : ""}
                      </span>
                    </span>
                    <Badge tone={passTone(ticket.status)}>
                      {ticket.status.replace(/_/g, " ")}
                    </Badge>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ) : null}
      </Drawer>

      <Dialog
        open={refundOpen && selected !== null}
        onClose={() => (pending ? undefined : setRefundOpen(false))}
        title={selected?.status === "CONFIRMED" ? "Refund this ticket order?" : "Cancel this order?"}
        description={selected?.reference}
        footer={
          <>
            <Button variant="secondary" onClick={() => setRefundOpen(false)} disabled={pending}>
              Keep order
            </Button>
            <Button variant="destructive" onClick={submitRefund} loading={pending}>
              Confirm
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            All ticket passes linked to this order will immediately be cancelled so they cannot scan at any gate.
          </p>
          <label className="block space-y-1 text-sm">
            Reason
            <Input
              value={refundReason}
              onChange={(e) => setRefundReason(e.target.value)}
              placeholder="Event cancelled, duplicate payment, customer request…"
              maxLength={300}
            />
          </label>
        </div>
      </Dialog>
    </div>
  );
}
