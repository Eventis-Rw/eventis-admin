"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  ImageOff,
  Maximize2,
  RefreshCw,
  RotateCw,
  Search,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";

import { PAGE_SIZE, Pagination } from "@/components/shared/pagination";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Dialog } from "@/components/ui/overlay";
import { EmptyState } from "@/components/ui/states";
import { Table, Td, Th } from "@/components/ui/table";
import { moderatePhotoAction } from "@/lib/find-love/actions";
import {
  saveMembershipCommand,
  type LiveMembershipSnapshot,
} from "@/lib/find-love/membership-actions";
import {
  activeMembership,
  adult,
  dateLabel,
  memberTier,
  type Member,
} from "@/lib/find-love/membership-demo";
import type { PhotoModerationItem } from "@/lib/find-love/types";
import { fmtDateTime, fmtNumber } from "@/lib/format";
import {
  approveManualPaymentAction,
  rejectManualPaymentAction,
  reopenManualPaymentAction,
} from "@/lib/manual-payments/actions";
import {
  PROVIDER_LABEL,
  STATUS_LABEL,
  type ManualPaymentAdmin,
} from "@/lib/manual-payments/types";
import { cn } from "@/lib/utils";
import { Status, TierBadge } from "./membership/shared";

type HubTab = "verifications" | "payments" | "photos";
type IdStatusFilter = "pending" | "all" | "verified" | "resubmission_required" | "rejected";
type TierFilter = "all" | "public" | "private";
type PaymentFilter = "pending" | "all" | "approved" | "rejected";
type PhotoFilter = "needs_review" | "all" | "approved" | "rejected";

interface PhotoGroup {
  userId: string;
  userName: string;
  member: Member | null;
  photos: PhotoModerationItem[];
  pendingCount: number;
  approvedCount: number;
  rejectedCount: number;
  latestAt: number;
}

interface LightboxImage {
  url: string;
  label: string;
  sublabel?: string;
}

function formatMinorRwf(amountMinor: string, currency: string): string {
  const num = Number(amountMinor);
  if (!Number.isFinite(num)) return `${currency} ${amountMinor}`;
  return `${currency} ${num.toLocaleString("en-US")}`;
}

function parseTab(raw: string | null): HubTab {
  if (raw === "payments" || raw === "photos") return raw;
  return "verifications";
}

