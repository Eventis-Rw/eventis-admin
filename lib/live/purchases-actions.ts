"use server";

import { apiFetch, toResult } from "@/lib/api";
import { requireAdmin } from "@/lib/session";
import type { Result } from "@/types";
import type { LivePurchasesPage, LivePurchaseStatus } from "./types";

export async function listPurchasesAction(params: {
  status?: LivePurchaseStatus;
  q?: string;
  page?: number;
  pageSize?: number;
}): Promise<Result<LivePurchasesPage>> {
  const { token } = await requireAdmin();
  return toResult(() =>
    apiFetch<LivePurchasesPage>("/admin/live/coins/purchases", {
      token,
      query: { status: params.status, q: params.q, page: params.page ?? 1, pageSize: params.pageSize ?? 10 },
    }),
  );
}
