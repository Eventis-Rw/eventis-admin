"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { CheckCircle2, ShieldAlert, ShieldOff, XCircle } from "lucide-react";

import { Pagination } from "@/components/shared/pagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SearchInput, Select } from "@/components/ui/input";
import { Dialog } from "@/components/ui/overlay";
import { EmptyState } from "@/components/ui/states";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, Td, Th } from "@/components/ui/table";
import { fmtDateTime } from "@/lib/format";
import {
  approveHostRequestAction,
  getHostRequestAction,
  listHostRequestsAction,
  rejectHostRequestAction,
  revokeHostRequestAction,
} from "@/lib/live/host-requests-actions";
import {
  HOST_REQUEST_STATUS_LABEL,
  type LiveHostRequestDetail,
  type LiveHostRequestItem,
  type LiveHostRequestStatus,
  type LiveHostRequestsPage,
} from "@/lib/live/types";

const LIMIT = 10;
const SEARCH_DEBOUNCE_MS = 400;

function userLabel(user: LiveHostRequestItem["user"]): string {
  return user.displayName || user.email || user.id;
}

export function StatusBadge({ status }: { status: LiveHostRequestStatus }) {
  const tone =
    status === "APPROVED" ? "success" : status === "REJECTED" ? "danger" : status === "REVOKED" ? "neutral" : "warning";
  return (
    <Badge tone={tone} dot>
      {HOST_REQUEST_STATUS_LABEL[status]}
    </Badge>
  );
}

interface Filters {
  status: LiveHostRequestStatus | "all";
  q: string;
}

const emptyFilters: Filters = { status: "all", q: "" };

