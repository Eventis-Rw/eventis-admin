import "server-only";

import { apiFetch, toResult } from "@/lib/api";
import type { Result } from "@/types";
import type { LiveWalletsPage } from "./types";

export async function loadWalletsPage(
  token: string,
  params: { q?: string; page?: number; pageSize?: number } = {},
): Promise<Result<LiveWalletsPage>> {
  return toResult(() =>
    apiFetch<LiveWalletsPage>("/admin/live/wallets", {
      token,
      query: { q: params.q, page: params.page ?? 1, pageSize: params.pageSize ?? 10 },
    }),
  );
}
