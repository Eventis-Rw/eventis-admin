import "server-only";

import { apiFetch, toResult } from "@/lib/api";
import { loadAutomaticPaymentsBatch } from "@/lib/automatic-payments/data";
import { loadManualPaymentsPage } from "@/lib/manual-payments/data";
import {
  cachedFetch,
  invalidateCachePrefix,
  tokenCacheId,
} from "@/lib/server-cache";

type LiteApplication = {
  status: string;
  payment?: { id: string } | null;
  automaticPayment?: { id: string } | null;
};

export interface OrganiserQueueCounts {
  pendingApplications: number;
  pendingRenewals: number;
}

const QUEUE_COUNTS_TTL_MS = 20_000;

export function invalidateOrganiserQueueCounts() {
  invalidateCachePrefix("organiser-counts:");
}

export async function loadOrganiserQueueCounts(
  token: string,
): Promise<OrganiserQueueCounts> {
  return cachedFetch(
    `organiser-counts:${tokenCacheId(token)}`,
    QUEUE_COUNTS_TTL_MS,
    async () => {
      const [appsRes, manualRes, autoRes] = await Promise.all([
        toResult(() =>
          apiFetch<{ items: LiteApplication[]; total: number }>(
            "/admin/organiser-applications",
            { token, query: { page: 1, limit: 100 } },
          ),
        ),
        loadManualPaymentsPage(token, {
          platform: "organiser",
          page: 1,
          limit: 100,
        }),
        loadAutomaticPaymentsBatch(token, "organiser", {
          status: "pending",
          page: 1,
          limit: 100,
        }),
      ]);

      const appManualIds = new Set<string>();
      const appAutoIds = new Set<string>();
      let pendingApplications = 0;

      if (appsRes.ok) {
        for (const app of appsRes.data.items) {
          if (app.payment?.id) appManualIds.add(app.payment.id);
          if (app.automaticPayment?.id) appAutoIds.add(app.automaticPayment.id);
          if (app.status === "IN_REVIEW" || app.status === "PENDING_PAYMENT") {
            pendingApplications += 1;
          }
        }
      }

      let pendingRenewals = 0;

      if (manualRes.ok) {
        for (const p of manualRes.data.items) {
          if (appManualIds.has(p.id)) continue;
          if (p.status === "pending" || p.status === "under_review") {
            pendingRenewals += 1;
          }
        }
      }

      if (autoRes.ok) {
        for (const p of autoRes.data.items) {
          if (appAutoIds.has(p.id) || appAutoIds.has(p.payment_id)) continue;
          pendingRenewals += 1;
        }
      }

      return { pendingApplications, pendingRenewals };
    },
  );
}
