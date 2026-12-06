"use server";

import { revalidatePath } from "next/cache";

import { apiFetch, toResult } from "@/lib/api";
import { requireAdmin } from "@/lib/session";
import type { Result } from "@/types";
import type {
  LiveHostRequestDetail,
  LiveHostRequestItem,
  LiveHostRequestStatus,
  LiveHostRequestsPage,
} from "./types";

function revalidateHostRequestPaths() {
  revalidatePath("/eventis/live/host-requests");
}

export async function listHostRequestsAction(filter: {
  status?: LiveHostRequestStatus;
  q?: string;
  page?: number;
  pageSize?: number;
}): Promise<Result<LiveHostRequestsPage>> {
  const { token } = await requireAdmin();
  return toResult(() =>
    apiFetch<LiveHostRequestsPage>("/admin/live/host-requests", {
      token,
      query: {
        status: filter.status,
        q: filter.q,
        page: filter.page ?? 1,
        pageSize: filter.pageSize ?? 10,
      },
    }),
  );
}

export async function getHostRequestAction(id: string): Promise<Result<LiveHostRequestDetail>> {
  const { token } = await requireAdmin();
  return toResult(() => apiFetch<LiveHostRequestDetail>(`/admin/live/host-requests/${id}`, { token }));
}

async function decideHostRequest(
  id: string,
  action: "approve" | "reject" | "revoke",
  adminNote?: string,
): Promise<Result<LiveHostRequestItem>> {
  const { token } = await requireAdmin();
  const result = await toResult(() =>
    apiFetch<LiveHostRequestItem>(`/admin/live/host-requests/${id}`, {
      method: "PATCH",
      token,
      body: { action, adminNote },
    }),
  );
  if (result.ok) revalidateHostRequestPaths();
  return result;
}

export async function approveHostRequestAction(id: string): Promise<Result<LiveHostRequestItem>> {
  return decideHostRequest(id, "approve");
}

export async function rejectHostRequestAction(id: string, adminNote: string): Promise<Result<LiveHostRequestItem>> {
  return decideHostRequest(id, "reject", adminNote);
}

export async function revokeHostRequestAction(id: string, adminNote?: string): Promise<Result<LiveHostRequestItem>> {
  return decideHostRequest(id, "revoke", adminNote);
}
