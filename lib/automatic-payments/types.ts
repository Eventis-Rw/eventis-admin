import type { LivePurchaseStatus } from "@/lib/live/types";

export type AutomaticPaymentStatus = LivePurchaseStatus;
export type AutomaticPaymentMethod = "mtn_momo" | "airtel_money";
export type AutomaticPaymentPlatform = "findlove" | "organiser";

export interface AutomaticPaymentUser {
  id: string;
  phone: string;
  display_name: string | null;
  first_name: string | null;
  last_name: string | null;
}

export interface AutomaticPaymentInstallment {
  id: string;
  account_type: "private" | "public";
  interval: "weekly" | "monthly" | "yearly";
  duration_days: number;
  price_minor: string;
  currency: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

/** The `GET /admin/payments` endpoint's response row, filtered server-side by `platform`. */
export interface AdminPaymentItem {
  id: string;
  payment_id: string;
  payment_status: AutomaticPaymentStatus;
  payment_method: AutomaticPaymentMethod;
  amount_minor: string;
  currency: string;
  phone_number: string;
  platform: AutomaticPaymentPlatform | null;
  account_type: "private" | "public" | null;
  installment_id: string | null;
  installment: AutomaticPaymentInstallment | null;
  /** Organiser plan name, populated only for platform "organiser" payments. */
  organiser_plan_name: string | null;
  provider_transaction_id: string | null;
  failure_reason: string | null;
  expires_at: string;
  paid_at: string | null;
  created_at: string;
  updated_at: string;
  user: AutomaticPaymentUser;
}

export interface AdminPaymentsPage {
  items: AdminPaymentItem[];
  page: number;
  limit: number;
  total: number;
}

/** GET /admin/payments/:id/webhook-events — one row per Paypack webhook delivery
 * recorded for this payment, newest first. */
export interface PaymentWebhookEvent {
  id: string;
  provider: string;
  provider_event_id: string;
  event_type: string;
  signature_valid: boolean;
  processed_at: string | null;
  processing_error: string | null;
  received_at: string;
}

export interface PaymentWebhookEventsPage {
  items: PaymentWebhookEvent[];
}

export type ReconciliationVerdict =
  | "recovered"
  | "failed"
  | "expired"
  | "unchanged"
  | "resynced"
  | "resync_failed"
  | "check_failed";

/** POST /admin/payments/:id/recheck result. */
export interface PaymentRecheckResult {
  payment_id: string;
  payment_status: AutomaticPaymentStatus;
  provider_transaction_id: string | null;
  failure_reason: string | null;
  paid_at: string | null;
  verdict: ReconciliationVerdict;
}