export function HostRequestsTable({ initialPage }: { initialPage: LiveHostRequestsPage }) {
  const [filters, setFilters] = useState<Filters>(emptyFilters);
  const [searchDraft, setSearchDraft] = useState("");
  const [page, setPage] = useState(1);
  const [pageData, setPageData] = useState<LiveHostRequestsPage>(initialPage);
  const [loadError, setLoadError] = useState("");
  const [loading, setLoading] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const requestId = useRef(0);

  function fetchPage(nextFilters: Filters, nextPage: number) {
    const id = ++requestId.current;
    setLoading(true);
    startTransition(async () => {
      const result = await listHostRequestsAction({
        status: nextFilters.status === "all" ? undefined : nextFilters.status,
        q: nextFilters.q || undefined,
        page: nextPage,
        pageSize: LIMIT,
      });
      if (id !== requestId.current) return;
      setLoading(false);
      if (!result.ok) {
        setLoadError(result.error);
        return;
      }
      setLoadError("");
      setPageData(result.data);
    });
  }

  function applyFilters(next: Filters) {
    setFilters(next);
    setPage(1);
    fetchPage(next, 1);
  }

  function changePage(next: number) {
    setPage(next);
    fetchPage(filters, next);
  }

  useEffect(() => {
    const handle = setTimeout(() => {
      if (searchDraft !== filters.q) applyFilters({ ...filters, q: searchDraft });
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(handle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchDraft]);

  function refreshAfterDecision(updated: LiveHostRequestItem) {
    setPageData((prev) => ({
      ...prev,
      items: prev.items.map((item) => (item.id === updated.id ? updated : item)),
    }));
  }

  return (
    <>
      <Card>
        <div className="grid gap-3 border-b border-border p-4 sm:grid-cols-2 lg:grid-cols-3">
          <SearchInput
            aria-label="Search by name, email or phone"
            placeholder="Name, email, phone…"
            value={searchDraft}
            onChange={(event) => setSearchDraft(event.target.value)}
          />
          <Select
            aria-label="Filter by status"
            value={filters.status}
            onChange={(event) => applyFilters({ ...filters, status: event.target.value as Filters["status"] })}
          >
            <option value="all">All statuses</option>
            <option value="PENDING">Pending</option>
            <option value="APPROVED">Approved</option>
            <option value="REJECTED">Rejected</option>
            <option value="REVOKED">Revoked</option>
          </Select>
        </div>

        {loadError ? (
          <p role="alert" className="px-4 py-3 text-sm text-destructive">
            {loadError}
          </p>
        ) : null}

        {loading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : pageData.items.length === 0 ? (
          <EmptyState title="No requests match these filters" description="Try a different search or status." />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>User</Th>
                <Th>Account</Th>
                <Th>Reason</Th>
                <Th>Submitted</Th>
                <Th>Status</Th>
                <Th>Review</Th>
              </tr>
            </thead>
            <tbody>
              {pageData.items.map((item) => (
                <tr key={item.id} className="cursor-pointer" onClick={() => setSelectedId(item.id)}>
                  <Td>
                    <p className="font-medium">{userLabel(item.user)}</p>
                    {item.user.email ? <p className="text-xs text-muted-foreground">{item.user.email}</p> : null}
                  </Td>
                  <Td className="text-xs text-muted-foreground">
                    {item.user.accountAgeDays}d old · {item.user.publishedEventsCount} events ·{" "}
                    {item.user.totalEventViews} views
                    {item.user.organisationVerified ? (
                      <>
                        <br />
                        <Badge tone="info">Verified org</Badge>
                      </>
                    ) : null}
                  </Td>
                  <Td className="max-w-xs truncate">{item.reason}</Td>
                  <Td className="whitespace-nowrap text-muted-foreground">{fmtDateTime(item.createdAt)}</Td>
                  <Td>
                    <StatusBadge status={item.status} />
                  </Td>
                  <Td>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={(event) => {
                        event.stopPropagation();
                        setSelectedId(item.id);
                      }}
                    >
                      Review
                    </Button>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
        <Pagination page={page} total={pageData.total} onPage={changePage} />
      </Card>

      <ReviewDialog
        key={selectedId ?? "none"}
        id={selectedId}
        onClose={() => setSelectedId(null)}
        onDecided={refreshAfterDecision}
      />
    </>
  );
}

function ReviewDialog({
  id,
  onClose,
  onDecided,
}: {
  id: string | null;
  onClose: () => void;
  onDecided: (updated: LiveHostRequestItem) => void;
}) {
  const [detail, setDetail] = useState<LiveHostRequestDetail | null>(null);
  const [loadError, setLoadError] = useState("");
  const [loading, setLoading] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    setDetail(null);
    getHostRequestAction(id).then((result) => {
      setLoading(false);
      if (!result.ok) {
        setLoadError(result.error);
        return;
      }
      setLoadError("");
      setDetail(result.data);
    });
  }, [id]);

  if (!id) return null;

  function approve() {
    if (!detail) return;
    setError("");
    startTransition(async () => {
      const result = await approveHostRequestAction(detail.id);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      onDecided(result.data);
      setDetail({ ...detail, ...result.data });
    });
  }

  function reject() {
    if (!detail) return;
    const trimmed = reason.trim();
    if (trimmed.length < 3 || trimmed.length > 1000) {
      setError("The note must be between 3 and 1000 characters.");
      return;
    }
    setError("");
    startTransition(async () => {
      const result = await rejectHostRequestAction(detail.id, trimmed);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      onDecided(result.data);
      setDetail({ ...detail, ...result.data });
      setRejecting(false);
    });
  }

  function revoke() {
    if (!detail) return;
    setError("");
    startTransition(async () => {
      const result = await revokeHostRequestAction(detail.id);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      onDecided(result.data);
      setDetail({ ...detail, ...result.data });
    });
  }

  return (
    <Dialog open onClose={onClose} title="Review go-live request" description={detail ? userLabel(detail.user) : undefined}>
      {loading ? (
        <div className="space-y-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-6 w-full" />
          ))}
        </div>
      ) : loadError ? (
        <p role="alert" className="text-sm text-destructive">
          {loadError}
        </p>
      ) : detail ? (
        <div className="space-y-5">
          {error ? (
            <p role="alert" className="flex items-center gap-2 text-sm text-destructive">
              <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden />
              {error}
            </p>
          ) : null}

          <dl className="grid grid-cols-[140px_1fr] gap-x-3 gap-y-2 text-sm">
            <dt className="text-muted-foreground">Email</dt>
            <dd>{detail.user.email ?? "—"}</dd>
            <dt className="text-muted-foreground">Phone</dt>
            <dd>
              {detail.user.phoneMasked ?? "—"} {detail.user.phoneVerified ? <Badge tone="success">Verified</Badge> : null}
            </dd>
            <dt className="text-muted-foreground">Account age</dt>
            <dd>{detail.user.accountAgeDays} days</dd>
            <dt className="text-muted-foreground">Organisation</dt>
            <dd>{detail.user.organisationVerified ? <Badge tone="info">Verified</Badge> : "Not verified"}</dd>
            <dt className="text-muted-foreground">Published events</dt>
            <dd>{detail.user.publishedEventsCount}</dd>
            <dt className="text-muted-foreground">Total event views</dt>
            <dd>{detail.user.totalEventViews}</dd>
            <dt className="text-muted-foreground">Submitted</dt>
            <dd>{fmtDateTime(detail.createdAt)}</dd>
            <dt className="text-muted-foreground">Status</dt>
            <dd>
              <StatusBadge status={detail.status} />
            </dd>
          </dl>

          <div>
            <p className="mb-1 text-sm font-medium">Reason</p>
            <p className="rounded-xl border border-border bg-surface p-3 text-sm">{detail.reason}</p>
          </div>

          {detail.adminNote ? (
            <div>
              <p className="mb-1 text-sm font-medium">Admin note</p>
              <p className="rounded-xl border border-border bg-surface p-3 text-sm">{detail.adminNote}</p>
            </div>
          ) : null}

          {detail.previousRequests.length > 0 ? (
            <div>
              <p className="mb-2 text-sm font-medium">Previous requests</p>
              <ul className="space-y-1.5 text-xs text-muted-foreground">
                {detail.previousRequests.map((entry) => (
                  <li key={entry.id}>
                    {fmtDateTime(entry.createdAt)} — {HOST_REQUEST_STATUS_LABEL[entry.status]}
                    {entry.adminNote ? `: ${entry.adminNote}` : ""}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {rejecting ? (
            <div className="space-y-3 rounded-xl border border-border p-4">
              <label className="flex flex-col gap-1.5 text-sm font-medium">
                Note (shown to the user)
                <textarea
                  className="min-h-24 w-full rounded-xl border border-border bg-input px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring"
                  maxLength={1000}
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  autoFocus
                />
              </label>
              <p className="text-xs text-muted-foreground">{reason.trim().length}/1000 characters (minimum 3).</p>
              <div className="flex justify-end gap-2">
                <Button variant="secondary" onClick={() => setRejecting(false)} disabled={isPending}>
                  Cancel
                </Button>
                <Button variant="destructive" onClick={reject} loading={isPending}>
                  <XCircle className="h-4 w-4" />
                  Confirm rejection
                </Button>
              </div>
            </div>
          ) : detail.status === "PENDING" ? (
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="destructive" onClick={() => setRejecting(true)} disabled={isPending}>
                <XCircle className="h-4 w-4" />
                Reject
              </Button>
              <Button variant="success" onClick={approve} loading={isPending}>
                <CheckCircle2 className="h-4 w-4" />
                Approve
              </Button>
            </div>
          ) : detail.status === "APPROVED" ? (
            <div className="flex justify-end gap-2">
              <Button variant="destructive" onClick={revoke} loading={isPending}>
                <ShieldOff className="h-4 w-4" />
                Revoke access
              </Button>
            </div>
          ) : (
            <p className="rounded-xl bg-muted px-3 py-2 text-sm text-muted-foreground">
              This request has already been {HOST_REQUEST_STATUS_LABEL[detail.status].toLowerCase()}. No further action
              is needed.
            </p>
          )}
        </div>
      ) : null}
    </Dialog>
  );
}
