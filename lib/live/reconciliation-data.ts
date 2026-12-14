import "server-only";

import { apiFetch, toResult } from "@/lib/api";
import type { Result } from "@/types";
import type { LivePurchaseStatus, LiveReconciliationPage } from "./types";

export async function loadReconciliationPage(
  token: string,
  params: {
    status?: LivePurchaseStatus;
    q?: string;
    from?: string;
    to?: string;
    requiresInvestigation?: boolean;
    page?: number;
    pageSize?: number;
  } = {},
): Promise<Result<LiveReconciliationPage>> {
  return toResult(() =>
    apiFetch<LiveReconciliationPage>("/admin/live/coins/reconciliation", {
      token,
      query: {
        status: params.status?.toUpperCase(),
        q: params.q,
        from: params.from,
        to: params.to,
        requiresInvestigation: params.requiresInvestigation ? "true" : undefined,
        page: params.page ?? 1,
        pageSize: params.pageSize ?? 10,
      },
    }),
  );
}
