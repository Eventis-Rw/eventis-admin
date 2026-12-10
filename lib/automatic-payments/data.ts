import "server-only";

import { apiFetch, toResult } from "@/lib/api";
import type { Result } from "@/types";

import type {
  AdminPaymentsPage,
  AutomaticPaymentPlatform,
  AutomaticPaymentStatus,
  PaymentRecheckResult,
  PaymentWebhookEventsPage,
} from "./types";

export async function loadAutomaticPaymentsBatch(
  token: string,
  platform: AutomaticPaymentPlatform,
  params: { status?: AutomaticPaymentStatus; page?: number; limit?: number } = {},
): Promise<Result<AdminPaymentsPage>> {
  return toResult(() =>
    apiFetch<AdminPaymentsPage>("/admin/payments", {
      token,
      query: {
        page: params.page ?? 1,
        limit: params.limit ?? 10,
        status: params.status,
        platform,
      },
    }),
  );
}

export async function loadPaymentWebhookEvents(
  token: string,
  paymentId: string,
): Promise<Result<PaymentWebhookEventsPage>> {
  return toResult(() =>
    apiFetch<PaymentWebhookEventsPage>(`/admin/payments/${paymentId}/webhook-events`, { token }),
  );
}

export async function recheckPayment(
  token: string,
  paymentId: string,
): Promise<Result<PaymentRecheckResult>> {
  return toResult(() =>
    apiFetch<PaymentRecheckResult>(`/admin/payments/${paymentId}/recheck`, { method: "POST", token }),
  );
}
