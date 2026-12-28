import type { Metadata } from "next";

import {
  OrganisersTable,
  type OrganiserSubscriptionInfo,
  type UnifiedOrganiserRow,
} from "@/components/eventis/organisers-table";
import { SectionTabs } from "@/components/shared/section-tabs";
import { ErrorState } from "@/components/ui/states";
import { apiFetch, toResult } from "@/lib/api";
import { loadAutomaticPaymentsBatch } from "@/lib/automatic-payments/data";
import type { AdminPaymentItem } from "@/lib/automatic-payments/types";
import { USE_MOCK_DATA } from "@/lib/config";
import { loadConsoleAccess } from "@/lib/eventis/console-access";
import { loadEvents } from "@/lib/eventis/data";
import { loadOrganiserQueueCounts } from "@/lib/eventis/organiser-counts";
import { indexOrganisationsByOwner, resolveOrganiserKind } from "@/lib/eventis/organiser-kind";
import { loadEnrichedUsers, loadOrganisations } from "@/lib/eventis/platform-data";
import { fullName } from "@/lib/format";
import { loadManualPaymentsPage } from "@/lib/manual-payments/data";
import { PROVIDER_LABEL, type ManualPaymentAdmin } from "@/lib/manual-payments/types";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Organisers" };

type AdminSubscriptionRow = {
  id: string;
  userId: string;
  status: string;
  startsAt: string | null;
  expiresAt: string | null;
  postsRemaining: number | null;
  createdAt: string;
  plan?: { name?: string | null; interval?: string | null } | null;
};

function currentTimestamp(): number {
  return Date.now();
}

function computeDaysLeft(expiresAt: string | null, nowMs: number): number | null {
  if (!expiresAt) return null;
  const targetMs = Date.parse(expiresAt);
  if (Number.isNaN(targetMs)) return null;
  const diffMs = targetMs - nowMs;
  if (diffMs >= 0) {
    return Math.ceil(diffMs / 86_400_000);
  }
  return -Math.ceil(Math.abs(diffMs) / 86_400_000);
}

