"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  CalendarDays,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  DoorOpen,
  Eye,
  Mail,
  Phone,
  QrCode,
  RefreshCw,
  Send,
  ShieldAlert,
  Ticket,
  Users,
  X,
} from "lucide-react";

import { PAGE_SIZE, Pagination } from "@/components/shared/pagination";
import { StatCard } from "@/components/shared/stat-card";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, SearchInput, Select } from "@/components/ui/input";
import { Dialog } from "@/components/ui/overlay";
import { EmptyState } from "@/components/ui/states";
import { Table, Td, Th } from "@/components/ui/table";
import { resendBookingTicketsAction } from "@/lib/eventis/platform-actions";
import type { AdminBookingsPayload } from "@/lib/eventis/platform-data";
import { fmtDateTime, fmtNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

export type HydratedBookingOrder = AdminBookingsPayload["orders"][number] & {
  userAvatarUrl: string | null;
};

export type HydratedBookingsPayload = Omit<AdminBookingsPayload, "orders"> & {
  orders: HydratedBookingOrder[];
};

type BookingsTab = "orders" | "checkins" | "scanners";

export function bookingStatusTone(
  status: string,
): "success" | "warning" | "danger" | "neutral" {
  const s = status.toUpperCase();
  if (s === "CONFIRMED" || s === "ACTIVE") return "success";
  if (s === "PENDING_PAYMENT" || s === "REFUNDED") return "warning";
  if (s === "CANCELLED" || s === "FAILED" || s === "EXPIRED") return "danger";
  return "neutral";
}

function passStatusTone(status: string): "success" | "info" | "danger" {
  if (status === "CHECKED_IN") return "info";
  if (status === "CANCELLED") return "danger";
  return "success";
}

export function formatBookingLabel(raw: string): string {
  return raw
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function BookingsTable({
  payload,
  canManage,
}: {
  payload: HydratedBookingsPayload;
  canManage: boolean;
}) {
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const [pending, startTransition] = useTransition();

  const [tab, setTab] = useState<BookingsTab>("orders");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [eventFilter, setEventFilter] = useState("all");
  const [scanActionFilter, setScanActionFilter] = useState("all");
  const [staffStatusFilter, setStaffStatusFilter] = useState("all");
  const [page, setPage] = useState(1);

  const [selectedOrder, setSelectedOrder] = useState<HydratedBookingOrder | null>(null);
  const [modalEmail, setModalEmail] = useState("");
  const [modalNotice, setModalNotice] = useState<{ ok: boolean; message: string } | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const [resendTarget, setResendTarget] = useState<HydratedBookingOrder | null>(null);
  const [resendEmail, setResendEmail] = useState("");
  const [notice, setNotice] = useState<{ ok: boolean; message: string } | null>(null);

  const eventOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const order of payload.orders) {
      if (!map.has(order.eventId)) map.set(order.eventId, order.eventTitle);
    }
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [payload.orders]);

  const checkInRate = useMemo(() => {
    const total = payload.summary.totalPasses;
    if (total <= 0) return 0;
    return Math.round((payload.summary.checkedInPasses / total) * 100);
  }, [payload.summary]);

  const needle = query.trim().toLowerCase();

  const filteredOrders = useMemo(
    () =>
      payload.orders.filter((order) => {
        if (statusFilter !== "all" && order.status !== statusFilter) return false;
        if (eventFilter !== "all" && order.eventId !== eventFilter) return false;
        if (!needle) return true;
        return [
          order.reference,
          order.eventTitle,
          order.userName,
          order.userEmail,
          order.userPhone,
          order.tierName,
          order.tableLabel,
          ...order.tickets.map((t) => `${t.code} ${t.attendeeName}`),
        ].some((value) => value?.toLowerCase().includes(needle));
      }),
    [payload.orders, statusFilter, eventFilter, needle],
  );

  const filteredCheckIns = useMemo(
    () =>
      payload.recentCheckIns.filter((log) => {
        if (scanActionFilter !== "all" && log.action !== scanActionFilter) return false;
        if (!needle) return true;
        return [
          log.eventTitle,
          log.ticketCode,
          log.gateName,
          log.staffName,
          log.action,
        ].some((value) => value?.toLowerCase().includes(needle));
      }),
    [payload.recentCheckIns, scanActionFilter, needle],
  );

  const filteredScanners = useMemo(
    () =>
      payload.scannerStaff.filter((staff) => {
        if (staffStatusFilter !== "all" && staff.status !== staffStatusFilter) {
          return false;
        }
        if (!needle) return true;
        return [staff.name, staff.email, staff.status, ...staff.events].some((value) =>
          value?.toLowerCase().includes(needle),
        );
      }),
    [payload.scannerStaff, staffStatusFilter, needle],
  );

  const selectedOrderCheckIns = useMemo(() => {
    if (!selectedOrder) return [];
    const passCodes = new Set(selectedOrder.tickets.map((t) => t.code));
    return payload.recentCheckIns.filter(
      (log) =>
        log.eventId === selectedOrder.eventId &&
        log.ticketCode !== null &&
        passCodes.has(log.ticketCode),
    );
  }, [selectedOrder, payload.recentCheckIns]);

  const activeTotal =
    tab === "orders"
      ? filteredOrders.length
      : tab === "checkins"
        ? filteredCheckIns.length
        : filteredScanners.length;

  const totalPages = Math.max(1, Math.ceil(activeTotal / PAGE_SIZE));
  const current = Math.min(page, totalPages);
  const startIdx = (current - 1) * PAGE_SIZE;

  const hasFilters =
    Boolean(query.trim()) ||
    (tab === "orders" && (statusFilter !== "all" || eventFilter !== "all")) ||
    (tab === "checkins" && scanActionFilter !== "all") ||
    (tab === "scanners" && staffStatusFilter !== "all");

  function switchTab(next: BookingsTab) {
    setTab(next);
    setPage(1);
  }

  function resetFilters() {
    setQuery("");
    setStatusFilter("all");
    setEventFilter("all");
    setScanActionFilter("all");
    setStaffStatusFilter("all");
    setPage(1);
  }

  function openDetailModal(order: HydratedBookingOrder) {
    setSelectedOrder(order);
    setModalEmail(order.userEmail ?? "");
    setModalNotice(null);
  }

  function openResendDialog(order: HydratedBookingOrder) {
    setResendTarget(order);
    setResendEmail(order.userEmail ?? "");
  }

  function handleCopyCode(code: string) {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(code);
      setCopiedCode(code);
      window.setTimeout(() => {
        setCopiedCode((prev) => (prev === code ? null : prev));
      }, 1800);
    }
  }

  function submitModalResend() {
    if (!selectedOrder) return;
    const recipient = modalEmail.trim();
    if (!recipient) {
      setModalNotice({ ok: false, message: "Enter an email address to send the tickets to." });
      return;
    }
    const orderId = selectedOrder.id;
    startTransition(async () => {
      const res = await resendBookingTicketsAction(orderId, recipient);
      setModalNotice({ ok: res.ok, message: res.message });
    });
  }

  function submitResend() {
    if (!resendTarget) return;
    const target = resendTarget;
    const recipient = resendEmail.trim();
    if (!recipient) {
      setNotice({ ok: false, message: "Enter an email address to send the tickets to." });
      return;
    }
    startTransition(async () => {
      const res = await resendBookingTicketsAction(target.id, recipient);
      setNotice({ ok: res.ok, message: res.message });
      if (res.ok) {
        setResendTarget(null);
        setResendEmail("");
      }
    });
  }

  const selectedCanResend = Boolean(
    selectedOrder &&
      canManage &&
      selectedOrder.status === "CONFIRMED" &&
      selectedOrder.tickets.some((t) => t.status !== "CANCELLED"),
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Bookings</h1>
          <Badge tone="neutral">{fmtNumber(payload.summary.totalOrders)} orders</Badge>
          {payload.summary.pendingOrders > 0 ? (
            <Badge tone="warning" dot>
              {fmtNumber(payload.summary.pendingOrders)} pending
            </Badge>
          ) : null}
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

      {notice ? (
        <div
          role="status"
          className={cn(
            "flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-medium",
            notice.ok
              ? "border-success/25 bg-success-soft text-success"
              : "border-destructive/25 bg-destructive-soft text-destructive",
          )}
        >
          <span className="flex items-center gap-2">
            {notice.ok ? <CheckCircle2 className="h-4 w-4" /> : <ShieldAlert className="h-4 w-4" />}
            {notice.message}
          </span>
          <button
            type="button"
            className="text-xs font-semibold underline"
            onClick={() => setNotice(null)}
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {/* 4 Aggregate Operational KPIs */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <button
          type="button"
          onClick={() => {
            switchTab("orders");
            setStatusFilter("all");
          }}
          className={cn(
            "rounded-2xl text-left transition-shadow",
            tab === "orders" && statusFilter === "all" && "ring-1 ring-primary/40",
          )}
        >
          <StatCard
            label="All Ticket Orders"
            value={fmtNumber(payload.summary.totalOrders)}
            hint={`${fmtNumber(payload.summary.refundedOrders)} refunded · ${fmtNumber(payload.summary.cancelledOrders)} cancelled`}
            icon={Ticket}
          />
        </button>

        <button
          type="button"
          onClick={() => {
            switchTab("orders");
            setStatusFilter("CONFIRMED");
          }}
          className={cn(
            "rounded-2xl text-left transition-shadow",
            tab === "orders" && statusFilter === "CONFIRMED" && "ring-1 ring-success/50",
          )}
        >
          <StatCard
            label="Confirmed Orders"
            value={fmtNumber(payload.summary.confirmedOrders)}
            hint={`${fmtNumber(payload.summary.pendingOrders)} awaiting payment`}
            icon={CheckCircle2}
            tone="success"
          />
        </button>

        <button
          type="button"
          onClick={() => switchTab("checkins")}
          className={cn(
            "rounded-2xl text-left transition-shadow",
            tab === "checkins" && "ring-1 ring-primary/40",
          )}
        >
          <StatCard
            label="Door Check-Ins"
            value={`${fmtNumber(payload.summary.checkedInPasses)} / ${fmtNumber(payload.summary.totalPasses)}`}
            hint={`${checkInRate}% of issued passes scanned`}
            icon={QrCode}
          />
        </button>

        <button
          type="button"
          onClick={() => switchTab("scanners")}
          className={cn(
            "rounded-2xl text-left transition-shadow",
            tab === "scanners" && "ring-1 ring-primary/40",
          )}
        >
          <StatCard
            label="Open Gates & Staff"
            value={fmtNumber(payload.summary.activeGates)}
            hint={`${fmtNumber(payload.summary.scannerStaffCount)} scanner staff accounts`}
            icon={DoorOpen}
          />
        </button>
      </section>

      {/* Unified Tabbed Operations Card */}
      <Card>
        <div className="flex flex-col gap-3 border-b border-border p-4">
          {/* Tabs row */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  {
                    id: "orders" as const,
                    label: "Orders & Tickets",
                    count: payload.orders.length,
                    Icon: Ticket,
                  },
                  {
                    id: "checkins" as const,
                    label: "Gate Check-In Log",
                    count: payload.recentCheckIns.length,
                    Icon: QrCode,
                  },
                  {
                    id: "scanners" as const,
                    label: "Scanner Staff",
                    count: payload.scannerStaff.length,
                    Icon: Users,
                  },
                ] as const
              ).map((item) => {
                const TabIcon = item.Icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => switchTab(item.id)}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors",
                      tab === item.id
                        ? "bg-primary text-primary-foreground shadow-sm"
                        : "border border-border bg-surface/60 text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <TabIcon className="h-3.5 w-3.5" aria-hidden />
                    {item.label}
                    <span
                      className={cn(
                        "rounded-full px-1.5 py-0.5 text-[10px] tabular-nums",
                        tab === item.id
                          ? "bg-black/20 text-primary-foreground"
                          : "bg-card text-foreground",
                      )}
                    >
                      {fmtNumber(item.count)}
                    </span>
                  </button>
                );
              })}
            </div>

            {hasFilters ? (
              <Button size="sm" variant="ghost" onClick={resetFilters}>
                <X className="h-3.5 w-3.5" /> Clear filters
              </Button>
            ) : null}
          </div>

          {/* Search & contextual filters */}
          <div
            className={cn(
              "grid gap-3",
              tab === "orders"
                ? "sm:grid-cols-[1fr_180px_200px]"
                : "sm:grid-cols-[1fr_200px]",
            )}
          >
            <SearchInput
              aria-label="Search bookings"
              placeholder={
                tab === "orders"
                  ? "Search order code, buyer, email, phone, attendee, ticket code…"
                  : tab === "checkins"
                    ? "Search event, ticket code, gate, scanner staff…"
                    : "Search staff name, email, assigned event…"
              }
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(1);
              }}
            />

            {tab === "orders" ? (
              <>
                <Select
                  aria-label="Filter by status"
                  value={statusFilter}
                  onChange={(event) => {
                    setStatusFilter(event.target.value);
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
                <Select
                  aria-label="Filter by event"
                  value={eventFilter}
                  onChange={(event) => {
                    setEventFilter(event.target.value);
                    setPage(1);
                  }}
                >
                  <option value="all">All ticketed events</option>
                  {eventOptions.map(([id, title]) => (
                    <option key={id} value={id}>
                      {title}
                    </option>
                  ))}
                </Select>
              </>
            ) : tab === "checkins" ? (
              <Select
                aria-label="Filter by scan action"
                value={scanActionFilter}
                onChange={(event) => {
                  setScanActionFilter(event.target.value);
                  setPage(1);
                }}
              >
                <option value="all">All scan actions</option>
                <option value="CHECK_IN">Check-In</option>
                <option value="CHECK_OUT">Check-Out</option>
                <option value="REJECTED">Rejected</option>
              </Select>
            ) : (
              <Select
                aria-label="Filter by staff status"
                value={staffStatusFilter}
                onChange={(event) => {
                  setStaffStatusFilter(event.target.value);
                  setPage(1);
                }}
              >
                <option value="all">All staff</option>
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
              </Select>
            )}
          </div>
        </div>

        {/* Orders & Tickets Tab */}
        {tab === "orders" ? (
          filteredOrders.length === 0 ? (
            <EmptyState
              title="No ticket bookings found"
              description="Ticket orders placed by attendees appear here so you can verify passes or resend lost tickets."
            />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Order Code</Th>
                  <Th>Buyer &amp; Contact</Th>
                  <Th>Ticketed Event</Th>
                  <Th>Tier / Seat</Th>
                  <Th className="text-right">Qty</Th>
                  <Th className="text-right">Total</Th>
                  <Th>Payment</Th>
                  <Th>Status</Th>
                  <Th>Booked</Th>
                  <Th className="text-right">Tickets</Th>
                </tr>
              </thead>
              <tbody>
                {filteredOrders.slice(startIdx, startIdx + PAGE_SIZE).map((order) => {
                  const canResend =
                    canManage &&
                    order.status === "CONFIRMED" &&
                    order.tickets.some((t) => t.status !== "CANCELLED");
                  const otherAttendees = [
                    ...new Set(
                      order.tickets
                        .map((t) => t.attendeeName?.trim())
                        .filter(
                          (name): name is string =>
                            Boolean(name) &&
                            name.toLowerCase() !== order.userName.trim().toLowerCase(),
                        ),
                    ),
                  ];

                  return (
                    <tr key={order.id}>
                      <Td>
                        <button
                          type="button"
                          onClick={() => openDetailModal(order)}
                          className="font-mono text-xs font-semibold text-primary hover:underline"
                        >
                          {order.reference}
                        </button>
                      </Td>
                      <Td>
                        <div className="flex items-center gap-2">
                          <Avatar
                            name={order.userName}
                            src={order.userAvatarUrl}
                            className="h-7 w-7 shrink-0"
                          />
                          <div className="min-w-0">
                            <Link
                              href={`/eventis/users/${order.userId}`}
                              className="block max-w-[175px] truncate text-sm font-semibold text-foreground hover:text-primary"
                            >
                              {order.userName}
                            </Link>
                            <span className="block max-w-[175px] truncate text-[11px] text-muted-foreground">
                              {order.userEmail ?? order.userPhone ?? "No contact on file"}
                            </span>
                            {otherAttendees.length > 0 ? (
                              <span className="block max-w-[175px] truncate text-[11px] text-primary/85">
                                +{otherAttendees.length} pass:{" "}
                                {otherAttendees.slice(0, 2).join(", ")}
                              </span>
                            ) : null}
                          </div>
                        </div>
                      </Td>
                      <Td className="max-w-[180px] truncate text-xs font-medium text-muted-foreground">
                        {order.eventTitle}
                      </Td>
                      <Td className="max-w-[140px] truncate text-xs text-muted-foreground">
                        {order.tierName}
                        {order.tableLabel ? ` · ${order.tableLabel}` : ""}
                      </Td>
                      <Td className="text-right font-semibold tabular-nums">
                        {order.quantity}
                      </Td>
                      <Td className="whitespace-nowrap text-right font-semibold tabular-nums">
                        {fmtNumber(Number(order.totalAmountMinor))} {order.currency}
                      </Td>
                      <Td className="whitespace-nowrap text-xs text-muted-foreground">
                        {formatBookingLabel(order.paymentMethod)}
                      </Td>
                      <Td>
                        <Badge tone={bookingStatusTone(order.status)} dot>
                          {formatBookingLabel(order.status)}
                        </Badge>
                      </Td>
                      <Td className="whitespace-nowrap text-xs text-muted-foreground">
                        {fmtDateTime(order.createdAt)}
                      </Td>
                      <Td className="text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => openDetailModal(order)}
                          >
                            <Eye className="h-3.5 w-3.5" /> View
                          </Button>
                          {canResend ? (
                            <Button
                              size="sm"
                              variant="primary"
                              onClick={() => openResendDialog(order)}
                              title="Resend official PDF tickets to attendee email"
                            >
                              <Mail className="h-3.5 w-3.5" /> Resend
                            </Button>
                          ) : null}
                        </div>
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          )
        ) : null}

        {/* Gate Check-In Log Tab */}
        {tab === "checkins" ? (
          filteredCheckIns.length === 0 ? (
            <EmptyState
              title="No door scans yet"
              description="Every ticket scan by event gate scanners appears here."
            />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Ticketed Event</Th>
                  <Th>Ticket Code</Th>
                  <Th>Gate</Th>
                  <Th>Scanner Staff</Th>
                  <Th>Result</Th>
                  <Th>Scanned At</Th>
                </tr>
              </thead>
              <tbody>
                {filteredCheckIns.slice(startIdx, startIdx + PAGE_SIZE).map((log) => (
                  <tr key={log.id}>
                    <Td className="max-w-[220px] truncate text-sm font-medium text-foreground">
                      {log.eventTitle}
                    </Td>
                    <Td className="font-mono text-xs font-semibold text-foreground">
                      {log.ticketCode ?? "—"}
                    </Td>
                    <Td className="text-xs text-muted-foreground">{log.gateName}</Td>
                    <Td className="text-sm font-medium text-foreground">{log.staffName}</Td>
                    <Td>
                      <Badge
                        tone={
                          log.action === "CHECK_IN"
                            ? "success"
                            : log.action === "CHECK_OUT"
                              ? "info"
                              : "danger"
                        }
                        dot
                      >
                        {formatBookingLabel(log.action)}
                      </Badge>
                    </Td>
                    <Td className="whitespace-nowrap text-xs text-muted-foreground">
                      {fmtDateTime(log.scannedAt)}
                      {log.syncedFromOffline ? (
                        <Badge tone="neutral" className="ml-2">
                          Offline sync
                        </Badge>
                      ) : null}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )
        ) : null}

        {/* Scanner Staff Tab */}
        {tab === "scanners" ? (
          filteredScanners.length === 0 ? (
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
                  <Th className="text-right">Total Scans</Th>
                  <Th>Last Login</Th>
                </tr>
              </thead>
              <tbody>
                {filteredScanners.slice(startIdx, startIdx + PAGE_SIZE).map((staff) => (
                  <tr key={staff.id}>
                    <Td>
                      <div className="flex items-center gap-2.5">
                        <Avatar name={staff.name || staff.email} className="h-7 w-7 shrink-0" />
                        <div className="min-w-0">
                          <span className="block truncate font-semibold text-foreground">
                            {staff.name}
                          </span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {staff.email}
                          </span>
                        </div>
                      </div>
                    </Td>
                    <Td>
                      <Badge tone={staff.status === "ACTIVE" ? "success" : "neutral"} dot>
                        {formatBookingLabel(staff.status)}
                      </Badge>
                    </Td>
                    <Td className="max-w-[280px] text-xs text-muted-foreground">
                      {staff.events.length ? (
                        <div className="flex flex-wrap gap-1">
                          {staff.events.slice(0, 3).map((ev) => (
                            <Badge key={ev} tone="neutral">
                              {ev}
                            </Badge>
                          ))}
                          {staff.events.length > 3 ? (
                            <Badge tone="info">+{staff.events.length - 3} more</Badge>
                          ) : null}
                        </div>
                      ) : (
                        "None assigned"
                      )}
                    </Td>
                    <Td className="text-right font-semibold tabular-nums">
                      {fmtNumber(staff.scansCount)}
                    </Td>
                    <Td className="whitespace-nowrap text-xs text-muted-foreground">
                      {staff.lastLoginAt ? fmtDateTime(staff.lastLoginAt) : "Never"}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )
        ) : null}

        <Pagination page={current} total={activeTotal} onPage={setPage} />
      </Card>

      {/* Ticket Booking Details Modal */}
      <Dialog
        open={selectedOrder !== null}
        onClose={() => (pending ? undefined : setSelectedOrder(null))}
        size="xl"
        title={selectedOrder ? `Booking ${selectedOrder.reference}` : "Ticket Booking"}
        description={selectedOrder?.eventTitle}
        footer={
          <Button
            variant="secondary"
            onClick={() => setSelectedOrder(null)}
            disabled={pending}
          >
            Close
          </Button>
        }
      >
        {selectedOrder ? (
          <div className="space-y-5">
            {modalNotice ? (
              <div
                role="status"
                className={cn(
                  "flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium",
                  modalNotice.ok
                    ? "border-success/25 bg-success-soft text-success"
                    : "border-destructive/25 bg-destructive-soft text-destructive",
                )}
              >
                <span className="flex items-center gap-2">
                  {modalNotice.ok ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                  ) : (
                    <ShieldAlert className="h-4 w-4 shrink-0" />
                  )}
                  {modalNotice.message}
                </span>
                <button
                  type="button"
                  className="underline"
                  onClick={() => setModalNotice(null)}
                >
                  Dismiss
                </button>
              </div>
            ) : null}

            {/* Status & Buyer Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/80 bg-surface/55 p-3.5">
              <div className="flex items-center gap-2.5">
                <Avatar
                  name={selectedOrder.userName}
                  src={selectedOrder.userAvatarUrl}
                  className="h-9 w-9 shrink-0"
                />
                <div className="min-w-0">
                  <Link
                    href={`/eventis/users/${selectedOrder.userId}`}
                    className="inline-flex items-center gap-1 text-sm font-semibold text-foreground hover:text-primary"
                  >
                    {selectedOrder.userName}
                    <ArrowUpRight className="h-3.5 w-3.5 text-primary" aria-hidden />
                  </Link>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                    {selectedOrder.userEmail ? (
                      <span className="inline-flex items-center gap-1">
                        <Mail className="h-3 w-3" aria-hidden />
                        {selectedOrder.userEmail}
                      </span>
                    ) : null}
                    {selectedOrder.userPhone ? (
                      <span className="inline-flex items-center gap-1">
                        <Phone className="h-3 w-3" aria-hidden />
                        {selectedOrder.userPhone}
                      </span>
                    ) : null}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <Badge tone={bookingStatusTone(selectedOrder.status)} dot>
                  {formatBookingLabel(selectedOrder.status)}
                </Badge>
                <Badge tone="neutral">
                  {formatBookingLabel(selectedOrder.paymentMethod)}
                </Badge>
              </div>
            </div>

            {/* Compact Booking Metadata Grid */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-border/70 bg-surface/40 p-3">
                <p className="text-[11px] font-medium text-muted-foreground">Total Paid</p>
                <p className="mt-1 text-sm font-bold tabular-nums text-foreground">
                  {fmtNumber(Number(selectedOrder.totalAmountMinor))} {selectedOrder.currency}
                </p>
              </div>
              <div className="rounded-xl border border-border/70 bg-surface/40 p-3">
                <p className="text-[11px] font-medium text-muted-foreground">Tier / Seat</p>
                <p className="mt-1 truncate text-sm font-semibold text-foreground">
                  {selectedOrder.tierName}
                  {selectedOrder.tableLabel ? ` · ${selectedOrder.tableLabel}` : ""}
                </p>
              </div>
              <div className="rounded-xl border border-border/70 bg-surface/40 p-3">
                <p className="text-[11px] font-medium text-muted-foreground">Booked</p>
                <p className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-foreground">
                  <CalendarDays className="h-3 w-3 text-primary" aria-hidden />
                  {fmtDateTime(selectedOrder.createdAt)}
                </p>
              </div>
              <div className="rounded-xl border border-border/70 bg-surface/40 p-3">
                <p className="text-[11px] font-medium text-muted-foreground">Paid At</p>
                <p className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-foreground">
                  <CreditCard className="h-3 w-3 text-success" aria-hidden />
                  {selectedOrder.paidAt ? fmtDateTime(selectedOrder.paidAt) : "Unpaid"}
                </p>
              </div>
            </div>

            {/* Issued Passes List */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Issued Ticket Passes ({selectedOrder.tickets.length})
                </h3>
                <span className="text-xs text-muted-foreground">
                  {selectedOrder.tickets.filter((t) => t.status === "CHECKED_IN").length} /{" "}
                  {selectedOrder.tickets.length || selectedOrder.quantity} checked in
                </span>
              </div>

              {selectedOrder.tickets.length === 0 ? (
                <p className="rounded-xl border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                  No individual passes issued for this order yet.
                </p>
              ) : (
                <div className="divide-y divide-border overflow-hidden rounded-xl border border-border">
                  {selectedOrder.tickets.map((pass) => (
                    <div
                      key={pass.id}
                      className="flex flex-wrap items-center justify-between gap-2 bg-surface/35 px-3.5 py-2.5 text-xs"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-semibold text-foreground">
                            {pass.code}
                          </span>
                          <Badge tone={passStatusTone(pass.status)} dot>
                            {formatBookingLabel(pass.status)}
                          </Badge>
                          {pass.isInside ? (
                            <Badge tone="success">Inside venue</Badge>
                          ) : null}
                        </div>
                        <p className="text-muted-foreground">
                          <span className="font-semibold text-foreground">
                            {pass.attendeeName}
                          </span>
                          {" · "}
                          {pass.tier}
                          {pass.seatLabel ? ` · Seat ${pass.seatLabel}` : ""}
                          {pass.tableLabel ? ` · ${pass.tableLabel}` : ""}
                          {pass.checkedInAt ? ` · Scanned ${fmtDateTime(pass.checkedInAt)}` : ""}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleCopyCode(pass.code)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-border bg-card px-2.5 py-1 text-xs font-semibold text-foreground transition-colors hover:border-primary/45 hover:text-primary"
                      >
                        {copiedCode === pass.code ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-success" aria-hidden /> Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" aria-hidden /> Copy code
                          </>
                        )}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Gate Scans (only when scans exist) */}
            {selectedOrderCheckIns.length > 0 ? (
              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Gate Scan Log ({selectedOrderCheckIns.length})
                </h3>
                <div className="divide-y divide-border overflow-hidden rounded-xl border border-border">
                  {selectedOrderCheckIns.map((log) => (
                    <div
                      key={log.id}
                      className="flex flex-wrap items-center justify-between gap-2 bg-surface/35 px-3.5 py-2 text-xs"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-semibold text-foreground">
                          {log.ticketCode}
                        </span>
                        <Badge
                          tone={
                            log.action === "CHECK_IN"
                              ? "success"
                              : log.action === "CHECK_OUT"
                                ? "info"
                                : "danger"
                          }
                        >
                          {formatBookingLabel(log.action)}
                        </Badge>
                        <span className="text-muted-foreground">
                          {log.gateName} · {log.staffName}
                        </span>
                      </div>
                      <span className="text-muted-foreground">
                        {fmtDateTime(log.scannedAt)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {/* Built-in Resend Tickets to Email Panel */}
            {selectedCanResend ? (
              <div className="rounded-xl border border-primary/25 bg-primary/5 p-3.5">
                <p className="text-xs font-semibold text-foreground">
                  Lost ticket? Resend official PDF tickets to email
                </p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  Sends the branded PDF passes and offline-scannable QR codes right away.
                </p>
                <div className="mt-2.5 flex flex-col gap-2 sm:flex-row">
                  <Input
                    type="email"
                    value={modalEmail}
                    onChange={(event) => setModalEmail(event.target.value)}
                    placeholder="attendee@example.com"
                    maxLength={255}
                    className="flex-1"
                  />
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={submitModalResend}
                    loading={pending}
                    className="shrink-0"
                  >
                    <Send className="h-3.5 w-3.5" /> Resend PDF Tickets
                  </Button>
                </div>
              </div>
            ) : null}

            {selectedOrder.refundReason ? (
              <div className="rounded-xl border border-destructive/25 bg-destructive-soft px-3.5 py-2.5 text-xs text-destructive">
                <span className="font-semibold">
                  {selectedOrder.refundedAt
                    ? `Refunded ${fmtDateTime(selectedOrder.refundedAt)}: `
                    : "Cancellation note: "}
                </span>
                {selectedOrder.refundReason}
              </div>
            ) : null}
          </div>
        ) : null}
      </Dialog>

      {/* Quick Resend Tickets to Email Dialog */}
      <Dialog
        open={resendTarget !== null}
        onClose={() => (pending ? undefined : setResendTarget(null))}
        title="Resend tickets to email"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setResendTarget(null)}
              disabled={pending}
            >
              Cancel
            </Button>
            <Button variant="primary" onClick={submitResend} loading={pending}>
              <Send className="h-3.5 w-3.5" /> Send PDF Tickets
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          {resendTarget ? (
            <p className="text-sm text-muted-foreground">
              Send the official PDF ticket(s) and QR codes for order{" "}
              <span className="font-mono font-semibold text-foreground">
                {resendTarget.reference}
              </span>{" "}
              (<span className="font-semibold text-foreground">{resendTarget.userName}</span>) to
              their inbox.
            </p>
          ) : null}
          <label className="block space-y-1 text-sm">
            Recipient email
            <Input
              type="email"
              value={resendEmail}
              onChange={(event) => setResendEmail(event.target.value)}
              placeholder="attendee@example.com"
              maxLength={255}
            />
          </label>
        </div>
      </Dialog>
    </div>
  );
}
