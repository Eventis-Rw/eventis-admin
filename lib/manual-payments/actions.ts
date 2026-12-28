"use server";

import { revalidatePath } from "next/cache";

import { apiFetch, toResult } from "@/lib/api";
import { invalidateOrganiserQueueCounts } from "@/lib/eventis/organiser-counts";
import { requireAdmin } from "@/lib/session";
import type { Result } from "@/types";
import type {
  ManualPaymentAdmin,
  ManualPaymentPlatform,
  ManualPaymentStatus,
  ManualPaymentSubmission,
  ManualPaymentsPage,
} from "./types";

export interface ManualPaymentsFilter {
  platform: ManualPaymentPlatform;
  status?: ManualPaymentStatus;
  payment_method_id?: string;
  from?: string;
  to?: string;
  q?: string;
  page?: number;
  limit?: number;
}

function revalidateReviewPaths() {
  invalidateOrganiserQueueCounts();
  revalidatePath("/", "layout");
  revalidatePath("/find-love/verification");
  revalidatePath("/find-love/manual-payments");
  revalidatePath("/find-love/users");
  revalidatePath("/eventis/manual-payments");
  revalidatePath("/eventis/organisers/applications", "layout");
  revalidatePath("/eventis/organisers/renewals");
  revalidatePath("/eventis/organisers");
}

export async function listManualPaymentsAction(
  filter: ManualPaymentsFilter,
): Promise<Result<ManualPaymentsPage>> {
  const { token } = await requireAdmin();
  return toResult(() =>
    apiFetch<ManualPaymentsPage>("/admin/manual-payments", {
      token,
      query: {
        platform: filter.platform,
        status: filter.status,
        payment_method_id: filter.payment_method_id,
        from: filter.from,
        to: filter.to,
        q: filter.q,
        page: filter.page ?? 1,
        limit: filter.limit ?? 10,
      },
    }),
  );
}

export async function getManualPaymentAction(
  id: string,
): Promise<Result<ManualPaymentAdmin>> {
  const { token } = await requireAdmin();
  return toResult(() =>
    apiFetch<ManualPaymentAdmin>(`/admin/manual-payments/${id}`, { token }),
  );
}

export async function markManualPaymentUnderReviewAction(
  id: string,
): Promise<Result<ManualPaymentSubmission>> {
  const { token } = await requireAdmin();
  const result = await toResult(() =>
    apiFetch<ManualPaymentSubmission>(`/admin/manual-payments/${id}/review`, {
      method: "PATCH",
      token,
    }),
  );
  if (result.ok) revalidateReviewPaths();
  return result;
}

export async function approveManualPaymentAction(
  id: string,
  verifiedTransactionId?: string,
  fallbackReference?: string,
): Promise<Result<ManualPaymentSubmission>> {
  const { token } = await requireAdmin();
  const explicit = verifiedTransactionId?.trim();
  const fallback = fallbackReference?.trim().replace(/[^A-Za-z0-9-]/g, "");
  const txId =
    explicit && explicit.length >= 4
      ? explicit
      : fallback && fallback.length >= 4
        ? fallback
        : undefined;
  const result = await toResult(() =>
    apiFetch<ManualPaymentSubmission>(`/admin/manual-payments/${id}/approve`, {
      method: "POST",
      token,
      body: txId ? { verified_transaction_id: txId } : {},
    }),
  );
  if (result.ok) revalidateReviewPaths();
  return result;
}

export async function reopenManualPaymentAction(
  id: string,
): Promise<Result<ManualPaymentSubmission>> {
  const { token } = await requireAdmin();
  const result = await toResult(() =>
    apiFetch<ManualPaymentSubmission>(`/admin/manual-payments/${id}/reopen`, {
      method: "POST",
      token,
    }),
  );
  if (result.ok) revalidateReviewPaths();
  return result;
}

export async function rejectManualPaymentAction(
  id: string,
  reason: string,
): Promise<Result<ManualPaymentSubmission>> {
  const { token } = await requireAdmin();
  const result = await toResult(() =>
    apiFetch<ManualPaymentSubmission>(`/admin/manual-payments/${id}/reject`, {
      method: "POST",
      token,
      body: { rejection_reason: reason },
    }),
  );
  if (result.ok) revalidateReviewPaths();
  return result;
}
