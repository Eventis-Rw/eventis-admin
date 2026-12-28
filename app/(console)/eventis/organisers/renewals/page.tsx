import type { Metadata } from "next";

import type { OrganiserApplicationRow } from "@/components/eventis/organiser-applications-view";
import {
  OrganiserRenewalsView,
  type OrganiserRenewalRow,
  type RenewalBucket,
} from "@/components/eventis/organiser-renewals-view";
import { SectionTabs } from "@/components/shared/section-tabs";
import { ErrorState } from "@/components/ui/states";
import { apiFetch, toResult } from "@/lib/api";
import { loadAutomaticPaymentsBatch } from "@/lib/automatic-payments/data";
import type { AdminPaymentItem } from "@/lib/automatic-payments/types";
import { USE_MOCK_DATA } from "@/lib/config";
import { loadConsoleAccess } from "@/lib/eventis/console-access";
import { loadOrganiserQueueCounts } from "@/lib/eventis/organiser-counts";
import { indexOrganisationsByOwner } from "@/lib/eventis/organiser-kind";
import {
  loadEnrichedUsers,
  loadOrganisations,
  type EnrichedAdminUser,
} from "@/lib/eventis/platform-data";
import { fullName } from "@/lib/format";
import { loadManualPaymentsPage } from "@/lib/manual-payments/data";
import {
  PROVIDER_LABEL,
  STATUS_LABEL,
  type ManualPaymentAdmin,
} from "@/lib/manual-payments/types";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Subscription Renewals" };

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
  return diffMs >= 0
    ? Math.ceil(diffMs / 86_400_000)
    : -Math.ceil(Math.abs(diffMs) / 86_400_000);
}

function manualBucket(status: ManualPaymentAdmin["status"]): RenewalBucket {
  if (status === "approved") return "approved";
  if (status === "rejected") return "rejected";
  return "pending";
}

function autoBucket(status: string): RenewalBucket {
  const s = status.toUpperCase();
  if (s === "SUCCEEDED" || s === "PAID" || s === "COMPLETED") return "approved";
  if (s === "FAILED" || s === "EXPIRED" || s === "CANCELLED") return "rejected";
  return "pending";
}

