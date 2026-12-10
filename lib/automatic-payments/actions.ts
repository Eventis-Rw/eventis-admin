"use server";

import { revalidatePath } from "next/cache";

import { requirePermission } from "@/lib/session";
import type { Result } from "@/types";

import { loadAutomaticPaymentsBatch, loadPaymentWebhookEvents, recheckPayment } from "./data";
import type {
  AdminPaymentsPage,
  AutomaticPaymentPlatform,
  AutomaticPaymentStatus,
  PaymentRecheckResult,
  PaymentWebhookEventsPage,
} from "./types";

export async function listAutomaticPaymentsAction(
  platform: AutomaticPaymentPlatform,
  status?: AutomaticPaymentStatus,
  page = 1,
): Promise<Result<AdminPaymentsPage>> {
  const { token } = await requirePermission("payments:subscriptions:manage");
  return loadAutomaticPaymentsBatch(token, platform, { status, page });
}

export async function loadPaymentWebhookEventsAction(
  paymentId: string,
): Promise<Result<PaymentWebhookEventsPage>> {
  const { token } = await requirePermission("payments:subscriptions:manage");
  return loadPaymentWebhookEvents(token, paymentId);
}

/** Safe, read-then-maybe-recover admin action: verifies the payment against Paypack
 * and recovers it through the backend's existing activation path if confirmed
 * successful — never fabricates success, and is a no-op for an already-terminal payment. */
export async function recheckPaymentAction(
  paymentId: string,
  platform: AutomaticPaymentPlatform,
): Promise<Result<PaymentRecheckResult>> {
  const { token } = await requirePermission("payments:subscriptions:manage");
  const result = await recheckPayment(token, paymentId);
  if (result.ok) {
    revalidatePath(platform === "organiser" ? "/eventis/automatic-payments" : "/find-love/automatic-payments");
  }
  return result;
}
