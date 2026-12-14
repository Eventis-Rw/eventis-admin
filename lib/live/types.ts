export type LiveHostRequestStatus = "PENDING" | "APPROVED" | "REJECTED" | "REVOKED";

export const HOST_REQUEST_STATUS_LABEL: Record<LiveHostRequestStatus, string> = {
  PENDING: "Pending",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  REVOKED: "Revoked",
};

export interface LiveHostRequestUserSummary {
  id: string;
  displayName: string | null;
  email: string | null;
  phoneMasked: string | null;
  accountAgeDays: number;
  phoneVerified: boolean;
  organisationVerified: boolean;
  publishedEventsCount: number;
  totalEventViews: number;
}

export interface LiveHostRequestPreviousEntry {
  id: string;
  status: LiveHostRequestStatus;
  createdAt: string;
  reviewedAt: string | null;
  adminNote: string | null;
}

export interface LiveHostRequestItem {
  id: string;
  status: LiveHostRequestStatus;
  reason: string;
  adminNote: string | null;
  createdAt: string;
  reviewedAt: string | null;
  user: LiveHostRequestUserSummary;
}

export interface LiveHostRequestDetail extends LiveHostRequestItem {
  previousRequests: LiveHostRequestPreviousEntry[];
}

export interface LiveHostRequestsPage {
  items: LiveHostRequestItem[];
  total: number;
  page: number;
  pageSize: number;
}

export interface LiveCoinPackage {
  id: string;
  name: string;
  coins: number;
  priceMinor: string;
  currency: string;
  badge: string | null;
  sortOrder: number;
  isActive: boolean;
}

export interface LiveGift {
  id: string;
  name: string;
  emoji: string | null;
  iconUrl: string | null;
  coinCost: number;
  animationKey: string | null;
  sortOrder: number;
  isActive: boolean;
}

export interface LiveWalletItem {
  userId: string;
  displayName: string | null;
  balance: string;
  updatedAt: string;
}

export interface LiveWalletsPage {
  items: LiveWalletItem[];
  total: number;
  page: number;
  pageSize: number;
}

export type LivePurchaseStatus = "pending" | "succeeded" | "failed" | "cancelled" | "expired" | "unknown";

export const PURCHASE_STATUS_LABEL: Record<LivePurchaseStatus, string> = {
  pending: "Pending",
  succeeded: "Succeeded",
  failed: "Failed",
  cancelled: "Cancelled",
  expired: "Expired",
  unknown: "Unknown",
};

export interface LivePurchaseUserSummary {
  id: string;
  displayName: string;
  email: string | null;
  phone: string | null;
}

export interface LivePurchaseItem {
  id: string;
  status: LivePurchaseStatus;
  coins: number;
  amountMinor: string;
  currency: string;
  phoneNumber: string;
  paypackRef: string | null;
  failureReason: string | null;
  packageName: string | null;
  user: LivePurchaseUserSummary;
  createdAt: string;
  expiresAt: string;
  paidAt: string | null;
  updatedAt: string;
}

export interface LivePurchasesPage {
  items: LivePurchaseItem[];
  total: number;
  page: number;
  pageSize: number;
}

export type PurchaseVerdictKind = "SUCCESS" | "PENDING" | "FAILED" | "MISMATCH" | "NOT_FOUND" | "UNAVAILABLE";

export const PURCHASE_VERDICT_LABEL: Record<PurchaseVerdictKind, string> = {
  SUCCESS: "Payment successful",
  PENDING: "Payment pending",
  FAILED: "Payment failed",
  MISMATCH: "Amount or transaction mismatch",
  NOT_FOUND: "Transaction not found",
  UNAVAILABLE: "Verification unavailable",
};

export interface PurchaseVerdict {
  verdict: PurchaseVerdictKind;
  paypackStatus: string | null;
  paypackAmount: number | null;
  paypackKind: "CASHIN" | "CASHOUT" | null;
  detail: string | null;
}

export interface LiveReconciliationItem extends LivePurchaseItem {
  walletCredited: boolean;
  reconciledAt: string | null;
  reconciledByAdminId: string | null;
}

export interface LiveReconciliationStats {
  pending: number;
  succeeded: number;
  failed: number;
  requiresInvestigation: number;
  reconciled: number;
}

export interface LiveReconciliationPage {
  items: LiveReconciliationItem[];
  total: number;
  page: number;
  pageSize: number;
  stats: LiveReconciliationStats;
}

export interface LiveReconciliationStatus {
  id: string;
  status: LivePurchaseStatus;
  coins: number;
  amountMinor: string;
  currency: string;
  paypackRef: string | null;
  failureReason: string | null;
  walletCredited: boolean;
  reconciledAt: string | null;
  reconciledByAdminId: string | null;
}

export type LiveWithdrawalStatus = "pending" | "processing" | "paid" | "rejected" | "failed";

export const WITHDRAWAL_STATUS_LABEL: Record<LiveWithdrawalStatus, string> = {
  pending: "Pending",
  processing: "Processing",
  paid: "Paid",
  rejected: "Rejected",
  failed: "Failed",
};

export interface LiveWithdrawalUserSummary {
  displayName: string | null;
  email: string | null;
  phone: string | null;
}

export interface LiveWithdrawalItem {
  id: string;
  status: LiveWithdrawalStatus;
  coins: string;
  amountMinor: string;
  feeMinor: string;
  netAmountMinor: string;
  currency: string;
  phoneNumber: string;
  failureReason: string | null;
  createdAt: string;
  updatedAt: string;
  user: LiveWithdrawalUserSummary;
  paypackRef: string | null;
  adminNote: string | null;
  reviewedById: string | null;
  reviewedAt: string | null;
}

export interface LiveWithdrawalsPage {
  items: LiveWithdrawalItem[];
  total: number;
  page: number;
  pageSize: number;
}