function formatAutoStatus(raw: string): string {
  return raw
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function bucketRank(bucket: RenewalBucket): number {
  if (bucket === "pending") return 0;
  if (bucket === "approved") return 1;
  return 2;
}

export default async function OrganiserRenewalsPage() {
  const { token } = await requireAdmin();
  const access = await loadConsoleAccess(token);
  const unrestricted = !access || access.unrestricted;
  const canManage =
    unrestricted || Boolean(access?.permissions.includes("subscriptions:activate"));
  const canReadAuto =
    unrestricted || Boolean(access?.permissions.includes("payments:subscriptions:manage"));

  const [usersRes, orgsRes, appsRes, manualRes, autoRes, subsRes, queueCounts] =
    await Promise.all([
    loadEnrichedUsers(token),
    loadOrganisations(token),
    !USE_MOCK_DATA
      ? toResult(async () => {
          const items: OrganiserApplicationRow[] = [];
          let total = 0;
          for (let page = 1; page <= 10; page += 1) {
            const res = await apiFetch<{ items: OrganiserApplicationRow[]; total: number }>(
              "/admin/organiser-applications",
              { token, query: { page, limit: 100 } },
            );
            items.push(...res.items);
            total = res.total;
            if (items.length >= total || res.items.length === 0) break;
          }
          return items;
        })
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
    !USE_MOCK_DATA && canReadAuto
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
    !USE_MOCK_DATA && canManage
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

  if (manualRes && !manualRes.ok && (!autoRes || !autoRes.ok)) {
    return <ErrorState message={manualRes.error} />;
  }

  // Initial organiser application payment IDs — those belong in Applications, not Renewals
  const applicationManualPaymentIds = new Set<string>();
  const applicationAutoPaymentIds = new Set<string>();
  if (appsRes?.ok) {
    for (const app of appsRes.data) {
      if (app.payment?.id) applicationManualPaymentIds.add(app.payment.id);
      if (app.automaticPayment?.id) applicationAutoPaymentIds.add(app.automaticPayment.id);
    }
  }

  const usersById = new Map<string, EnrichedAdminUser>();
  if (usersRes.ok) {
    for (const u of usersRes.data) usersById.set(u.id, u);
  }

  const orgsByOwner = indexOrganisationsByOwner(orgsRes.ok ? orgsRes.data : []);

  const subByUser = new Map<string, AdminSubscriptionRow>();
  if (subsRes?.ok) {
    for (const sub of subsRes.data) {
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

  const nowMs = currentTimestamp();
  const rows: OrganiserRenewalRow[] = [];

  if (manualRes?.ok) {
    for (const p of manualRes.data) {
      if (applicationManualPaymentIds.has(p.id)) continue;
      const bucket = manualBucket(p.status);
      if (bucket === "approved") continue;
      const user = usersById.get(p.user.id);
      const primaryOrg = (orgsByOwner.get(p.user.id) ?? [])[0] ?? null;
      const sub = subByUser.get(p.user.id);
      const ownerName =
        (user ? fullName(user) : null) ||
        p.user.display_name ||
        p.user.email ||
        "Organiser";

      rows.push({
        id: `manual:${p.id}`,
        paymentId: p.id,
        channel: "manual",
        reference: p.reference,
        providerLabel:
          PROVIDER_LABEL[p.payment_method.provider] ?? p.payment_method.provider,
        receivingAccount: p.payment_method.phone_number || null,
        planName: p.plan?.name || "Organiser plan",
        amountMinor: p.amount_minor,
        currency: p.currency,
        statusRaw: p.status,
        statusLabel: STATUS_LABEL[p.status] ?? p.status,
        bucket,
        receiptUploadId: p.receipt_upload_id,
        rejectionReason: p.rejection_reason,
        createdAt: p.created_at,
        settledAt: p.reviewed_at,
        organiserName: primaryOrg?.name ?? user?.organizationName ?? ownerName,
        ownerName,
        ownerEmail: user?.email ?? p.user.email ?? null,
        ownerPhone: user?.phone ?? null,
        avatarUrl: primaryOrg?.logoUrl ?? user?.avatarUrl ?? null,
        ownerAvatarUrl: user?.avatarUrl ?? null,
        detailHref: primaryOrg
          ? `/eventis/organisers/${primaryOrg.id}`
          : `/eventis/users/${p.user.id}`,
        subscriptionDaysLeft: sub ? computeDaysLeft(sub.expiresAt, nowMs) : null,
        subscriptionExpiresAt: sub?.expiresAt ?? null,
        subscriptionStatus: sub?.status ?? null,
      });
    }
  }

  if (autoRes?.ok) {
    for (const p of autoRes.data) {
      if (applicationAutoPaymentIds.has(p.id) || applicationAutoPaymentIds.has(p.payment_id)) {
        continue;
      }
      const bucket = autoBucket(p.payment_status);
      if (bucket === "approved") continue;
      const user = usersById.get(p.user.id);
      const primaryOrg = (orgsByOwner.get(p.user.id) ?? [])[0] ?? null;
      const sub = subByUser.get(p.user.id);
      const ownerName =
        (user ? fullName(user) : null) ||
        p.user.display_name ||
        [p.user.first_name, p.user.last_name].filter(Boolean).join(" ") ||
        p.user.phone ||
        "Organiser";

      rows.push({
        id: `auto:${p.id}`,
        paymentId: p.payment_id || p.id,
        channel: "automatic",
        reference: p.provider_transaction_id || p.payment_id || p.id,
        providerLabel:
          p.payment_method === "mtn_momo" ? "MTN MoMo (Paypack)" : "Airtel Money (Paypack)",
        receivingAccount: p.phone_number || null,
        planName: p.organiser_plan_name || sub?.plan?.name || "Organiser plan",
        amountMinor: p.amount_minor,
        currency: p.currency,
        statusRaw: p.payment_status,
        statusLabel: formatAutoStatus(p.payment_status),
        bucket,
        receiptUploadId: null,
        rejectionReason: p.failure_reason,
        createdAt: p.created_at,
        settledAt: p.paid_at,
        organiserName: primaryOrg?.name ?? user?.organizationName ?? ownerName,
        ownerName,
        ownerEmail: user?.email ?? null,
        ownerPhone: user?.phone ?? p.user.phone ?? null,
        avatarUrl: primaryOrg?.logoUrl ?? user?.avatarUrl ?? null,
        ownerAvatarUrl: user?.avatarUrl ?? null,
        detailHref: primaryOrg
          ? `/eventis/organisers/${primaryOrg.id}`
          : `/eventis/users/${p.user.id}`,
        subscriptionDaysLeft: sub ? computeDaysLeft(sub.expiresAt, nowMs) : null,
        subscriptionExpiresAt: sub?.expiresAt ?? null,
        subscriptionStatus: sub?.status ?? null,
      });
    }
  }

  rows.sort((a, b) => {
    const rankDiff = bucketRank(a.bucket) - bucketRank(b.bucket);
    if (rankDiff !== 0) return rankDiff;
    return Date.parse(b.createdAt) - Date.parse(a.createdAt);
  });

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
      <OrganiserRenewalsView rows={rows} canManage={canManage} />
    </div>
  );
}
