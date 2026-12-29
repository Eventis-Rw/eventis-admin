import "server-only";

import { apiFetch, toResult } from "@/lib/api";
import { USE_MOCK_DATA } from "@/lib/config";
import type { Result } from "@/types";

export type ContactMessageStatus = "OPEN" | "IN_PROGRESS" | "RESOLVED";

export interface ContactMessageItem {
  id: string;
  name: string;
  email: string;
  message: string;
  status: ContactMessageStatus;
  adminNote: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ContactMessageListResponse {
  items: ContactMessageItem[];
  page: number;
  limit: number;
  total: number;
  openCount: number;
}

const EMPTY_RESPONSE: ContactMessageListResponse = {
  items: [],
  page: 1,
  limit: 100,
  total: 0,
  openCount: 0,
};

export async function loadContactMessages(
  token: string,
  params?: {
    page?: number;
    limit?: number;
    status?: ContactMessageStatus;
    q?: string;
  },
): Promise<Result<ContactMessageListResponse>> {
  if (USE_MOCK_DATA) {
    return { ok: true, data: EMPTY_RESPONSE };
  }
  return toResult(() =>
    apiFetch<ContactMessageListResponse>("/admin/contact-messages", {
      token,
      query: {
        page: params?.page ?? 1,
        limit: params?.limit ?? 100,
        status: params?.status,
        q: params?.q,
      },
    }),
  );
}

export async function loadOpenContactMessageCount(
  token: string,
): Promise<number> {
  if (USE_MOCK_DATA) return 0;
  try {
    const res = await apiFetch<ContactMessageListResponse>(
      "/admin/contact-messages",
      {
        token,
        query: { page: 1, limit: 1, status: "OPEN" },
      },
    );
    return typeof res.openCount === "number" ? res.openCount : 0;
  } catch {
    return 0;
  }
}
