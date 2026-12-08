import "server-only";

import { apiFetch, toResult } from "@/lib/api";
import type { Result } from "@/types";
import type { LivePurchasesPage, LivePurchaseStatus } from "./types";

export async function loadPurchasesPage(
  token: string,
  params: { status?: LivePurchaseStatus; q?: string; page?: number; pageSize?: number } = {},
): Promise<Result<LivePurchasesPage>> {
  return toResult(() =>
    apiFetch<LivePurchasesPage>("/admin/live/coins/purchases", {
      token,
      query: { status: params.status, q: params.q, page: params.page ?? 1, pageSize: params.pageSize ?? 10 },
    }),
  );
}
