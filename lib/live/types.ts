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