export function FindLoveVerificationsWorkspace({
  initialSnapshot,
  initialPayments,
  initialPhotos,
  initialTab = "verifications",
  live,
}: {
  initialSnapshot: LiveMembershipSnapshot;
  initialPayments: ManualPaymentAdmin[];
  initialPhotos: PhotoModerationItem[];
  initialTab?: HubTab;
  live: boolean;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [refreshing, startRefresh] = useTransition();

  const urlTab = searchParams.get("tab");
  const [tab, setTab] = useState<HubTab>(urlTab ? parseTab(urlTab) : initialTab);
  const [now] = useState(() => Date.now());

  // Live optimistic state
  const [snapshot, setSnapshot] = useState<LiveMembershipSnapshot>(initialSnapshot);
  const [payments, setPayments] = useState<ManualPaymentAdmin[]>(initialPayments);
  const [photos, setPhotos] = useState<PhotoModerationItem[]>(initialPhotos);
  const [notice, setNotice] = useState<{ ok: boolean; message: string } | null>(null);

  // Tab 1 (ID Verifications) filters & modal
  const [idQuery, setIdQuery] = useState("");
  const [idFilter, setIdFilter] = useState<IdStatusFilter>("pending");
  const [idTier, setIdTier] = useState<TierFilter>("all");
  const [idPage, setIdPage] = useState(1);
  const [reviewingMemberId, setReviewingMemberId] = useState<string | null>(null);

  // Tab 2 (Payments) filters & modal
  const [payQuery, setPayQuery] = useState("");
  const [payFilter, setPayFilter] = useState<PaymentFilter>("pending");
  const [payPage, setPayPage] = useState(1);
  const [reviewingPaymentId, setReviewingPaymentId] = useState<string | null>(null);

  // Tab 3 (Photos) table filters & member review modal
  const [photoQuery, setPhotoQuery] = useState("");
  const [photoFilter, setPhotoFilter] = useState<PhotoFilter>(() =>
    initialPhotos.some((p) => p.status === "pending" || p.status === "flagged")
      ? "needs_review"
      : "all",
  );
  const [photoPage, setPhotoPage] = useState(1);
  const [reviewingPhotoUserId, setReviewingPhotoUserId] = useState<string | null>(
    null,
  );
  const [rejectingPhoto, setRejectingPhoto] = useState<PhotoModerationItem | null>(null);
  const [moderatingPhotoId, setModeratingPhotoId] = useState<string | null>(null);
  const [approvingMemberId, setApprovingMemberId] = useState<string | null>(null);

  // Shared Full-Viewport Lightbox
  const [lightbox, setLightbox] = useState<{
    title: string;
    images: LightboxImage[];
    index: number;
  } | null>(null);

  // Keep members newest-first
  const orderedMembers = useMemo(() => {
    const members = snapshot.state.members;
    const hasTimestamps = members.some((m) => Boolean(m.createdAt));
    if (hasTimestamps) {
      return [...members].sort((a, b) => {
        const ta = a.createdAt ? Date.parse(a.createdAt) : 0;
        const tb = b.createdAt ? Date.parse(b.createdAt) : 0;
        return tb - ta;
      });
    }
    return [...members].reverse();
  }, [snapshot.state.members]);

  // Index open manual payments by userId for cross-linking inside ID Verifications
  const openPaymentByUserId = useMemo(() => {
    const map = new Map<string, ManualPaymentAdmin>();
    for (const p of payments) {
      if (p.status === "pending" || p.status === "under_review") {
        if (!map.has(p.user.id)) map.set(p.user.id, p);
      }
    }
    return map;
  }, [payments]);

  // Live tab counts
  const pendingIdCount = useMemo(
    () =>
      orderedMembers.filter(
        (m) => m.verification === "pending" || m.verification === "resubmission_required",
      ).length,
    [orderedMembers],
  );
  const pendingPaymentCount = useMemo(
    () =>
      payments.filter((p) => p.status === "pending" || p.status === "under_review")
        .length,
    [payments],
  );
  const pendingPhotoCount = useMemo(
    () =>
      photos.filter((p) => p.status === "pending" || p.status === "flagged").length,
    [photos],
  );

  // Filtered lists
  const filteredIds = useMemo(() => {
    const needle = idQuery.trim().toLowerCase();
    return orderedMembers.filter((m) => {
      if (idFilter === "pending") {
        if (m.verification !== "pending" && m.verification !== "resubmission_required") {
          return false;
        }
      } else if (idFilter !== "all" && m.verification !== idFilter) {
        return false;
      }
      if (idTier !== "all" && memberTier(m) !== idTier) return false;
      if (!needle) return true;
      return [m.name, m.username, m.country, m.id].some((v) =>
        v?.toLowerCase().includes(needle),
      );
    });
  }, [orderedMembers, idFilter, idTier, idQuery]);

  const idTotalPages = Math.max(1, Math.ceil(filteredIds.length / PAGE_SIZE));
  const idCurrentPage = Math.min(idPage, idTotalPages);
  const idRows = filteredIds.slice(
    (idCurrentPage - 1) * PAGE_SIZE,
    idCurrentPage * PAGE_SIZE,
  );

  const filteredPayments = useMemo(() => {
    const needle = payQuery.trim().toLowerCase();
    return payments.filter((p) => {
      if (payFilter === "pending") {
        if (p.status !== "pending" && p.status !== "under_review") return false;
      } else if (payFilter !== "all" && p.status !== payFilter) {
        return false;
      }
      if (!needle) return true;
      return [
        p.reference,
        p.user.display_name,
        p.user.email,
        p.plan.name,
        PROVIDER_LABEL[p.payment_method.provider],
      ].some((v) => v?.toLowerCase().includes(needle));
    });
  }, [payments, payFilter, payQuery]);

  const payTotalPages = Math.max(1, Math.ceil(filteredPayments.length / PAGE_SIZE));
  const payCurrentPage = Math.min(payPage, payTotalPages);
  const payRows = filteredPayments.slice(
    (payCurrentPage - 1) * PAGE_SIZE,
    payCurrentPage * PAGE_SIZE,
  );

  const membersById = useMemo(
    () => new Map(orderedMembers.map((m) => [m.id, m])),
    [orderedMembers],
  );

  const filteredPhotos = useMemo(() => {
    const needle = photoQuery.trim().toLowerCase();
    return photos.filter((p) => {
      if (photoFilter === "needs_review") {
        if (p.status !== "pending" && p.status !== "flagged") return false;
      } else if (photoFilter !== "all" && p.status !== photoFilter) {
        return false;
      }
      if (!needle) return true;
      const member = membersById.get(p.userId);
      return [p.userName, p.userId, p.type, member?.username, member?.country].some(
        (v) => v?.toLowerCase().includes(needle),
      );
    });
  }, [photos, photoFilter, photoQuery, membersById]);

  const photoGroups = useMemo<PhotoGroup[]>(() => {
    const map = new Map<string, PhotoGroup>();

    for (const photo of filteredPhotos) {
      const existing = map.get(photo.userId);
      const uploadedTs = photo.uploadedAt ? Date.parse(photo.uploadedAt) || 0 : 0;
      const isPending = photo.status === "pending" || photo.status === "flagged";
      const isApproved = photo.status === "approved";
      const isRejected = photo.status === "rejected";

      if (existing) {
        existing.photos.push(photo);
        if (isPending) existing.pendingCount += 1;
        if (isApproved) existing.approvedCount += 1;
        if (isRejected) existing.rejectedCount += 1;
        if (uploadedTs > existing.latestAt) existing.latestAt = uploadedTs;
      } else {
        const member = membersById.get(photo.userId) ?? null;
        map.set(photo.userId, {
          userId: photo.userId,
          userName: member?.name || photo.userName || "Member",
          member,
          photos: [photo],
          pendingCount: isPending ? 1 : 0,
          approvedCount: isApproved ? 1 : 0,
          rejectedCount: isRejected ? 1 : 0,
          latestAt: uploadedTs,
        });
      }
    }

    const groups = Array.from(map.values());
    for (const group of groups) {
      group.photos.sort((a, b) => {
        if (a.type !== b.type) return a.type === "profile" ? -1 : 1;
        return (Date.parse(b.uploadedAt) || 0) - (Date.parse(a.uploadedAt) || 0);
      });
    }
    groups.sort((a, b) => {
      if (a.pendingCount > 0 !== b.pendingCount > 0) {
        return a.pendingCount > 0 ? -1 : 1;
      }
      return b.latestAt - a.latestAt;
    });
    return groups;
  }, [filteredPhotos, membersById]);

  const photoTotalPages = Math.max(1, Math.ceil(photoGroups.length / PAGE_SIZE));
  const photoCurrentPage = Math.min(photoPage, photoTotalPages);
  const visiblePhotoGroups = photoGroups.slice(
    (photoCurrentPage - 1) * PAGE_SIZE,
    photoCurrentPage * PAGE_SIZE,
  );
  const reviewingPhotoGroupIndex = reviewingPhotoUserId
    ? photoGroups.findIndex((g) => g.userId === reviewingPhotoUserId)
    : -1;
  const reviewingPhotoGroup =
    reviewingPhotoGroupIndex >= 0 ? photoGroups[reviewingPhotoGroupIndex] : null;

  const reviewingMember =
    orderedMembers.find((m) => m.id === reviewingMemberId) ?? null;
  const reviewingPayment =
    payments.find((p) => p.id === reviewingPaymentId) ?? null;

  function switchTab(next: HubTab) {
    setTab(next);
    const params = new URLSearchParams(searchParams.toString());
    if (next === "verifications") params.delete("tab");
    else params.set("tab", next);
    const qs = params.toString();
    router.replace(qs ? `/find-love/verification?${qs}` : "/find-love/verification", {
      scroll: false,
    });
  }

  async function handleVerifyDecision(
    member: Member,
    decision: Member["verification"],
    reason: string,
  ): Promise<boolean> {
    setNotice(null);
    const res = await saveMembershipCommand(
      { type: "verify", id: member.id, decision, reason },
      snapshot.revision,
      crypto.randomUUID(),
    );
    if (!res.ok) {
      setNotice({ ok: false, message: res.error });
      return false;
    }
    setSnapshot((prev) => {
      const prevById = new Map(prev.state.members.map((m) => [m.id, m]));
      return {
        ...res.data,
        state: {
          ...res.data.state,
          members: res.data.state.members.map((m) => {
            const old = prevById.get(m.id);
            return {
              ...m,
              avatarUrl: m.avatarUrl || old?.avatarUrl || null,
              ...(m.photos?.length
                ? { photos: m.photos }
                : old?.photos?.length
                  ? { photos: old.photos }
                  : {}),
              ...(m.photoItems?.length
                ? { photoItems: m.photoItems }
                : old?.photoItems?.length
                  ? { photoItems: old.photoItems }
                  : {}),
            };
          }),
        },
      };
    });
    setNotice({
      ok: true,
      message:
        decision === "verified"
          ? `${member.name} verified (18+).`
          : decision === "resubmission_required"
            ? `Resubmission requested for ${member.name}.`
            : `Verification rejected for ${member.name}.`,
    });
    return true;
  }

  async function handleApprovePayment(payment: ManualPaymentAdmin): Promise<boolean> {
    setNotice(null);
    const res = await approveManualPaymentAction(payment.id, undefined, payment.reference);
    if (!res.ok) {
      setNotice({ ok: false, message: res.error });
      return false;
    }
    setPayments((prev) =>
      prev.map((p) => (p.id === payment.id ? { ...p, ...res.data } : p)),
    );
    setNotice({
      ok: true,
      message: `Payment ${payment.reference} approved and membership activated.`,
    });
    return true;
  }

  async function handleRejectPayment(
    payment: ManualPaymentAdmin,
    reason: string,
  ): Promise<boolean> {
    setNotice(null);
    const res = await rejectManualPaymentAction(payment.id, reason);
    if (!res.ok) {
      setNotice({ ok: false, message: res.error });
      return false;
    }
    setPayments((prev) =>
      prev.map((p) => (p.id === payment.id ? { ...p, ...res.data } : p)),
    );
    setNotice({ ok: true, message: `Payment ${payment.reference} rejected.` });
    return true;
  }

  async function handleReopenPayment(payment: ManualPaymentAdmin): Promise<boolean> {
    setNotice(null);
    const res = await reopenManualPaymentAction(payment.id);
    if (!res.ok) {
      setNotice({ ok: false, message: res.error });
      return false;
    }
    setPayments((prev) =>
      prev.map((p) => (p.id === payment.id ? { ...p, ...res.data } : p)),
    );
    setNotice({
      ok: true,
      message: `Payment ${payment.reference} restored to pending review.`,
    });
    return true;
  }

  async function handleModeratePhoto(
    photo: PhotoModerationItem,
    decision: "approved" | "rejected",
    reason: string,
  ): Promise<boolean> {
    setNotice(null);
    setModeratingPhotoId(photo.id);
    try {
      const formData = new FormData();
      formData.set("photoId", photo.id);
      formData.set("status", decision);
      formData.set("reason", reason);
      const res = await moderatePhotoAction(formData);
      if (!res.success) {
        setNotice({ ok: false, message: res.error ?? "Could not update photo." });
        return false;
      }
      setPhotos((prev) =>
        prev.map((item) =>
          item.id === photo.id
            ? {
                ...item,
                status: decision,
                reason: reason || item.reason,
                reviewedAt: new Date().toISOString(),
              }
            : item,
        ),
      );
      setNotice({
        ok: true,
        message:
          decision === "approved"
            ? `Approved photo for ${photo.userName}.`
            : `Rejected photo for ${photo.userName}.`,
      });
      return true;
    } finally {
      setModeratingPhotoId(null);
    }
  }

  async function handleApproveAllForMember(
    userId: string,
    userName: string,
    memberPhotos: PhotoModerationItem[],
  ): Promise<boolean> {
    const targets = memberPhotos.filter((p) => p.status !== "approved");
    if (targets.length === 0) return true;
    setNotice(null);
    setApprovingMemberId(userId);
    try {
      const results = await Promise.all(
        targets.map(async (photo) => {
          const formData = new FormData();
          formData.set("photoId", photo.id);
          formData.set("status", "approved");
          formData.set("reason", "");
          const res = await moderatePhotoAction(formData);
          return { id: photo.id, ok: res.success, error: res.error };
        }),
      );
      const succeededIds = new Set(
        results.filter((r) => r.ok).map((r) => r.id),
      );
      const failed = results.find((r) => !r.ok);

      if (succeededIds.size > 0) {
        const reviewedAt = new Date().toISOString();
        setPhotos((prev) =>
          prev.map((item) =>
            succeededIds.has(item.id)
              ? { ...item, status: "approved", reviewedAt }
              : item,
          ),
        );
      }

      if (failed) {
        setNotice({
          ok: false,
          message:
            failed.error ??
            `Approved ${succeededIds.size} of ${targets.length} photos for ${userName}.`,
        });
        return false;
      }

      setNotice({
        ok: true,
        message: `Approved ${succeededIds.size} ${succeededIds.size === 1 ? "photo" : "photos"} for ${userName}.`,
      });
      return true;
    } finally {
      setApprovingMemberId(null);
    }
  }

  const tabs: { id: HubTab; label: string; count: number }[] = [
    { id: "verifications", label: "ID Verifications", count: pendingIdCount },
    { id: "payments", label: "Payments", count: pendingPaymentCount },
    { id: "photos", label: "Photos", count: pendingPhotoCount },
  ];

  return (
    <div className="space-y-6">
      {/* Clean Page Header */}
      <section className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Verifications
          </h1>
          <p className="mt-1 text-sm tabular-nums text-muted-foreground">
            {fmtNumber(pendingIdCount)} pending IDs · {fmtNumber(pendingPaymentCount)} pending
            payments · {fmtNumber(pendingPhotoCount)} photos to review
          </p>
        </div>

        <button
          type="button"
          onClick={() => startRefresh(() => router.refresh())}
          disabled={refreshing}
          className="glass-panel inline-flex h-9 items-center gap-1.5 self-start rounded-full border px-4 text-sm font-medium text-foreground transition-colors hover:border-primary/40 disabled:opacity-60 sm:self-auto"
        >
          <RefreshCw
            className={cn("h-3.5 w-3.5 text-primary", refreshing && "animate-spin")}
            aria-hidden
          />
          <span>{refreshing ? "Refreshing…" : "Refresh"}</span>
        </button>
      </section>

      {/* Clean Underline Section Tabs */}
      <nav aria-label="Verification sections" className="border-b border-border">
        <div className="flex items-center gap-6" role="tablist">
          {tabs.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => switchTab(item.id)}
                className={cn(
                  "relative -mb-px flex items-center gap-2 pb-3 text-[15px] transition-colors",
                  active
                    ? "font-semibold text-primary"
                    : "font-medium text-muted-foreground hover:text-foreground",
                )}
              >
                <span>{item.label}</span>
                {item.count > 0 ? (
                  <span
                    className={cn(
                      "text-xs font-semibold tabular-nums",
                      active ? "text-primary" : "text-warning",
                    )}
                  >
                    {item.count}
                  </span>
                ) : null}
                {active ? (
                  <span
                    aria-hidden
                    className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-primary"
                  />
                ) : null}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Inline Feedback */}
      {notice ? (
        <div
          role="status"
          className={cn(
            "flex items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-sm font-medium",
            notice.ok
              ? "border-success/30 bg-success-soft text-success"
              : "border-destructive/30 bg-destructive-soft text-destructive",
          )}
        >
          <span>{notice.message}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Dismiss"
            className="opacity-80 hover:opacity-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      {/* ================================================================ */}
      {/* TAB 1: ID VERIFICATIONS (with linked payment review)             */}
      {/* ================================================================ */}
      {tab === "verifications" ? (
        <Card className="overflow-hidden">
          <div className="space-y-3.5 border-b border-border/80 p-4 sm:p-5">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="relative flex-1 lg:max-w-md">
                <Search
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden
                />
                <input
                  type="text"
                  value={idQuery}
                  onChange={(e) => {
                    setIdQuery(e.target.value);
                    setIdPage(1);
                  }}
                  placeholder="Search member name, @username, or country…"
                  aria-label="Search verification cases"
                  className="h-10 w-full rounded-full border border-border bg-input pl-10 pr-9 text-sm text-foreground placeholder:text-muted-foreground outline-none transition-colors focus:border-primary/70"
                />
                {idQuery ? (
                  <button
                    type="button"
                    onClick={() => {
                      setIdQuery("");
                      setIdPage(1);
                    }}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden />
                  </button>
                ) : null}
              </div>

              <div
                role="tablist"
                aria-label="Filter verification status"
                className="inline-flex flex-wrap rounded-full border border-border/80 bg-surface/70 p-0.5"
              >
                {(
                  [
                    { id: "pending", label: "Pending" },
                    { id: "all", label: "All" },
                    { id: "verified", label: "Verified" },
                    { id: "resubmission_required", label: "Resubmission" },
                    { id: "rejected", label: "Rejected" },
                  ] as const
                ).map((pill) => (
                  <button
                    key={pill.id}
                    type="button"
                    role="tab"
                    aria-selected={idFilter === pill.id}
                    onClick={() => {
                      setIdFilter(pill.id);
                      setIdPage(1);
                    }}
                    className={cn(
                      "rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-colors",
                      idFilter === pill.id
                        ? "bg-card font-semibold text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {pill.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2" role="tablist" aria-label="Filter tier">
                {(
                  [
                    { id: "all", label: "All tiers" },
                    { id: "public", label: "Public" },
                    { id: "private", label: "Private VIP" },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={idTier === item.id}
                    onClick={() => {
                      setIdTier(item.id);
                      setIdPage(1);
                    }}
                    className={cn(
                      "rounded-full px-3.5 py-1.5 text-[13px] font-semibold transition-colors",
                      idTier === item.id
                        ? "bg-primary text-primary-foreground"
                        : "border border-border/80 bg-surface/70 text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <p className="text-sm font-medium tabular-nums text-muted-foreground">
                Showing{" "}
                <strong className="font-semibold text-foreground">
                  {fmtNumber(filteredIds.length)}
                </strong>{" "}
                {filteredIds.length === 1 ? "case" : "cases"}
              </p>
            </div>
          </div>

          {idRows.length === 0 ? (
            <div className="p-10">
              <EmptyState
                title={
                  idFilter === "pending"
                    ? "No pending ID verifications"
                    : "No matching verification cases"
                }
                description={
                  idFilter === "pending"
                    ? "All submitted 18+ identity checks have been reviewed."
                    : "Try switching status filters or clearing the search box."
                }
              />
            </div>
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Member</Th>
                  <Th>Tier</Th>
                  <Th>Document &amp; Age</Th>
                  <Th>Payment</Th>
                  <Th>Verification</Th>
                  <Th className="text-right">Action</Th>
                </tr>
              </thead>
              <tbody>
                {idRows.map((member) => {
                  const mTier = memberTier(member);
                  const isAdult = adult(member.dob, now);
                  const linkedPay = openPaymentByUserId.get(member.id) ?? null;
                  const isPaid = activeMembership(member, now);
                  return (
                    <tr
                      key={member.id}
                      className="cursor-pointer transition-colors hover:bg-muted/35"
                      onClick={() => setReviewingMemberId(member.id)}
                    >
                      <Td>
                        <div className="flex items-center gap-3">
                          <Avatar
                            name={member.name}
                            src={member.avatarUrl}
                            className="h-9 w-9"
                          />
                          <div className="min-w-0">
                            <p className="max-w-[190px] truncate text-[15px] font-semibold text-foreground">
                              {member.name}
                            </p>
                            <p className="max-w-[220px] truncate text-[13px] text-muted-foreground">
                              @{member.username} · {member.country || "—"}
                            </p>
                          </div>
                        </div>
                      </Td>
                      <Td className="whitespace-nowrap">
                        <TierBadge tier={mTier} />
                      </Td>
                      <Td className="whitespace-nowrap">
                        <p className="text-sm font-medium text-foreground">
                          {member.document}
                        </p>
                        <p
                          className={cn(
                            "text-[13px] tabular-nums",
                            isAdult ? "text-muted-foreground" : "font-semibold text-destructive",
                          )}
                        >
                          {isAdult ? "18+ eligible" : "Under 18"}
                          {member.dob ? ` · ${dateLabel(member.dob)}` : ""}
                        </p>
                      </Td>
                      <Td className="whitespace-nowrap">
                        {linkedPay ? (
                          <div>
                            <span className="block text-sm font-semibold text-warning">
                              Receipt pending
                            </span>
                            <span className="block text-xs tabular-nums text-muted-foreground">
                              {formatMinorRwf(linkedPay.amount_minor, linkedPay.currency)}
                            </span>
                          </div>
                        ) : isPaid ? (
                          <span className="text-sm font-medium text-foreground/85">
                            Paid
                          </span>
                        ) : (
                          <span className="text-sm text-muted-foreground">Unpaid</span>
                        )}
                      </Td>
                      <Td className="whitespace-nowrap">
                        <Status value={member.verification} />
                      </Td>
                      <Td
                        className="whitespace-nowrap text-right"
                        onClick={(event) => event.stopPropagation()}
                      >
                        <div className="inline-flex items-center justify-end gap-3">
                          <Link
                            href={`/find-love/users/${member.id}`}
                            className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
                          >
                            Profile
                          </Link>
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() => setReviewingMemberId(member.id)}
                          >
                            Review
                          </Button>
                        </div>
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          )}
          <Pagination
            page={idCurrentPage}
            total={filteredIds.length}
            onPage={setIdPage}
          />
        </Card>
      ) : null}

      {/* ================================================================ */}
      {/* TAB 2: PAYMENTS (Manual receipts review + reopen rejected)       */}
      {/* ================================================================ */}
      {tab === "payments" ? (
        <Card className="overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-border/80 p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="relative flex-1 lg:max-w-md">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden
              />
              <input
                type="text"
                value={payQuery}
                onChange={(e) => {
                  setPayQuery(e.target.value);
                  setPayPage(1);
                }}
                placeholder="Search reference, member, email, or plan…"
                aria-label="Search payment submissions"
                className="h-10 w-full rounded-full border border-border bg-input pl-10 pr-9 text-sm text-foreground placeholder:text-muted-foreground outline-none transition-colors focus:border-primary/70"
              />
              {payQuery ? (
                <button
                  type="button"
                  onClick={() => {
                    setPayQuery("");
                    setPayPage(1);
                  }}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" aria-hidden />
                </button>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div
                role="tablist"
                aria-label="Filter payment status"
                className="inline-flex rounded-full border border-border/80 bg-surface/70 p-0.5"
              >
                {(
                  [
                    { id: "pending", label: "Pending" },
                    { id: "all", label: "All" },
                    { id: "approved", label: "Approved" },
                    { id: "rejected", label: "Rejected" },
                  ] as const
                ).map((pill) => (
                  <button
                    key={pill.id}
                    type="button"
                    role="tab"
                    aria-selected={payFilter === pill.id}
                    onClick={() => {
                      setPayFilter(pill.id);
                      setPayPage(1);
                    }}
                    className={cn(
                      "rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-colors",
                      payFilter === pill.id
                        ? "bg-card font-semibold text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {pill.label}
                  </button>
                ))}
              </div>
              <span className="text-sm font-medium tabular-nums text-muted-foreground">
                {fmtNumber(filteredPayments.length)}
              </span>
            </div>
          </div>

          {payRows.length === 0 ? (
            <div className="p-10">
              <EmptyState
                title={
                  payFilter === "pending"
                    ? "No pending payment receipts"
                    : "No matching payments"
                }
                description={
                  payFilter === "pending"
                    ? "Member payment screenshots awaiting review will appear here."
                    : "Try changing the status filter or clearing your search."
                }
              />
            </div>
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Member</Th>
                  <Th>Plan &amp; Amount</Th>
                  <Th>Method</Th>
                  <Th>Submitted</Th>
                  <Th>Status</Th>
                  <Th className="text-right">Action</Th>
                </tr>
              </thead>
              <tbody>
                {payRows.map((payment) => {
                  const memberName =
                    payment.user.display_name || payment.user.email || "Member";
                  const statusTone =
                    payment.status === "approved"
                      ? "success"
                      : payment.status === "rejected"
                        ? "danger"
                        : "warning";
                  return (
                    <tr
                      key={payment.id}
                      className="cursor-pointer transition-colors hover:bg-muted/35"
                      onClick={() => setReviewingPaymentId(payment.id)}
                    >
                      <Td>
                        <div className="flex items-center gap-3">
                          <Avatar name={memberName} className="h-9 w-9" />
                          <div className="min-w-0">
                            <p className="max-w-[190px] truncate text-[15px] font-semibold text-foreground">
                              {memberName}
                            </p>
                            <p className="max-w-[210px] truncate text-[13px] tabular-nums text-muted-foreground">
                              {payment.reference}
                              {payment.user.email ? ` · ${payment.user.email}` : ""}
                            </p>
                          </div>
                        </div>
                      </Td>
                      <Td className="whitespace-nowrap">
                        <p className="text-sm font-semibold tabular-nums text-foreground">
                          {formatMinorRwf(payment.amount_minor, payment.currency)}
                        </p>
                        <p className="text-[13px] text-muted-foreground">
                          {payment.plan.name}
                        </p>
                      </Td>
                      <Td className="whitespace-nowrap">
                        <p className="text-sm font-medium text-foreground">
                          {PROVIDER_LABEL[payment.payment_method.provider]}
                        </p>
                        <p className="text-[13px] tabular-nums text-muted-foreground">
                          {payment.payment_method.momo_code ||
                            payment.payment_method.phone_number ||
                            "—"}
                        </p>
                      </Td>
                      <Td className="whitespace-nowrap text-[13px] tabular-nums text-muted-foreground">
                        {fmtDateTime(payment.created_at)}
                      </Td>
                      <Td className="whitespace-nowrap">
                        <Badge tone={statusTone} dot>
                          {STATUS_LABEL[payment.status]}
                        </Badge>
                      </Td>
                      <Td
                        className="whitespace-nowrap text-right"
                        onClick={(event) => event.stopPropagation()}
                      >
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => setReviewingPaymentId(payment.id)}
                        >
                          {payment.status === "pending" ||
                          payment.status === "under_review"
                            ? "Review"
                            : "View"}
                        </Button>
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          )}
          <Pagination
            page={payCurrentPage}
            total={filteredPayments.length}
            onPage={setPayPage}
          />
        </Card>
      ) : null}

      {/* ================================================================ */}
      {/* TAB 3: PHOTOS (Compact per-member table + one-by-one review)     */}
      {/* ================================================================ */}
      {tab === "photos" ? (
        <Card className="overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-border/80 p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="relative flex-1 lg:max-w-md">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden
              />
              <input
                type="text"
                value={photoQuery}
                onChange={(e) => {
                  setPhotoQuery(e.target.value);
                  setPhotoPage(1);
                }}
                placeholder="Search member name, @username, or country…"
                aria-label="Search member photos"
                className="h-10 w-full rounded-full border border-border bg-input pl-10 pr-9 text-sm text-foreground placeholder:text-muted-foreground outline-none transition-colors focus:border-primary/70"
              />
              {photoQuery ? (
                <button
                  type="button"
                  onClick={() => {
                    setPhotoQuery("");
                    setPhotoPage(1);
                  }}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" aria-hidden />
                </button>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div
                role="tablist"
                aria-label="Filter photo status"
                className="inline-flex rounded-full border border-border/80 bg-surface/70 p-0.5"
              >
                {(
                  [
                    { id: "needs_review", label: "Needs review" },
                    { id: "all", label: "All" },
                    { id: "approved", label: "Approved" },
                    { id: "rejected", label: "Rejected" },
                  ] as const
                ).map((pill) => (
                  <button
                    key={pill.id}
                    type="button"
                    role="tab"
                    aria-selected={photoFilter === pill.id}
                    onClick={() => {
                      setPhotoFilter(pill.id);
                      setPhotoPage(1);
                    }}
                    className={cn(
                      "rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-colors",
                      photoFilter === pill.id
                        ? "bg-card font-semibold text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {pill.label}
                  </button>
                ))}
              </div>
              <span className="text-sm font-medium tabular-nums text-muted-foreground">
                {fmtNumber(photoGroups.length)}{" "}
                {photoGroups.length === 1 ? "member" : "members"}
              </span>
            </div>
          </div>

          {visiblePhotoGroups.length === 0 ? (
            <div className="p-10">
              <EmptyState
                title={
                  photoFilter === "needs_review"
                    ? "All photos reviewed"
                    : "No matching photos"
                }
                description={
                  photoFilter === "needs_review"
                    ? "New member portraits and gallery uploads awaiting moderation appear here."
                    : "Try switching status filters or clearing your search."
                }
              />
            </div>
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Member</Th>
                  <Th>Photos</Th>
                  <Th>Count</Th>
                  <Th>Latest upload</Th>
                  <Th>Status</Th>
                  <Th className="text-right">Action</Th>
                </tr>
              </thead>
              <tbody>
                {visiblePhotoGroups.map((group) => {
                  const previewPhotos = group.photos.slice(0, 4);
                  const overflowCount = Math.max(0, group.photos.length - 4);
                  const statusTone: "warning" | "success" | "danger" =
                    group.pendingCount > 0
                      ? "warning"
                      : group.approvedCount > 0
                        ? "success"
                        : "danger";
                  const statusLabel =
                    group.pendingCount > 0
                      ? `${group.pendingCount} pending`
                      : group.approvedCount === group.photos.length
                        ? "Approved"
                        : group.rejectedCount === group.photos.length
                          ? "Rejected"
                          : `${group.approvedCount} approved · ${group.rejectedCount} rejected`;

                  return (
                    <tr
                      key={group.userId}
                      className="cursor-pointer transition-colors hover:bg-muted/35"
                      onClick={() => setReviewingPhotoUserId(group.userId)}
                    >
                      <Td>
                        <div className="flex items-center gap-3">
                          <Avatar
                            name={group.userName}
                            src={
                              group.member?.avatarUrl ||
                              group.photos[0]?.url ||
                              null
                            }
                            className="h-9 w-9 shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="max-w-[190px] truncate text-[15px] font-semibold text-foreground">
                              {group.userName}
                            </p>
                            <p className="max-w-[210px] truncate text-[13px] text-muted-foreground">
                              {group.member
                                ? `@${group.member.username}${group.member.country ? ` · ${group.member.country}` : ""}`
                                : group.userId}
                            </p>
                          </div>
                        </div>
                      </Td>

                      <Td>
                        <div className="flex items-center gap-1.5">
                          {previewPhotos.map((photo, idx) => (
                            <span
                              key={photo.id}
                              className="relative inline-block h-11 w-9 shrink-0 overflow-hidden rounded-md border border-border bg-black/50"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element -- compact photo preview */}
                              <img
                                src={photo.url}
                                alt={`${group.userName} photo ${idx + 1}`}
                                className="h-full w-full object-cover"
                              />
                            </span>
                          ))}
                          {overflowCount > 0 ? (
                            <span className="inline-flex h-11 min-w-9 items-center justify-center rounded-md border border-border bg-surface px-1.5 text-xs font-semibold tabular-nums text-muted-foreground">
                              +{overflowCount}
                            </span>
                          ) : null}
                        </div>
                      </Td>

                      <Td className="whitespace-nowrap">
                        <span className="text-sm font-semibold tabular-nums text-foreground">
                          {group.photos.length}{" "}
                          {group.photos.length === 1 ? "photo" : "photos"}
                        </span>
                      </Td>

                      <Td className="whitespace-nowrap text-[13px] tabular-nums text-muted-foreground">
                        {group.latestAt
                          ? fmtDateTime(new Date(group.latestAt).toISOString())
                          : "—"}
                      </Td>

                      <Td className="whitespace-nowrap">
                        <Badge tone={statusTone} dot>
                          {statusLabel}
                        </Badge>
                      </Td>

                      <Td
                        className="whitespace-nowrap text-right"
                        onClick={(event) => event.stopPropagation()}
                      >
                        <div className="inline-flex items-center justify-end gap-3">
                          <Link
                            href={`/find-love/users/${group.userId}`}
                            className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
                          >
                            Profile
                          </Link>
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() => setReviewingPhotoUserId(group.userId)}
                          >
                            {group.pendingCount > 0 ? "Review" : "View"}
                          </Button>
                        </div>
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          )}
          <Pagination
            page={photoCurrentPage}
            total={photoGroups.length}
            onPage={setPhotoPage}
          />
        </Card>
      ) : null}

      {/* ================================================================ */}
      {/* MODAL 1: UNIFIED ID + LINKED PAYMENT REVIEW                      */}
      {/* ================================================================ */}
      <VerificationReviewDialog
        member={reviewingMember}
        linkedPayment={
          reviewingMember ? openPaymentByUserId.get(reviewingMember.id) ?? null : null
        }
        now={now}
        live={live}
        onClose={() => setReviewingMemberId(null)}
        onVerify={handleVerifyDecision}
        onApprovePayment={handleApprovePayment}
        onRejectPayment={handleRejectPayment}
        onOpenLightbox={(title, images, index) =>
          setLightbox({ title, images, index })
        }
      />

      {/* ================================================================ */}
      {/* MODAL 2: PAYMENT RECEIPT REVIEW                                  */}
      {/* ================================================================ */}
      <PaymentReviewDialog
        payment={reviewingPayment}
        onClose={() => setReviewingPaymentId(null)}
        onApprove={handleApprovePayment}
        onReject={handleRejectPayment}
        onReopen={handleReopenPayment}
        onOpenLightbox={(title, images, index) =>
          setLightbox({ title, images, index })
        }
      />

      {/* ================================================================ */}
      {/* MODAL 3: MEMBER PHOTOS REVIEW (One person at a time)             */}
      {/* ================================================================ */}
      <MemberPhotosReviewDialog
        group={reviewingPhotoGroup}
        index={reviewingPhotoGroupIndex}
        total={photoGroups.length}
        moderatingPhotoId={moderatingPhotoId}
        approvingAll={
          reviewingPhotoGroup
            ? approvingMemberId === reviewingPhotoGroup.userId
            : false
        }
        onClose={() => setReviewingPhotoUserId(null)}
        onPrev={() => {
          if (reviewingPhotoGroupIndex > 0) {
            setReviewingPhotoUserId(
              photoGroups[reviewingPhotoGroupIndex - 1].userId,
            );
          }
        }}
        onNext={() => {
          if (
            reviewingPhotoGroupIndex >= 0 &&
            reviewingPhotoGroupIndex < photoGroups.length - 1
          ) {
            setReviewingPhotoUserId(
              photoGroups[reviewingPhotoGroupIndex + 1].userId,
            );
          }
        }}
        onApprovePhoto={(photo) => handleModeratePhoto(photo, "approved", "")}
        onRejectPhoto={(photo) => setRejectingPhoto(photo)}
        onApproveAll={async (group) => {
          const nextUserId =
            reviewingPhotoGroupIndex >= 0 &&
            reviewingPhotoGroupIndex < photoGroups.length - 1
              ? photoGroups[reviewingPhotoGroupIndex + 1].userId
              : null;
          const ok = await handleApproveAllForMember(
            group.userId,
            group.userName,
            group.photos,
          );
          if (ok && nextUserId && photoFilter === "needs_review") {
            setReviewingPhotoUserId(nextUserId);
          }
        }}
        onOpenLightbox={(title, images, index) =>
          setLightbox({ title, images, index })
        }
      />

      {/* ================================================================ */}
      {/* MODAL 4: PHOTO REJECTION REASON                                  */}
      {/* ================================================================ */}
      <RejectPhotoDialog
        photo={rejectingPhoto}
        busy={rejectingPhoto ? moderatingPhotoId === rejectingPhoto.id : false}
        onClose={() => setRejectingPhoto(null)}
        onConfirm={async (reason) => {
          if (!rejectingPhoto) return;
          const ok = await handleModeratePhoto(rejectingPhoto, "rejected", reason);
          if (ok) setRejectingPhoto(null);
        }}
      />

      {/* ================================================================ */}
      {/* FULL-VIEWPORT LIGHTBOX (Documents, Receipts, Photos)             */}
      {/* ================================================================ */}
      <FullViewportLightbox
        state={lightbox}
        onClose={() => setLightbox(null)}
        onChangeIndex={(index) =>
          setLightbox((prev) => (prev ? { ...prev, index } : null))
        }
      />
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Modal 1: Unified ID Verification + Linked Payment Receipt                  */
/* -------------------------------------------------------------------------- */

function VerificationReviewDialog({
  member,
  linkedPayment,
  now,
  live,
  onClose,
  onVerify,
  onApprovePayment,
  onRejectPayment,
  onOpenLightbox,
}: {
  member: Member | null;
  linkedPayment: ManualPaymentAdmin | null;
  now: number;
  live: boolean;
  onClose: () => void;
  onVerify: (
    member: Member,
    decision: Member["verification"],
    reason: string,
  ) => Promise<boolean>;
  onApprovePayment: (payment: ManualPaymentAdmin) => Promise<boolean>;
  onRejectPayment: (payment: ManualPaymentAdmin, reason: string) => Promise<boolean>;
  onOpenLightbox: (title: string, images: LightboxImage[], index: number) => void;
}) {
  const isAdult = member ? adult(member.dob, now) : false;
  const [decision, setDecision] = useState<Member["verification"]>("verified");
  const [reason, setReason] = useState("");
  const [busyVerify, setBusyVerify] = useState(false);

  const [busyPayment, setBusyPayment] = useState(false);
  const [showRejectPay, setShowRejectPay] = useState(false);
  const [rejectPayReason, setRejectPayReason] = useState("");

  const effectiveDecision: Member["verification"] =
    !isAdult && decision === "verified" ? "rejected" : decision;

  const docImages: LightboxImage[] = useMemo(() => {
    if (!member || !live || !member.verificationId) return [];
    const list: LightboxImage[] = [
      {
        url: `/api/find-love/verifications/${member.verificationId}/front`,
        label: `${member.document} · Front`,
      },
    ];
    if (member.hasDocumentBack) {
      list.push({
        url: `/api/find-love/verifications/${member.verificationId}/back`,
        label: `${member.document} · Back`,
      });
    }
    return list;
  }, [member, live]);

  async function submitDecision(event: React.FormEvent) {
    event.preventDefault();
    if (!member || busyVerify) return;
    setBusyVerify(true);
    try {
      const ok = await onVerify(member, effectiveDecision, reason.trim());
      if (ok) {
        setReason("");
        onClose();
      }
    } finally {
      setBusyVerify(false);
    }
  }

  return (
    <Dialog
      open={member !== null}
      onClose={() => {
        if (!busyVerify && !busyPayment) {
          setShowRejectPay(false);
          setRejectPayReason("");
          onClose();
        }
      }}
      size="2xl"
      title={member ? member.name : "Review verification"}
      description={
        member
          ? `@${member.username} · ${member.document} · DOB ${member.dob ? dateLabel(member.dob) : "Not provided"} (${isAdult ? "18+" : "Under 18"})`
          : undefined
      }
      footer={
        <>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={busyVerify || busyPayment}
            onClick={onClose}
          >
            Close
          </Button>
          <Button
            type="submit"
            form="findlove-verify-form"
            size="sm"
            variant={effectiveDecision === "rejected" ? "destructive" : "primary"}
            loading={busyVerify}
          >
            {effectiveDecision === "verified"
              ? "Approve 18+"
              : effectiveDecision === "resubmission_required"
                ? "Request resubmission"
                : "Reject verification"}
          </Button>
        </>
      }
    >
      {member ? (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left: Identity Document Front / Back */}
          <div className="space-y-3 lg:col-span-6">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Identity document
              </p>
              <TierBadge tier={memberTier(member)} />
            </div>

            {docImages.length === 0 ? (
              <div className="flex min-h-[200px] flex-col items-center justify-center gap-2 rounded-xl border border-border bg-surface/50 p-6 text-center text-sm text-muted-foreground">
                <ImageOff className="h-5 w-5" aria-hidden />
                <span>No document image uploaded.</span>
              </div>
            ) : (
              <div className={cn("grid gap-3", docImages.length > 1 ? "sm:grid-cols-2" : "grid-cols-1")}>
                {docImages.map((doc, index) => (
                  <button
                    key={doc.url}
                    type="button"
                    onClick={() => onOpenLightbox(member.name, docImages, index)}
                    className="group overflow-hidden rounded-xl border border-border bg-black/50 text-left transition-colors hover:border-primary/60"
                  >
                    <div className="relative aspect-[4/3] w-full overflow-hidden">
                      {/* eslint-disable-next-line @next/next/no-img-element -- authenticated ID document */}
                      <img
                        src={doc.url}
                        alt={doc.label}
                        className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                      />
                      <span className="pointer-events-none absolute right-2 top-2 inline-flex h-7 w-7 items-center justify-center rounded-full bg-black/70 text-white opacity-0 transition-opacity group-hover:opacity-100">
                        <Maximize2 className="h-3.5 w-3.5" aria-hidden />
                      </span>
                    </div>
                    <div className="flex items-center justify-between border-t border-border/70 bg-surface px-3 py-2 text-xs">
                      <span className="font-medium text-foreground">{doc.label}</span>
                      <span className="text-muted-foreground">Inspect</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right: Linked Payment (if pending) + Verification Decision */}
          <div className="space-y-5 lg:col-span-6">
            {linkedPayment ? (
              <div className="space-y-3 rounded-xl border border-border bg-surface/50 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-warning">
                      Pending payment receipt
                    </p>
                    <p className="mt-1 text-sm font-semibold text-foreground tabular-nums">
                      {formatMinorRwf(linkedPayment.amount_minor, linkedPayment.currency)} ·{" "}
                      {linkedPayment.plan.name}
                    </p>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {linkedPayment.reference} ·{" "}
                      {PROVIDER_LABEL[linkedPayment.payment_method.provider]}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onOpenLightbox(
                        `${member.name} · ${linkedPayment.reference}`,
                        [
                          {
                            url: `/api/manual-payments/${linkedPayment.id}/receipt`,
                            label: `${linkedPayment.reference} · Receipt`,
                            sublabel: formatMinorRwf(
                              linkedPayment.amount_minor,
                              linkedPayment.currency,
                            ),
                          },
                        ],
                        0,
                      )
                    }
                    className="h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-border bg-black/50 transition-colors hover:border-primary"
                    title="Inspect payment receipt"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- authenticated receipt image */}
                    <img
                      src={`/api/manual-payments/${linkedPayment.id}/receipt`}
                      alt="Payment receipt"
                      className="h-full w-full object-cover"
                    />
                  </button>
                </div>

                {showRejectPay ? (
                  <div className="space-y-2 border-t border-border/70 pt-3">
                    <Input
                      value={rejectPayReason}
                      onChange={(e) => setRejectPayReason(e.target.value)}
                      placeholder="Rejection reason (min. 3 characters)"
                    />
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="destructive"
                        loading={busyPayment}
                        disabled={rejectPayReason.trim().length < 3}
                        onClick={async () => {
                          setBusyPayment(true);
                          try {
                            const ok = await onRejectPayment(
                              linkedPayment,
                              rejectPayReason.trim(),
                            );
                            if (ok) {
                              setShowRejectPay(false);
                              setRejectPayReason("");
                            }
                          } finally {
                            setBusyPayment(false);
                          }
                        }}
                      >
                        Confirm reject
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={busyPayment}
                        onClick={() => setShowRejectPay(false)}
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 border-t border-border/70 pt-3">
                    <Button
                      type="button"
                      size="sm"
                      loading={busyPayment}
                      onClick={async () => {
                        setBusyPayment(true);
                        try {
                          await onApprovePayment(linkedPayment);
                        } finally {
                          setBusyPayment(false);
                        }
                      }}
                    >
                      Approve payment
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={busyPayment}
                      onClick={() => setShowRejectPay(true)}
                      className="text-destructive hover:bg-destructive-soft hover:text-destructive"
                    >
                      Reject payment
                    </Button>
                  </div>
                )}
              </div>
            ) : null}

            <form
              id="findlove-verify-form"
              key={member.id}
              onSubmit={submitDecision}
              className="space-y-4"
            >
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Identity decision
                </p>
                <div className="flex flex-wrap gap-2" role="radiogroup">
                  {(
                    [
                      { id: "verified" as const, label: "Approve 18+", disabled: !isAdult },
                      {
                        id: "resubmission_required" as const,
                        label: "Resubmission",
                        disabled: false,
                      },
                      { id: "rejected" as const, label: "Reject", disabled: false, destructive: true },
                    ] as const
                  ).map((item) => {
                    const selected = effectiveDecision === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="radio"
                        disabled={item.disabled}
                        aria-checked={selected}
                        onClick={() => setDecision(item.id)}
                        className={cn(
                          "rounded-lg border px-3.5 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40",
                          selected
                            ? "destructive" in item && item.destructive
                              ? "border-destructive bg-destructive-soft font-semibold text-destructive"
                              : "border-primary bg-primary/10 font-semibold text-primary"
                            : "border-border bg-surface/50 text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-muted-foreground">
                  Audit reason
                </span>
                <Input
                  required
                  minLength={5}
                  maxLength={500}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Reason (min. 5 characters)"
                />
              </label>
            </form>
          </div>
        </div>
      ) : null}
    </Dialog>
  );
}

/* -------------------------------------------------------------------------- */
/* Modal 2: Manual Payment Receipt Review                                     */
/* -------------------------------------------------------------------------- */

function PaymentReviewDialog({
  payment,
  onClose,
  onApprove,
  onReject,
  onReopen,
  onOpenLightbox,
}: {
  payment: ManualPaymentAdmin | null;
  onClose: () => void;
  onApprove: (payment: ManualPaymentAdmin) => Promise<boolean>;
  onReject: (payment: ManualPaymentAdmin, reason: string) => Promise<boolean>;
  onReopen: (payment: ManualPaymentAdmin) => Promise<boolean>;
  onOpenLightbox: (title: string, images: LightboxImage[], index: number) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [rejectMode, setRejectMode] = useState(false);
  const [rejectReason, setRejectReason] = useState("");

  const isOpen =
    payment?.status === "pending" || payment?.status === "under_review";
  const receiptUrl = payment ? `/api/manual-payments/${payment.id}/receipt` : "";
  const memberName =
    payment?.user.display_name || payment?.user.email || "Member";

  function handleClose() {
    if (busy) return;
    setRejectMode(false);
    setRejectReason("");
    onClose();
  }

  return (
    <Dialog
      open={payment !== null}
      onClose={handleClose}
      size="2xl"
      title={payment ? `${memberName} · ${payment.reference}` : "Payment review"}
      description={
        payment
          ? `${payment.plan.name} · ${formatMinorRwf(payment.amount_minor, payment.currency)}`
          : undefined
      }
      footer={
        payment ? (
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <Link
              href={`/find-love/users/${payment.user.id}`}
              className="text-sm font-medium text-muted-foreground hover:text-foreground"
            >
              Open member profile
            </Link>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={busy}
                onClick={handleClose}
              >
                Close
              </Button>
              {isOpen && !rejectMode ? (
                <>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={busy}
                    onClick={() => setRejectMode(true)}
                    className="text-destructive hover:bg-destructive-soft hover:text-destructive"
                  >
                    Reject
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    loading={busy}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        const ok = await onApprove(payment);
                        if (ok) handleClose();
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    Approve &amp; activate
                  </Button>
                </>
              ) : null}
              {payment.status === "rejected" ? (
                <Button
                  type="button"
                  size="sm"
                  loading={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      const ok = await onReopen(payment);
                      if (ok) handleClose();
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  Restore to pending
                </Button>
              ) : null}
            </div>
          </div>
        ) : null
      }
    >
      {payment ? (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <button
              type="button"
              onClick={() =>
                onOpenLightbox(
                  `${memberName} · ${payment.reference}`,
                  [
                    {
                      url: receiptUrl,
                      label: `${payment.reference} · Payment receipt`,
                      sublabel: formatMinorRwf(payment.amount_minor, payment.currency),
                    },
                  ],
                  0,
                )
              }
              className="group relative flex aspect-[4/5] w-full items-center justify-center overflow-hidden rounded-xl border border-border bg-black/70 transition-colors hover:border-primary/60"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- authenticated payment receipt */}
              <img
                src={receiptUrl}
                alt={`Receipt for ${payment.reference}`}
                className="h-full w-full object-contain"
              />
              <span className="pointer-events-none absolute right-3 top-3 inline-flex h-8 w-8 items-center justify-center rounded-full bg-black/70 text-white opacity-0 transition-opacity group-hover:opacity-100">
                <Maximize2 className="h-4 w-4" aria-hidden />
              </span>
            </button>
          </div>

          <div className="space-y-5 lg:col-span-6">
            <dl className="divide-y divide-border/70 rounded-xl border border-border bg-surface/40 text-sm">
              <div className="flex items-center justify-between gap-4 px-4 py-3">
                <dt className="text-muted-foreground">Status</dt>
                <dd>
                  <Badge
                    tone={
                      payment.status === "approved"
                        ? "success"
                        : payment.status === "rejected"
                          ? "danger"
                          : "warning"
                    }
                    dot
                  >
                    {STATUS_LABEL[payment.status]}
                  </Badge>
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 px-4 py-3">
                <dt className="text-muted-foreground">Amount</dt>
                <dd className="font-semibold tabular-nums text-foreground">
                  {formatMinorRwf(payment.amount_minor, payment.currency)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 px-4 py-3">
                <dt className="text-muted-foreground">Plan</dt>
                <dd className="font-medium text-foreground">{payment.plan.name}</dd>
              </div>
              <div className="flex items-center justify-between gap-4 px-4 py-3">
                <dt className="text-muted-foreground">Provider</dt>
                <dd className="font-medium text-foreground">
                  {PROVIDER_LABEL[payment.payment_method.provider]}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 px-4 py-3">
                <dt className="text-muted-foreground">Submitted</dt>
                <dd className="tabular-nums text-foreground">
                  {fmtDateTime(payment.created_at)}
                </dd>
              </div>
              {payment.rejection_reason ? (
                <div className="px-4 py-3">
                  <dt className="text-xs font-medium text-destructive">
                    Rejection reason
                  </dt>
                  <dd className="mt-1 text-sm text-foreground">
                    {payment.rejection_reason}
                  </dd>
                </div>
              ) : null}
            </dl>

            {rejectMode ? (
              <div className="space-y-3 rounded-xl border border-destructive/30 bg-destructive-soft/40 p-4">
                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-destructive">
                    Reason for rejecting this receipt
                  </span>
                  <Input
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    placeholder="Reason (min. 3 characters)"
                  />
                </label>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    loading={busy}
                    disabled={rejectReason.trim().length < 3}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        const ok = await onReject(payment, rejectReason.trim());
                        if (ok) handleClose();
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    Confirm rejection
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={busy}
                    onClick={() => setRejectMode(false)}
                  >
                    Cancel
                  </Button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </Dialog>
  );
}

/* -------------------------------------------------------------------------- */
/* Modal 3: Member Photos Review (One person at a time)                       */
/* -------------------------------------------------------------------------- */

function MemberPhotosReviewDialog({
  group,
  index,
  total,
  moderatingPhotoId,
  approvingAll,
  onClose,
  onPrev,
  onNext,
  onApprovePhoto,
  onRejectPhoto,
  onApproveAll,
  onOpenLightbox,
}: {
  group: PhotoGroup | null;
  index: number;
  total: number;
  moderatingPhotoId: string | null;
  approvingAll: boolean;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
  onApprovePhoto: (photo: PhotoModerationItem) => Promise<boolean>;
  onRejectPhoto: (photo: PhotoModerationItem) => void;
  onApproveAll: (group: PhotoGroup) => Promise<void>;
  onOpenLightbox: (title: string, images: LightboxImage[], index: number) => void;
}) {
  const unapprovedCount = group
    ? group.photos.filter((p) => p.status !== "approved").length
    : 0;

  const lightboxImages: LightboxImage[] = useMemo(() => {
    if (!group) return [];
    return group.photos.map((item, idx) => ({
      url: item.url,
      label: `${group.userName} · ${item.type === "profile" ? "Primary" : `Photo ${idx + 1}`}`,
      sublabel: `${item.status} · ${fmtDateTime(item.uploadedAt)}`,
    }));
  }, [group]);

  return (
    <Dialog
      open={group !== null}
      onClose={onClose}
      size="2xl"
      title={group ? `${group.userName} · Photos` : "Review photos"}
      description={
        group
          ? `${group.member ? `@${group.member.username} · ` : ""}${group.photos.length} ${group.photos.length === 1 ? "photo" : "photos"} · Member ${index + 1} of ${total}`
          : undefined
      }
      footer={
        group ? (
          <div className="flex w-full flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={index <= 0}
                onClick={onPrev}
              >
                <ChevronLeft className="h-4 w-4" aria-hidden />
                Prev member
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={index < 0 || index >= total - 1}
                onClick={onNext}
              >
                Next member
                <ChevronRight className="h-4 w-4" aria-hidden />
              </Button>
              <Link
                href={`/find-love/users/${group.userId}`}
                className="ml-1 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
              >
                Open profile
              </Link>
            </div>

            <div className="flex items-center gap-2">
              {unapprovedCount > 0 ? (
                <Button
                  type="button"
                  size="sm"
                  loading={approvingAll}
                  onClick={() => void onApproveAll(group)}
                >
                  <Check className="h-3.5 w-3.5" aria-hidden />
                  Approve all ({unapprovedCount})
                </Button>
              ) : null}
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={onClose}
              >
                Done
              </Button>
            </div>
          </div>
        ) : undefined
      }
    >
      {group ? (
        <div
          className={cn(
            "grid gap-3.5",
            group.photos.length <= 2
              ? "grid-cols-2 sm:max-w-lg"
              : group.photos.length === 3
                ? "grid-cols-2 sm:grid-cols-3"
                : "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4",
          )}
        >
          {group.photos.map((photo, idx) => {
            const busy = moderatingPhotoId === photo.id || approvingAll;
            const isApproved = photo.status === "approved";
            const isRejected = photo.status === "rejected";
            return (
              <div
                key={photo.id}
                className="flex flex-col overflow-hidden rounded-xl border border-border bg-surface"
              >
                <button
                  type="button"
                  onClick={() =>
                    onOpenLightbox(
                      `${group.userName} (${group.photos.length})`,
                      lightboxImages,
                      idx,
                    )
                  }
                  className="group relative aspect-[4/5] w-full overflow-hidden bg-black/50"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- member photo */}
                  <img
                    src={photo.url}
                    alt={`${group.userName} photo ${idx + 1}`}
                    className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                  />
                  <span className="pointer-events-none absolute left-2 top-2 rounded-md bg-black/65 px-2 py-0.5 text-[11px] font-semibold text-white backdrop-blur-sm">
                    {photo.type === "profile" ? "Primary" : `#${idx + 1}`}
                  </span>
                  <span className="pointer-events-none absolute right-2 top-2 inline-flex h-7 w-7 items-center justify-center rounded-full bg-black/65 text-white opacity-0 backdrop-blur-sm transition-opacity group-hover:opacity-100">
                    <Maximize2 className="h-3.5 w-3.5" aria-hidden />
                  </span>
                </button>

                <div className="flex flex-1 flex-col justify-between gap-2 p-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span
                      className={cn(
                        "inline-flex items-center gap-1.5 font-semibold capitalize",
                        isApproved
                          ? "text-success"
                          : isRejected || photo.status === "flagged"
                            ? "text-destructive"
                            : "text-warning",
                      )}
                    >
                      <span
                        className={cn(
                          "h-1.5 w-1.5 rounded-full",
                          isApproved
                            ? "bg-success"
                            : isRejected || photo.status === "flagged"
                              ? "bg-destructive"
                              : "bg-warning",
                        )}
                        aria-hidden
                      />
                      {photo.status}
                    </span>
                    <span className="truncate text-[11px] tabular-nums text-muted-foreground">
                      {new Date(photo.uploadedAt).toLocaleDateString("en-GB", {
                        day: "2-digit",
                        month: "short",
                      })}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {!isApproved ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        className="flex-1"
                        loading={moderatingPhotoId === photo.id}
                        disabled={approvingAll}
                        onClick={() => void onApprovePhoto(photo)}
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden />
                        Approve
                      </Button>
                    ) : null}
                    {!isRejected ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className={cn(
                          "text-destructive hover:bg-destructive-soft hover:text-destructive",
                          isApproved ? "w-full" : "",
                        )}
                        disabled={busy}
                        onClick={() => onRejectPhoto(photo)}
                      >
                        Reject
                      </Button>
                    ) : null}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : null}
    </Dialog>
  );
}

/* -------------------------------------------------------------------------- */
/* Modal 4: Reject Photo Reason                                               */
/* -------------------------------------------------------------------------- */

function RejectPhotoDialog({
  photo,
  busy,
  onClose,
  onConfirm,
}: {
  photo: PhotoModerationItem | null;
  busy: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void>;
}) {
  const [reason, setReason] = useState("");

  return (
    <Dialog
      open={photo !== null}
      onClose={() => {
        if (!busy) {
          setReason("");
          onClose();
        }
      }}
      size="md"
      title={photo ? `Reject photo · ${photo.userName}` : "Reject photo"}
      footer={
        <>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={busy}
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            loading={busy}
            disabled={reason.trim().length < 3}
            onClick={async () => {
              await onConfirm(reason.trim());
              setReason("");
            }}
          >
            Reject photo
          </Button>
        </>
      }
    >
      <label className="block space-y-1.5">
        <span className="text-xs font-medium text-muted-foreground">
          Rejection reason
        </span>
        <Input
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Blurry, impersonation, or policy violation…"
        />
      </label>
    </Dialog>
  );
}

/* -------------------------------------------------------------------------- */
/* Shared Full-Viewport Zero-Scroll Lightbox                                  */
/* -------------------------------------------------------------------------- */

function FullViewportLightbox({
  state,
  onClose,
  onChangeIndex,
}: {
  state: { title: string; images: LightboxImage[]; index: number } | null;
  onClose: () => void;
  onChangeIndex: (index: number) => void;
}) {
  const [zoomed, setZoomed] = useState(false);
  const [rotation, setRotation] = useState(0);

  const open = state !== null && state.images.length > 0;
  const total = state?.images.length ?? 0;
  const activeIndex = state
    ? Math.min(Math.max(0, state.index), Math.max(0, total - 1))
    : 0;
  const active = state?.images[activeIndex] ?? null;

  function stepTo(nextIndex: number) {
    setZoomed(false);
    setRotation(0);
    onChangeIndex(nextIndex);
  }

  function handleClose() {
    setZoomed(false);
    setRotation(0);
    onClose();
  }

  useEffect(() => {
    if (!open) return;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setZoomed(false);
        setRotation(0);
        onClose();
      } else if (total > 1 && event.key === "ArrowLeft") {
        setZoomed(false);
        setRotation(0);
        onChangeIndex((activeIndex - 1 + total) % total);
      } else if (total > 1 && event.key === "ArrowRight") {
        setZoomed(false);
        setRotation(0);
        onChangeIndex((activeIndex + 1) % total);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, activeIndex, total, onClose, onChangeIndex]);

  if (!open || !state || !active) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={active.label}
      className="fixed inset-0 z-[60] flex flex-col bg-black/92 backdrop-blur-md"
      onClick={handleClose}
    >
      <div
        className="flex shrink-0 items-center justify-between gap-4 px-5 py-4 sm:px-8"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="min-w-0">
          <p className="truncate text-base font-semibold text-white">
            {active.label}
          </p>
          <p className="mt-0.5 text-xs tabular-nums text-white/65">
            {activeIndex + 1} / {total}
            {active.sublabel ? ` · ${active.sublabel}` : ""}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => setZoomed((z) => !z)}
            aria-label={zoomed ? "Fit" : "Zoom"}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white/85 transition-colors hover:bg-white/15 hover:text-white"
          >
            {zoomed ? (
              <ZoomOut className="h-4 w-4" aria-hidden />
            ) : (
              <ZoomIn className="h-4 w-4" aria-hidden />
            )}
          </button>
          <button
            type="button"
            onClick={() => setRotation((r) => (r + 90) % 360)}
            aria-label="Rotate"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white/85 transition-colors hover:bg-white/15 hover:text-white"
          >
            <RotateCw className="h-4 w-4" aria-hidden />
          </button>
          <a
            href={active.url}
            target="_blank"
            rel="noreferrer"
            aria-label="Open original"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white/85 transition-colors hover:bg-white/15 hover:text-white"
          >
            <ExternalLink className="h-4 w-4" aria-hidden />
          </a>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close"
            className="ml-1 inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white transition-colors hover:bg-white/20"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>
      </div>

      <div className="relative flex min-h-0 flex-1 items-center justify-center px-14 py-2 sm:px-20">
        {/* eslint-disable-next-line @next/next/no-img-element -- full-resolution image preview */}
        <img
          key={active.url}
          src={active.url}
          alt={active.label}
          onClick={(event) => {
            event.stopPropagation();
            setZoomed((z) => !z);
          }}
          style={{
            transform: `rotate(${rotation}deg) scale(${zoomed ? 1.7 : 1})`,
          }}
          className={cn(
            "max-h-full max-w-full rounded-xl object-contain shadow-2xl transition-transform duration-200 select-none",
            zoomed ? "cursor-zoom-out" : "cursor-zoom-in",
          )}
        />

        {total > 1 ? (
          <>
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                stepTo((activeIndex - 1 + total) % total);
              }}
              aria-label="Previous"
              className="absolute left-4 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white backdrop-blur-md transition-colors hover:bg-white/20 sm:left-6"
            >
              <ChevronLeft className="h-5 w-5" aria-hidden />
            </button>
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                stepTo((activeIndex + 1) % total);
              }}
              aria-label="Next"
              className="absolute right-4 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white backdrop-blur-md transition-colors hover:bg-white/20 sm:right-6"
            >
              <ChevronRight className="h-5 w-5" aria-hidden />
            </button>
          </>
        ) : null}
      </div>

      <div className="h-6 shrink-0" />
    </div>
  );
}