export default async function OrganisersPage() {
  const { token } = await requireAdmin();
  const access = await loadConsoleAccess(token);
  const unrestricted = !access || access.unrestricted;
  const canVerify = unrestricted || Boolean(access?.permissions.includes("organisers:verify"));
  const canReadSubscriptions =
    unrestricted || Boolean(access?.permissions.includes("subscriptions:activate"));
  const canReadAutoPayments =
    unrestricted || Boolean(access?.permissions.includes("payments:subscriptions:manage"));

  const [
    users,
    events,
    organisations,
    verificationsRes,
    paymentsRes,
    autoPaymentsRes,
    subscriptionsRes,
    queueCounts,
  ] = await Promise.all([
      loadEnrichedUsers(token),
      loadEvents(token),
      loadOrganisations(token),
      !USE_MOCK_DATA && canVerify
        ? toResult(() =>
            apiFetch<{ items: { organisationId?: string }[]; total: number }>(
              "/admin/business-verifications",
              { token, query: { page: 1, limit: 100 } },
            ),
          )
        : Promise.resolve(null),
      !USE_MOCK_DATA
        ? toResult(async () => {
            const items: ManualPaymentAdmin[] = [];
            let total = 0;
            for (let page = 1; page <= 5; page += 1) {
              const res = await loadManualPaymentsPage(token, {
                platform: "organiser",
                page,
                limit: 100,
              });
              if (!res.ok) throw new Error(res.error);
              items.push(...res.data.items);
              total = res.data.total;
              if (items.length >= total || res.data.items.length === 0) break;
            }
            return items;
          })
        : Promise.resolve(null),
      !USE_MOCK_DATA && canReadAutoPayments
        ? toResult(async () => {
            const items: AdminPaymentItem[] = [];
            let total = 0;
            for (let page = 1; page <= 5; page += 1) {
              const res = await loadAutomaticPaymentsBatch(token, "organiser", {
                page,
                limit: 100,
              });
              if (!res.ok) throw new Error(res.error);
              items.push(...res.data.items);
              total = res.data.total;
              if (items.length >= total || res.data.items.length === 0) break;
            }
            return items;
          })
        : Promise.resolve(null),
      !USE_MOCK_DATA && canReadSubscriptions
        ? toResult(async () => {
            const items: AdminSubscriptionRow[] = [];
            let total = 0;
            for (let page = 1; page <= 5; page += 1) {
              const res = await apiFetch<{ items: AdminSubscriptionRow[]; total: number }>(
                "/admin/organiser-subscriptions",
                { token, query: { page, limit: 100 } },
              );
              items.push(...res.items);
              total = res.total;
              if (items.length >= total || res.items.length === 0) break;
            }
            return items;
          })
        : Promise.resolve(null),
      USE_MOCK_DATA
        ? Promise.resolve({ pendingApplications: 0, pendingRenewals: 0 })
        : loadOrganiserQueueCounts(token),
    ]);

  const nowMs = currentTimestamp();

  // Pick the most relevant subscription per user (ACTIVE first, then latest created)
  const subByUser = new Map<string, AdminSubscriptionRow>();
  if (subscriptionsRes?.ok) {
    for (const sub of subscriptionsRes.data) {
      const existing = subByUser.get(sub.userId);
      if (!existing) {
        subByUser.set(sub.userId, sub);
        continue;
      }
      const existingActive = existing.status === "ACTIVE";
      const nextActive = sub.status === "ACTIVE";
      if (nextActive && !existingActive) {
        subByUser.set(sub.userId, sub);
      } else if (nextActive === existingActive) {
        const existingTs = Date.parse(existing.expiresAt ?? existing.createdAt);
        const nextTs = Date.parse(sub.expiresAt ?? sub.createdAt);
        if (nextTs > existingTs) subByUser.set(sub.userId, sub);
      }
    }
  }

  const pendingPaymentsByUser = new Map<string, number>();
  const latestPaymentByUser = new Map<
    string,
    { channel: "manual" | "automatic"; providerLabel: string; settled: boolean; ts: number }
  >();

  function considerPayment(
    userId: string,
    candidate: { channel: "manual" | "automatic"; providerLabel: string; settled: boolean; ts: number },
  ) {
    const prev = latestPaymentByUser.get(userId);
    if (!prev) {
      latestPaymentByUser.set(userId, candidate);
      return;
    }
    if (candidate.settled && !prev.settled) {
      latestPaymentByUser.set(userId, candidate);
    } else if (candidate.settled === prev.settled && candidate.ts > prev.ts) {
      latestPaymentByUser.set(userId, candidate);
    }
  }

  if (paymentsRes?.ok) {
    for (const p of paymentsRes.data) {
      if (p.status === "pending" || p.status === "under_review") {
        pendingPaymentsByUser.set(p.user.id, (pendingPaymentsByUser.get(p.user.id) ?? 0) + 1);
      }
      considerPayment(p.user.id, {
        channel: "manual",
        providerLabel: PROVIDER_LABEL[p.payment_method.provider] ?? p.payment_method.provider,
        settled: p.status === "approved",
        ts: Date.parse(p.reviewed_at ?? p.created_at) || 0,
      });
    }
  }

  if (autoPaymentsRes?.ok) {
    for (const p of autoPaymentsRes.data) {
      considerPayment(p.user.id, {
        channel: "automatic",
        providerLabel: p.payment_method === "mtn_momo" ? "Paypack · MTN" : "Paypack · Airtel",
        settled: p.payment_status === "succeeded",
        ts: Date.parse(p.paid_at ?? p.created_at) || 0,
      });
    }
  }

  const businessVerifiedOrgIds = new Set(
    (verificationsRes?.ok ? verificationsRes.data.items : [])
      .map((v) => v.organisationId)
      .filter((id): id is string => Boolean(id)),
  );

  const orgList = organisations.ok ? organisations.data : [];
  const orgsByOwner = indexOrganisationsByOwner(orgList);

  const unifiedRows: UnifiedOrganiserRow[] = (users.ok ? users.data : [])
    .filter((user) => user.accountType === "POSTER")
    .map((user) => {
      const ownedOrgs = orgsByOwner.get(user.id) ?? [];
      const primaryOrg = ownedOrgs[0] ?? null;
      const hasBusinessFiling = ownedOrgs.some((o) => businessVerifiedOrgIds.has(o.id));
      const resolvedKind = hasBusinessFiling
        ? "BUSINESS"
        : resolveOrganiserKind(user, orgsByOwner);
      const mine = events.ok ? events.data.items.filter((ev) => ev.poster_id === user.id) : [];

      const rawSub = subByUser.get(user.id);
      const subscription: OrganiserSubscriptionInfo | null = rawSub
        ? {
            planName: rawSub.plan?.name ?? primaryOrg?.owner.activePlan ?? "Organiser plan",
            status: rawSub.status,
            expiresAt: rawSub.expiresAt,
            daysLeft: computeDaysLeft(rawSub.expiresAt, nowMs),
            postsRemaining: rawSub.postsRemaining,
          }
        : primaryOrg?.owner.activePlan
          ? {
              planName: primaryOrg.owner.activePlan,
              status: "ACTIVE",
              expiresAt: null,
              daysLeft: null,
              postsRemaining: null,
            }
          : null;

      const latestPayment = latestPaymentByUser.get(user.id) ?? null;

      return {
        id: primaryOrg?.id ?? user.id,
        detailHref: primaryOrg
          ? `/eventis/organisers/${primaryOrg.id}`
          : `/eventis/users/${user.id}`,
        ownerId: user.id,
        organisationId: primaryOrg?.id ?? null,
        displayName:
          primaryOrg?.name ??
          (resolvedKind === "BUSINESS"
            ? user.organizationName ?? fullName(user)
            : fullName(user)),
        ownerName: fullName(user),
        email: user.email ?? primaryOrg?.owner.email ?? null,
        phone: user.phone ?? primaryOrg?.owner.phone ?? null,
        avatarUrl: primaryOrg?.logoUrl ?? user.avatarUrl ?? null,
        ownerAvatarUrl: user.avatarUrl ?? null,
        location: primaryOrg?.location ?? user.location ?? null,
        kind: resolvedKind,
        activePlan: subscription?.planName ?? primaryOrg?.owner.activePlan ?? null,
        subscription,
        paymentChannel: latestPayment?.channel ?? null,
        paymentProviderLabel: latestPayment?.providerLabel ?? null,
        eventsCount: Math.max(primaryOrg?.eventsCount ?? 0, mine.length),
        publishedEventsCount: mine.filter((e) => e.status === "published").length,
        storiesCount: primaryOrg?.storiesCount ?? 0,
        membersCount: primaryOrg?.membersCount ?? 1,
        status: user.status,
        verified: primaryOrg ? primaryOrg.verificationStatus !== "REJECTED" : true,
        pendingRenewalsCount: pendingPaymentsByUser.get(user.id) ?? 0,
        createdAt: primaryOrg?.createdAt ?? user.createdAt,
      };
    });

  if (!users.ok && (unrestricted || access?.permissions.includes("users:read"))) {
    return <ErrorState message={users.error} />;
  }

  return (
    <div className="space-y-6">
      <SectionTabs
        ariaLabel="Organisers sections"
        tabs={[
          { label: "Organisers", href: "/eventis/organisers" },
          {
            label: "Applications",
            href: "/eventis/organisers/applications",
            count: queueCounts.pendingApplications,
            highlight: true,
          },
          {
            label: "Renewals",
            href: "/eventis/organisers/renewals",
            count: queueCounts.pendingRenewals,
            highlight: true,
          },
        ]}
      />
      <OrganisersTable rows={unifiedRows} eventsAvailable={events.ok} />
    </div>
  );
}
