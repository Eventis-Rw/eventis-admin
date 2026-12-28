"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowUpRight,
  CalendarDays,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  DoorOpen,
  Mail,
  Phone,
  QrCode,
  RefreshCw,
  Send,
  ShieldAlert,
  Ticket,
  X,
} from "lucide-react";

import {
  bookingStatusTone,
  formatBookingLabel,
  type HydratedBookingOrder,
} from "@/components/eventis/bookings-table";
import {
  HorizontalBarChart,
  SemiCircleGauge,
  type CategoryBar,
} from "@/components/eventis/overview-charts";
import { PAGE_SIZE, Pagination } from "@/components/shared/pagination";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Input, SearchInput } from "@/components/ui/input";
import { Dialog } from "@/components/ui/overlay";
import { EmptyState } from "@/components/ui/states";
import { Table, Td, Th } from "@/components/ui/table";
import { resendBookingTicketsAction } from "@/lib/eventis/platform-actions";
import type { AdminBookingsPayload } from "@/lib/eventis/platform-data";
import { fmtDateTime, fmtNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

type CheckInRow = AdminBookingsPayload["recentCheckIns"][number];
type DetailTab = "passes" | "checkins";

function passTone(status: string): "success" | "info" | "danger" {
  if (status === "CHECKED_IN") return "info";
  if (status === "CANCELLED") return "danger";
  return "success";
}

export function BookingDetailView({
  order,
  checkIns,
  siblingOrders,
  canManage,
}: {
  order: HydratedBookingOrder;
  checkIns: CheckInRow[];
  siblingOrders: HydratedBookingOrder[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const [pending, startTransition] = useTransition();

  const [tab, setTab] = useState<DetailTab>("passes");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const [resendOpen, setResendOpen] = useState(false);
  const [resendEmail, setResendEmail] = useState(order.userEmail ?? "");
  const [notice, setNotice] = useState<{ ok: boolean; message: string } | null>(null);

  const metrics = useMemo(() => {
    const totalPasses = order.tickets.length || order.quantity;
    const issuedCount = order.tickets.filter((t) => t.status === "ISSUED").length;
    const checkedInCount = order.tickets.filter((t) => t.status === "CHECKED_IN").length;
    const cancelledCount = order.tickets.filter((t) => t.status === "CANCELLED").length;
    const insideCount = order.tickets.filter((t) => t.isInside).length;

    const checkInRate =
      totalPasses > 0 ? Math.round((checkedInCount / totalPasses) * 100) : 0;
    const insideRate =
      checkedInCount > 0 ? Math.round((insideCount / checkedInCount) * 100) : 0;
    const validRate =
      totalPasses > 0
        ? Math.round(((totalPasses - cancelledCount) / totalPasses) * 100)
        : 0;

    const passBars: CategoryBar[] = [
      { label: "Active / Issued", value: issuedCount, color: "var(--primary)" },
      { label: "Checked In", value: checkedInCount, color: "var(--success)" },
      { label: "Inside Venue", value: insideCount, color: "#38bdf8" },
      { label: "Cancelled", value: cancelledCount, color: "var(--destructive)" },
    ];

    return {
      totalPasses,
      issuedCount,
      checkedInCount,
      cancelledCount,
      insideCount,
      checkInRate,
      insideRate,
      validRate,
      passBars,
    };
  }, [order]);

  const needle = query.trim().toLowerCase();

  const filteredPasses = useMemo(
    () =>
      needle
        ? order.tickets.filter((t) =>
            [t.code, t.attendeeName, t.tier, t.seatLabel, t.tableLabel, t.status].some((v) =>
              v?.toLowerCase().includes(needle),
            ),
          )
        : order.tickets,
    [order.tickets, needle],
  );

  const filteredCheckIns = useMemo(
    () =>
      needle
        ? checkIns.filter((ci) =>
            [ci.ticketCode, ci.gateName, ci.staffName, ci.action].some((v) =>
              v?.toLowerCase().includes(needle),
            ),
          )
        : checkIns,
    [checkIns, needle],
  );

  const activeTotal = tab === "passes" ? filteredPasses.length : filteredCheckIns.length;
  const totalPages = Math.max(1, Math.ceil(activeTotal / PAGE_SIZE));
  const current = Math.min(page, totalPages);
  const startIdx = (current - 1) * PAGE_SIZE;

  const canResend =
    canManage &&
    order.status === "CONFIRMED" &&
    order.tickets.some((t) => t.status !== "CANCELLED");

  function handleCopy(code: string) {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(code);
      setCopiedCode(code);
      window.setTimeout(() => {
        setCopiedCode((prev) => (prev === code ? null : prev));
      }, 1800);
    }
  }

  function submitResend() {
    const recipient = resendEmail.trim();
    if (!recipient) {
      setNotice({ ok: false, message: "Enter a recipient email address." });
      return;
    }
    startTransition(async () => {
      const res = await resendBookingTicketsAction(order.id, recipient);
      setNotice({ ok: res.ok, message: res.message });
      if (res.ok) setResendOpen(false);
    });
  }

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/eventis/bookings"
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface/65 px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:border-primary/45 hover:text-primary"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> Bookings
          </Link>
          <Badge tone={bookingStatusTone(order.status)} dot>
            {formatBookingLabel(order.status)}
          </Badge>
          <Badge tone="neutral">{formatBookingLabel(order.paymentMethod)}</Badge>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => startRefresh(() => router.refresh())}
            disabled={refreshing}
          >
            <RefreshCw className={cn("h-3.5 w-3.5", refreshing && "animate-spin")} />
            Refresh
          </Button>
          {canResend ? (
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                setResendEmail(order.userEmail ?? "");
                setResendOpen(true);
              }}
            >
              <Mail className="h-3.5 w-3.5" /> Resend Tickets to Email
            </Button>
          ) : null}
        </div>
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

      {/* Hero Order Summary Card */}
      <Card className="p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">
              Ticket Booking
            </p>
            <h1 className="font-mono text-2xl font-bold tracking-tight text-foreground">
              {order.reference}
            </h1>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                <Ticket className="h-3.5 w-3.5 text-primary" aria-hidden />
                {order.eventTitle}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CalendarDays className="h-3.5 w-3.5 text-primary" aria-hidden />
                Booked {fmtDateTime(order.createdAt)}
              </span>
              {order.paidAt ? (
                <span className="inline-flex items-center gap-1.5">
                  <CreditCard className="h-3.5 w-3.5 text-success" aria-hidden />
                  Paid {fmtDateTime(order.paidAt)}
                </span>
              ) : null}
            </div>
          </div>

          <Link
            href={`/eventis/users/${order.userId}`}
            className="glass-panel inline-flex shrink-0 items-center gap-2.5 self-start rounded-full border py-1.5 pl-1.5 pr-3.5 transition-colors hover:border-primary/45"
          >
            <Avatar name={order.userName} src={order.userAvatarUrl} className="h-8 w-8" />
            <div className="min-w-0 text-left leading-tight">
              <p className="max-w-[170px] truncate text-xs font-semibold text-foreground">
                {order.userName}
              </p>
              <p className="text-[10.5px] text-muted-foreground">Ticket Buyer</p>
            </div>
            <ArrowUpRight className="h-3.5 w-3.5 text-primary" aria-hidden />
          </Link>
        </div>

        {/* 4 Order KPIs */}
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-border/70 bg-surface/55 p-3">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Order Total</span>
              <CreditCard className="h-3.5 w-3.5 text-primary" aria-hidden />
            </div>
            <p className="mt-1.5 text-xl font-bold tabular-nums text-foreground">
              {fmtNumber(Number(order.totalAmountMinor))}{" "}
              <span className="text-xs font-semibold text-muted-foreground">{order.currency}</span>
            </p>
          </div>

          <div className="rounded-xl border border-border/70 bg-surface/55 p-3">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Issued Passes</span>
              <Ticket className="h-3.5 w-3.5 text-primary" aria-hidden />
            </div>
            <p className="mt-1.5 text-xl font-bold tabular-nums text-foreground">
              {fmtNumber(metrics.totalPasses)}
            </p>
          </div>

          <div className="rounded-xl border border-border/70 bg-surface/55 p-3">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Checked In</span>
              <QrCode className="h-3.5 w-3.5 text-success" aria-hidden />
            </div>
            <p className="mt-1.5 text-xl font-bold tabular-nums text-foreground">
              {fmtNumber(metrics.checkedInCount)}{" "}
              <span className="text-xs font-semibold text-muted-foreground">
                / {fmtNumber(metrics.totalPasses)}
              </span>
            </p>
          </div>

          <div className="rounded-xl border border-border/70 bg-surface/55 p-3">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Inside Venue</span>
              <DoorOpen className="h-3.5 w-3.5 text-[#38bdf8]" aria-hidden />
            </div>
            <p className="mt-1.5 text-xl font-bold tabular-nums text-foreground">
              {fmtNumber(metrics.insideCount)}
            </p>
          </div>
        </div>

        {/* Contact & Seating Details */}
        <div className="mt-5 grid gap-3 border-t border-border/70 pt-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1">
            <p className="font-semibold uppercase tracking-wider text-muted-foreground">
              Tier &amp; Seating
            </p>
            <p className="font-medium text-foreground">
              {order.tierName}
              {order.sectionName ? ` · ${order.sectionName}` : ""}
              {order.tableLabel ? ` · ${order.tableLabel}` : ""}
            </p>
          </div>

          <div className="space-y-1">
            <p className="font-semibold uppercase tracking-wider text-muted-foreground">
              Delivery Email
            </p>
            <p className="inline-flex items-center gap-1.5 font-medium text-foreground">
              <Mail className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
              {order.userEmail ?? "—"}
            </p>
          </div>

          <div className="space-y-1">
            <p className="font-semibold uppercase tracking-wider text-muted-foreground">
              Attendee Phone
            </p>
            <p className="inline-flex items-center gap-1.5 font-medium text-foreground">
              <Phone className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
              {order.userPhone ?? "—"}
            </p>
          </div>

          <div className="space-y-1">
            <p className="font-semibold uppercase tracking-wider text-muted-foreground">
              Payment Method
            </p>
            <p className="font-medium text-foreground">
              {formatBookingLabel(order.paymentMethod)}
            </p>
          </div>
        </div>

        {order.refundReason ? (
          <div className="mt-4 rounded-xl border border-destructive/25 bg-destructive-soft px-4 py-3 text-xs text-destructive">
            <span className="font-semibold">
              {order.refundedAt ? `Refunded ${fmtDateTime(order.refundedAt)}: ` : "Cancellation note: "}
            </span>
            {order.refundReason}
          </div>
        ) : null}
      </Card>

      {/* Visual Gate & Pass Analytics */}
      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Gate Check-In Progress"
            description="Pass verification and active venue occupancy for this order"
          />
          <div className="p-5">
            <SemiCircleGauge
              percentage={metrics.checkInRate}
              label="Check-in rate"
              sublabel="Passes checked in"
              metrics={[
                { label: "Valid Passes", value: metrics.validRate, color: "var(--primary)" },
                { label: "Checked In at Gate", value: metrics.checkInRate, color: "var(--success)" },
                { label: "Currently Inside", value: metrics.insideRate, color: "#38bdf8" },
              ]}
            />
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Pass Status Breakdown"
            description="Distribution of issued, scanned, inside, and cancelled passes"
          />
          <div className="p-5">
            <HorizontalBarChart
              items={metrics.passBars}
              emptyLabel="No individual passes issued yet."
            />
          </div>
        </Card>
      </div>

      {/* Passes & Check-In Audit Card */}
      <Card>
        <div className="flex flex-col gap-3 border-b border-border p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setTab("passes");
                setPage(1);
              }}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors",
                tab === "passes"
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "border border-border bg-surface/60 text-muted-foreground hover:text-foreground",
              )}
            >
              <Ticket className="h-3.5 w-3.5" aria-hidden />
              Issued Passes
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 text-[10px] tabular-nums",
                  tab === "passes"
                    ? "bg-black/20 text-primary-foreground"
                    : "bg-card text-foreground",
                )}
              >
                {fmtNumber(order.tickets.length)}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setTab("checkins");
                setPage(1);
              }}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors",
                tab === "checkins"
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "border border-border bg-surface/60 text-muted-foreground hover:text-foreground",
              )}
            >
              <QrCode className="h-3.5 w-3.5" aria-hidden />
              Gate Scan Log
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 text-[10px] tabular-nums",
                  tab === "checkins"
                    ? "bg-black/20 text-primary-foreground"
                    : "bg-card text-foreground",
                )}
              >
                {fmtNumber(checkIns.length)}
              </span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <div className="w-full sm:w-64">
              <SearchInput
                aria-label="Search order passes"
                placeholder={
                  tab === "passes"
                    ? "Search pass code, attendee, seat…"
                    : "Search ticket code, gate, staff…"
                }
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
              />
            </div>
            {query ? (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setQuery("");
                  setPage(1);
                }}
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            ) : null}
          </div>
        </div>

        {tab === "passes" ? (
          filteredPasses.length === 0 ? (
            <EmptyState
              title="No ticket passes found"
              description="Issued passes for this order appear here once generated."
            />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Ticket Code</Th>
                  <Th>Attendee Name</Th>
                  <Th>Tier / Seat</Th>
                  <Th>Pass Status</Th>
                  <Th>Venue Presence</Th>
                  <Th>Checked In At</Th>
                  <Th className="text-right">Code</Th>
                </tr>
              </thead>
              <tbody>
                {filteredPasses.slice(startIdx, startIdx + PAGE_SIZE).map((pass) => (
                  <tr key={pass.id}>
                    <Td className="font-mono text-xs font-semibold text-foreground">
                      {pass.code}
                    </Td>
                    <Td>
                      <div className="flex items-center gap-2">
                        <Avatar name={pass.attendeeName} className="h-7 w-7 shrink-0" />
                        <span className="font-semibold text-foreground">{pass.attendeeName}</span>
                      </div>
                    </Td>
                    <Td className="text-xs text-muted-foreground">
                      {pass.tier}
                      {pass.seatLabel ? ` · Seat ${pass.seatLabel}` : ""}
                      {pass.tableLabel ? ` · ${pass.tableLabel}` : ""}
                    </Td>
                    <Td>
                      <Badge tone={passTone(pass.status)} dot>
                        {formatBookingLabel(pass.status)}
                      </Badge>
                    </Td>
                    <Td>
                      <Badge tone={pass.isInside ? "success" : "neutral"}>
                        {pass.isInside ? "Inside venue" : "Outside"}
                      </Badge>
                    </Td>
                    <Td className="whitespace-nowrap text-xs text-muted-foreground">
                      {pass.checkedInAt ? fmtDateTime(pass.checkedInAt) : "Not scanned yet"}
                    </Td>
                    <Td className="text-right">
                      <button
                        type="button"
                        onClick={() => handleCopy(pass.code)}
                        className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface/65 px-2.5 py-1 text-xs font-semibold text-foreground transition-colors hover:border-primary/45 hover:text-primary"
                      >
                        {copiedCode === pass.code ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-success" aria-hidden /> Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" aria-hidden /> Copy
                          </>
                        )}
                      </button>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )
        ) : filteredCheckIns.length === 0 ? (
          <EmptyState
            title="No gate scans recorded for this order"
            description="Every gate check-in and check-out for passes on this order appears here."
          />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Ticket Code</Th>
                <Th>Gate</Th>
                <Th>Scanner Staff</Th>
                <Th>Action</Th>
                <Th>Scanned At</Th>
              </tr>
            </thead>
            <tbody>
              {filteredCheckIns.slice(startIdx, startIdx + PAGE_SIZE).map((log) => (
                <tr key={log.id}>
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
        )}

        <Pagination page={current} total={activeTotal} onPage={setPage} />
      </Card>

      {/* Other Recent Orders by Same Buyer (max 5) */}
      {siblingOrders.length > 0 ? (
        <Card>
          <CardHeader
            title={`Other Recent Orders by ${order.userName}`}
            description="Up to 5 recent ticket bookings from the same buyer"
          />
          <Table>
            <thead>
              <tr>
                <Th>Order Code</Th>
                <Th>Ticketed Event</Th>
                <Th className="text-right">Qty</Th>
                <Th className="text-right">Total</Th>
                <Th>Status</Th>
                <Th>Booked</Th>
                <Th className="text-right">Tickets</Th>
              </tr>
            </thead>
            <tbody>
              {siblingOrders.map((item) => (
                <tr key={item.id}>
                  <Td className="font-mono text-xs font-semibold text-primary">
                    <Link href={`/eventis/bookings/${item.id}`} className="hover:underline">
                      {item.reference}
                    </Link>
                  </Td>
                  <Td className="max-w-[220px] truncate text-sm font-medium">
                    {item.eventTitle}
                  </Td>
                  <Td className="text-right tabular-nums">{item.quantity}</Td>
                  <Td className="whitespace-nowrap text-right font-semibold tabular-nums">
                    {fmtNumber(Number(item.totalAmountMinor))} {item.currency}
                  </Td>
                  <Td>
                    <Badge tone={bookingStatusTone(item.status)} dot>
                      {formatBookingLabel(item.status)}
                    </Badge>
                  </Td>
                  <Td className="whitespace-nowrap text-xs text-muted-foreground">
                    {fmtDateTime(item.createdAt)}
                  </Td>
                  <Td className="text-right">
                    <Link
                      href={`/eventis/bookings/${item.id}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface/65 px-2.5 py-1 text-xs font-semibold text-foreground transition-colors hover:border-primary/45 hover:text-primary"
                    >
                      View
                    </Link>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
      ) : null}

      {/* Resend Tickets to Email Dialog */}
      <Dialog
        open={resendOpen}
        onClose={() => (pending ? undefined : setResendOpen(false))}
        title="Resend tickets to email"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setResendOpen(false)}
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
          <p className="text-sm text-muted-foreground">
            Send the official event-branded PDF tickets and QR codes for{" "}
            <span className="font-mono font-semibold text-foreground">{order.reference}</span>{" "}
            directly to the attendee&rsquo;s email address.
          </p>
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
