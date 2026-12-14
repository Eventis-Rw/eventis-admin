import "server-only";

import { apiFetch, toResult } from "@/lib/api";
import type { Result } from "@/types";

import type {
  PaymentModeSetting,
  PaymentModesResponse,
  PaypackSubscriptionsStatus,
} from "./types";

export async function loadPaymentModes(token: string): Promise<Result<PaymentModeSetting[]>> {
  return toResult(
    async () =>
      (await apiFetch<PaymentModesResponse>("/admin/payments/settings/modes", { token })).items,
  );
}

export async function loadPaypackSubscriptionsStatus(
  token: string,
): Promise<Result<PaypackSubscriptionsStatus>> {
  return toResult(() =>
    apiFetch<PaypackSubscriptionsStatus>("/admin/payments/settings/paypack-subscriptions", { token }),
  );
}
