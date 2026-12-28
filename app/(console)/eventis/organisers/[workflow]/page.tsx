import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { AdminActionForm } from "@/components/eventis/admin-action-form";
import { OrganisationOverviewPanel } from "@/components/eventis/organisation-overview-panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { apiFetch, toResult } from "@/lib/api";
import { loadAutomaticPaymentsBatch } from "@/lib/automatic-payments/data";
import { USE_MOCK_DATA } from "@/lib/config";
import { loadConsoleAccess } from "@/lib/eventis/console-access";
import { reviewOrganiser } from "@/lib/eventis/console-actions";
import { organiserWorkflows, type OrganiserWorkflow } from "@/lib/eventis/console-settings";
import { loadEvents, loadUsers } from "@/lib/eventis/data";
import {
  loadAdminBookings,
  loadAdminStories,
  loadOrganisations,
  loadUserOverview,
} from "@/lib/eventis/platform-data";
import { fmtNumber } from "@/lib/format";
import { loadManualPaymentsPage } from "@/lib/manual-payments/data";
import { requireAdmin } from "@/lib/session";

type WorkflowRow = {
  id: string;
  status: string;
  legalName?: string;
  registrationNumber?: string;
  representativeName?: string;
  paymentWebsite?: string;
  documentKey?: string;
  rejectionReason?: string;
  eventId?: string;
  eventTitle?: string;
  placement?: string;
  durationDays?: number;
  organiser?: string;
  plan?: { name: string };
  payment?: { reference: string; status: string; amountMinor: string; currency: string };
};

function statusTone(status: string): "success" | "warning" | "danger" | "info" | "neutral" {
  const s = status.toUpperCase();
  if (s === "VERIFIED" || s === "APPROVED" || s === "ACTIVE") return "success";
  if (s === "PENDING" || s === "REQUESTED") return "warning";
  if (s === "REJECTED" || s === "EXPIRED" || s === "CANCELLED") return "danger";
  return "neutral";
}

function currentTimestamp(): number {
  return Date.now();
}

