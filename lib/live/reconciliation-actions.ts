"use server";

import { revalidatePath } from "next/cache";

import { apiFetch, toResult } from "@/lib/api";
import { requireAdmin } from "@/lib/session";
import type { Result } from "@/types";
import type {
  LivePurchaseStatus,
  LiveReconciliationPage,
  LiveReconciliationStatus,
  PurchaseVerdict,
} from "./types";

function revalidateReconciliationPaths() {
  revalidatePath("/eventis/live/reconciliation");
}

export async function listReconciliationAction(params: {
  status?: LivePurchaseStatus;
  q?: string;
  from?: string;
  to?: string;
  requiresInvestigation?: boolean;
  page?: number;
  pageSize?: number;
}): Promise<Result<LiveReconciliationPage>> {
  const { token } = await requireAdmin();
  return toResult(() =>
    apiFetch<LiveReconciliationPage>("/admin/live/coins/reconciliation", {
      token,
      query: {
        status: params.status?.toUpperCase(),
        q: params.q || undefined,
        from: params.from || undefined,
        to: params.to || undefined,
        requiresInvestigation: params.requiresInvestigation ? "true" : undefined,
        page: params.page ?? 1,
        pageSize: params.pageSize ?? 10,
      },
    }),
  );
}

/** Read-only — never credits anything, so an admin can call it freely. */
export async function recheckPurchaseAction(
  id: string,
): Promise<Result<{ purchase: LiveReconciliationStatus; verdict: PurchaseVerdict }>> {
  const { token } = await requireAdmin();
  return toResult(() =>
    apiFetch<{ purchase: LiveReconciliationStatus; verdict: PurchaseVerdict }>(
      `/admin/live/coins/reconciliation/${id}/recheck`,
      { method: "POST", token },
    ),
  );
}

/**
 * Re-verifies against Paypack on the backend (never trusts the frontend's cached
 * recheck result) and, only on a clean success, credits the wallet. Safe to call
 * more than once — an already-reconciled purchase is a no-op, not an error.
 */
export async function reconcilePurchaseAction(
  id: string,
): Promise<Result<{ purchase: LiveReconciliationStatus; credited: boolean; verdict: PurchaseVerdict }>> {
  const { token } = await requireAdmin();
  const result = await toResult(() =>
    apiFetch<{ purchase: LiveReconciliationStatus; credited: boolean; verdict: PurchaseVerdict }>(
      `/admin/live/coins/reconciliation/${id}/reconcile`,
      { method: "POST", token },
    ),
  );
  if (result.ok) revalidateReconciliationPaths();
  return result;
}
