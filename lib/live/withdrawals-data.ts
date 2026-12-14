import "server-only";

import { apiFetch, toResult } from "@/lib/api";
import type { Result } from "@/types";
import type { LiveWithdrawalsPage, LiveWithdrawalStatus } from "./types";

export interface LiveWithdrawalSettings {
  minWithdrawalMinor: string;
  payoutRateMinor: number;
  platformFeePercent: number;
  currency: string;
}

export async function loadWithdrawalsPage(
  token: string,
  params: { status?: LiveWithdrawalStatus; q?: string; page?: number; pageSize?: number } = {},
): Promise<Result<LiveWithdrawalsPage>> {
  return toResult(() =>
    apiFetch<LiveWithdrawalsPage>("/admin/live/withdrawals", {
      token,
      query: {
        status: params.status ? params.status.toUpperCase() : undefined,
        q: params.q,
        page: params.page ?? 1,
        pageSize: params.pageSize ?? 10,
      },
    }),
  );
}

export async function loadWithdrawalSettings(token: string): Promise<Result<LiveWithdrawalSettings>> {
  return toResult(() => apiFetch<LiveWithdrawalSettings>("/admin/live/withdrawals/settings", { token }));
}
