"use server";

import { apiFetch, toResult } from "@/lib/api";
import { requireAdmin } from "@/lib/session";
import type { Result } from "@/types";
import type { LiveWalletsPage } from "./types";

export async function listWalletsAction(params: {
  q?: string;
  page?: number;
  pageSize?: number;
}): Promise<Result<LiveWalletsPage>> {
  const { token } = await requireAdmin();
  return toResult(() =>
    apiFetch<LiveWalletsPage>("/admin/live/wallets", {
      token,
      query: { q: params.q, page: params.page ?? 1, pageSize: params.pageSize ?? 10 },
    }),
  );
}
