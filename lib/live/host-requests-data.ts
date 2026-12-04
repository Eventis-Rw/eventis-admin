import "server-only";

import { apiFetch, toResult } from "@/lib/api";
import type { Result } from "@/types";
import type { LiveHostRequestStatus, LiveHostRequestsPage } from "./types";

export interface HostRequestsFilter {
  status?: LiveHostRequestStatus;
  q?: string;
  page?: number;
  pageSize?: number;
}

export async function loadHostRequestsPage(
  token: string,
  filter: HostRequestsFilter = {},
): Promise<Result<LiveHostRequestsPage>> {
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

export async function loadPendingHostRequestsCount(token: string): Promise<number> {
  const result = await toResult(() =>
    apiFetch<LiveHostRequestsPage>("/admin/live/host-requests", {
      token,
      query: { status: "PENDING", page: 1, pageSize: 1 },
    }),
  );
  return result.ok ? result.data.total : 0;
}