function formatStatus(raw: string): string {
  return raw
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function details(row: WorkflowRow, workflow: OrganiserWorkflow) {
  if (workflow === "verification")
    return [
      ["Registration number", row.registrationNumber],
      ["Representative", row.representativeName],
      ["Payment website", row.paymentWebsite],
      ["Document reference", row.documentKey],
    ];
  if (workflow === "promotions")
    return [
      ["Event ID", row.eventId],
      ["Placement", row.placement?.replaceAll("_", " ")],
      ["Duration", row.durationDays ? `${row.durationDays} days` : undefined],
    ];
  return [
    ["Plan", row.plan?.name],
    ["Payment reference", row.payment?.reference],
    ["Payment status", row.payment?.status ? formatStatus(row.payment.status) : undefined],
    [
      "Amount",
      row.payment
        ? `${fmtNumber(Number(row.payment.amountMinor))} ${row.payment.currency}`
        : undefined,
    ],
  ];
}

export default async function OrganiserWorkflowOrDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ workflow: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const [{ workflow: slug }, query, { token }] = await Promise.all([
    params,
    searchParams,
    requireAdmin(),
  ]);

  // If slug is NOT one of the 3 named workflow pages, render the full Organisation Overview page.
  if (!Object.hasOwn(organiserWorkflows, slug)) {
    const access = await loadConsoleAccess(token);
    const unrestricted = !access || access.unrestricted;
    const canManagePayments =
      unrestricted || Boolean(access?.permissions.includes("subscriptions:activate"));
    const canReadBookings =
      unrestricted || Boolean(access?.permissions.includes("bookings:read"));
    const canReadStories =
      unrestricted || Boolean(access?.permissions.includes("stories:manage"));
    const canReadAutoPayments =
      unrestricted || Boolean(access?.permissions.includes("payments:subscriptions:manage"));

    const [orgsRes, eventsRes, usersRes, bookingsRes, storiesRes, paymentsRes, autoPaymentsRes] =
      await Promise.all([
        loadOrganisations(token),
        loadEvents(token),
        loadUsers(token),
        canReadBookings ? loadAdminBookings(token) : Promise.resolve(null),
        canReadStories ? loadAdminStories(token) : Promise.resolve(null),
        !USE_MOCK_DATA
          ? loadManualPaymentsPage(token, { platform: "organiser", page: 1, limit: 100 })
          : Promise.resolve(null),
        !USE_MOCK_DATA && canReadAutoPayments
          ? loadAutomaticPaymentsBatch(token, "organiser", { page: 1, limit: 100 })
          : Promise.resolve(null),
      ]);

    if (!orgsRes.ok) return <ErrorState message={orgsRes.error} />;
    const organisation = orgsRes.data.find((org) => org.id === slug);
    if (!organisation) notFound();

    const ownerOverviewRes = await loadUserOverview(token, organisation.owner.id);
    const ownerUser = usersRes.ok
      ? usersRes.data.find((u) => u.id === organisation.owner.id) ?? null
      : null;

    const orgEvents = eventsRes.ok
      ? eventsRes.data.items.filter((ev) => ev.poster_id === organisation.owner.id)
      : [];
    const orgEventIds = new Set(orgEvents.map((e) => e.id));

    const orgStories = storiesRes?.ok
      ? storiesRes.data.items.filter(
          (st) =>
            st.userId === organisation.owner.id ||
            (st.organisationName &&
              st.organisationName.trim().toLowerCase() ===
                organisation.name.trim().toLowerCase()),
        )
      : [];

    const orgOrders = bookingsRes?.ok
      ? bookingsRes.data.orders.filter((o) => orgEventIds.has(o.eventId))
      : [];
    const ordersCount = orgOrders.length;
    const confirmedOrdersCount = orgOrders.filter((o) => o.status === "CONFIRMED").length;
    const allPasses = orgOrders.flatMap((o) => o.tickets);
    const checkedInPassesCount = allPasses.filter((t) => t.status === "CHECKED_IN").length;
    const totalPassesCount =
      allPasses.length > 0
        ? allPasses.length
        : orgOrders.reduce((sum, o) => sum + (o.quantity || 0), 0);

    const organiserPayments = paymentsRes?.ok
      ? paymentsRes.data.items.filter((p) => p.user.id === organisation.owner.id)
      : [];
    const organiserAutoPayments = autoPaymentsRes?.ok
      ? autoPaymentsRes.data.items.filter((p) => p.user.id === organisation.owner.id)
      : [];

    const nowMs = currentTimestamp();
    const ownerSubs = ownerOverviewRes.ok
      ? ownerOverviewRes.data.organiserSubscriptions
      : [];
    const activeSub =
      ownerSubs.find((s) => s.status === "ACTIVE") ?? ownerSubs[0] ?? null;
    const subDaysLeft = (() => {
      if (!activeSub?.expiresAt) return null;
      const target = Date.parse(activeSub.expiresAt);
      if (Number.isNaN(target)) return null;
      const diff = target - nowMs;
      return diff >= 0
        ? Math.ceil(diff / 86_400_000)
        : -Math.ceil(Math.abs(diff) / 86_400_000);
    })();

    return (
      <OrganisationOverviewPanel
        organisation={organisation}
        ownerAvatarUrl={ownerUser?.avatarUrl ?? null}
        events={orgEvents}
        stories={orgStories}
        ordersSummary={{
          total: ordersCount,
          confirmed: confirmedOrdersCount,
          totalPasses: totalPassesCount,
          checkedInPasses: checkedInPassesCount,
        }}
        activeSubDaysLeft={subDaysLeft}
        ownerOverview={ownerOverviewRes.ok ? ownerOverviewRes.data : null}
        manualPayments={organiserPayments}
        automaticPayments={organiserAutoPayments}
        canManagePayments={canManagePayments}
      />
    );
  }

  const workflow = slug as OrganiserWorkflow;
  const definition = organiserWorkflows[workflow];
  if (USE_MOCK_DATA)
    return (
      <EmptyState
        title={definition.title}
        description="Switch to API mode to manage these records."
      />
    );
  const requested = Number(query.page);
  const page =
    Number.isSafeInteger(requested) && requested > 0 && requested <= 10_000 ? requested : 1;
  const limit = 10;
  const result = await toResult(() =>
    apiFetch<{ items: WorkflowRow[]; total: number }>(definition.endpoint, {
      token,
      query: { page, limit },
    }),
  );
  const url = `/eventis/organisers/${workflow}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2.5">
        <Link
          href="/eventis/organisers"
          className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface/65 px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:border-primary/45 hover:text-primary"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> Organisers
        </Link>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">{definition.title}</h1>
        {result.ok ? (
          <Badge tone="neutral">{fmtNumber(result.data.total)} records</Badge>
        ) : null}
      </div>

      {!result.ok ? (
        <ErrorState message={result.error} />
      ) : (
        <>
          {result.data.items.length === 0 ? (
            <Card className="p-8">
              <EmptyState title={`No ${definition.title.toLowerCase()} records yet`} />
            </Card>
          ) : null}

          <div className="grid gap-4">
            {result.data.items.map((row) => {
              const canReview =
                workflow === "verification"
                  ? row.status === "PENDING"
                  : workflow === "promotions" && row.status === "REQUESTED";
              const canActivate =
                workflow === "subscriptions"
                  ? row.status === "PENDING"
                  : workflow === "promotions" && row.status === "APPROVED";

              return (
                <Card key={row.id}>
                  <CardHeader
                    title={row.legalName || row.eventTitle || row.organiser || row.id}
                    action={
                      <Badge tone={statusTone(row.status)} dot>
                        {formatStatus(row.status)}
                      </Badge>
                    }
                  />
                  <div className="space-y-4 p-5">
                    <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
                      {[...details(row, workflow), ["Rejection reason", row.rejectionReason]]
                        .filter(([, value]) => value)
                        .map(([label, value]) => (
                          <div
                            key={label}
                            className="rounded-xl border border-border/70 bg-surface/40 p-3"
                          >
                            <dt className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                              {label}
                            </dt>
                            <dd className="mt-1 break-all text-xs font-semibold text-foreground">
                              {value}
                            </dd>
                          </div>
                        ))}
                    </dl>
                    {canReview || canActivate ? (
                      <div className="rounded-xl border border-primary/25 bg-primary/5 p-4">
                        <AdminActionForm
                          key={row.status}
                          action={reviewOrganiser.bind(null, workflow, row.id)}
                        >
                          {canReview ? (
                            <>
                              <label className="block max-w-lg space-y-1 text-xs">
                                Reason for rejection (required when rejecting)
                                <Input name="rejectionReason" maxLength={2000} />
                              </label>
                              <div className="flex flex-wrap gap-2">
                                <Button
                                  type="submit"
                                  name="operation"
                                  value="approve"
                                  variant="success"
                                >
                                  Approve
                                </Button>
                                <Button
                                  type="submit"
                                  name="operation"
                                  value="reject"
                                  variant="destructive"
                                >
                                  Reject
                                </Button>
                              </div>
                            </>
                          ) : (
                            <>
                              {workflow === "subscriptions" ? (
                                <label className="flex items-start gap-2 text-xs text-foreground">
                                  <input
                                    type="checkbox"
                                    name="paymentConfirmed"
                                    required
                                    className="mt-0.5"
                                  />
                                  I verified the payment. Activation starts the subscription and
                                  records the linked payment as successful.
                                </label>
                              ) : null}
                              <Button
                                type="submit"
                                name="operation"
                                value="activate"
                                variant="primary"
                              >
                                Activate
                              </Button>
                            </>
                          )}
                        </AdminActionForm>
                      </div>
                    ) : null}
                  </div>
                </Card>
              );
            })}
          </div>

          {result.data.total > limit ? (
            <nav
              aria-label="Result pages"
              className="flex items-center justify-between rounded-xl border border-border bg-card px-4 py-3 text-xs font-semibold"
            >
              <div>
                {page > 1 ? (
                  <Link
                    href={`${url}?page=${page - 1}`}
                    className="rounded-lg border border-border bg-surface/65 px-3 py-1.5 text-foreground hover:border-primary/45 hover:text-primary"
                  >
                    Previous
                  </Link>
                ) : (
                  <span className="text-muted-foreground">Previous</span>
                )}
              </div>
              <span className="text-muted-foreground">
                Page {page} of {Math.max(1, Math.ceil(result.data.total / limit))}
              </span>
              <div>
                {page * limit < result.data.total && page < 10_000 ? (
                  <Link
                    href={`${url}?page=${page + 1}`}
                    className="rounded-lg border border-border bg-surface/65 px-3 py-1.5 text-foreground hover:border-primary/45 hover:text-primary"
                  >
                    Next
                  </Link>
                ) : (
                  <span className="text-muted-foreground">Next</span>
                )}
              </div>
            </nav>
          ) : null}
        </>
      )}
    </div>
  );
}
