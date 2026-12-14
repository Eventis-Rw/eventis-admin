"use server";

import { revalidatePath } from "next/cache";

import { apiFetch, toResult } from "@/lib/api";
import { requireAdmin } from "@/lib/session";
import type { Result } from "@/types";
import type { LiveWithdrawalSettings } from "./withdrawals-data";
import type { LiveWithdrawalItem, LiveWithdrawalsPage, LiveWithdrawalStatus } from "./types";

function revalidateWithdrawalPaths() {
  revalidatePath("/eventis/live/withdrawals");
}

export async function listWithdrawalsAction(params: {
  status?: LiveWithdrawalStatus;
  q?: string;
  page?: number;
  pageSize?: number;
}): Promise<Result<LiveWithdrawalsPage>> {
  const { token } = await requireAdmin();
  return toResult(() =>
    apiFetch<LiveWithdrawalsPage>("/admin/live/withdrawals", {
      token,
      query: {
        status: params.status ? params.status.toUpperCase() : undefined,
        q: params.q || undefined,
        page: params.page ?? 1,
        pageSize: params.pageSize ?? 10,
      },
    }),
  );
}

async function reviewWithdrawal(
  id: string,
  action: "approve" | "reject",
  adminNote?: string,
): Promise<Result<LiveWithdrawalItem>> {
  const { token } = await requireAdmin();
  const result = await toResult(() =>
    apiFetch<LiveWithdrawalItem>(`/admin/live/withdrawals/${id}`, {
      method: "PATCH",
      token,
      body: { action, adminNote },
    }),
  );
  if (result.ok) revalidateWithdrawalPaths();
  return result;
}

export async function approveWithdrawalAction(id: string, adminNote?: string): Promise<Result<LiveWithdrawalItem>> {
  return reviewWithdrawal(id, "approve", adminNote);
}

export async function rejectWithdrawalAction(id: string, adminNote: string): Promise<Result<LiveWithdrawalItem>> {
  return reviewWithdrawal(id, "reject", adminNote);
}

export async function updateWithdrawalSettingsAction(
  minWithdrawalMinor: string,
): Promise<Result<LiveWithdrawalSettings>> {
  const { token } = await requireAdmin();
  const result = await toResult(() =>
    apiFetch<LiveWithdrawalSettings>("/admin/live/withdrawals/settings", {
      method: "PATCH",
      token,
      body: { minWithdrawalMinor },
    }),
  );
  if (result.ok) revalidateWithdrawalPaths();
  return result;
}

/**
 * Unlike the minimum withdrawal, this instantly re-prices every coin every user
 * currently holds — the backend logs the before/after rate to the audit log on every
 * change, but there's no undo here beyond setting it back.
 */
export async function updatePayoutRateAction(
  payoutRateMinor: number,
): Promise<Result<LiveWithdrawalSettings>> {
  const { token } = await requireAdmin();
  const result = await toResult(() =>
    apiFetch<LiveWithdrawalSettings>("/admin/live/withdrawals/settings/payout-rate", {
      method: "PATCH",
      token,
      body: { payoutRateMinor },
    }),
  );
  if (result.ok) revalidateWithdrawalPaths();
  return result;
}

/**
 * The platform's cut (whole percent, 0-100) of every gift's FRW value — the host
 * pool (and, when a host opts in, the co-host split) is always the derived
 * complement, never stored independently. Logged to the audit log on every change.
 */
export async function updatePlatformFeeAction(
  platformFeePercent: number,
): Promise<Result<LiveWithdrawalSettings>> {
  const { token } = await requireAdmin();
  const result = await toResult(() =>
    apiFetch<LiveWithdrawalSettings>("/admin/live/withdrawals/settings/platform-fee", {
      method: "PATCH",
      token,
      body: { platformFeePercent },
    }),
  );
  if (result.ok) revalidateWithdrawalPaths();
  return result;
}
