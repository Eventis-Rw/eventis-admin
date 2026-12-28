import type { Metadata } from "next";

import { FindLoveVerificationsWorkspace } from "@/components/find-love/verifications-workspace";
import { ErrorState } from "@/components/ui/states";
import { apiFetch, toResult } from "@/lib/api";
import { API_BASE_URL, USE_MOCK_DATA } from "@/lib/config";
import type { LiveMembershipSnapshot } from "@/lib/find-love/membership-actions";
import { seedMembershipDemo } from "@/lib/find-love/membership-demo";
import { getFindLoveStore } from "@/lib/find-love/store";
import type { PhotoModerationItem } from "@/lib/find-love/types";
import { loadManualPaymentsPage } from "@/lib/manual-payments/data";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = {
  title: "Verifications",
  description:
    "Review Find Love 18+ identity verifications, payment receipts, and profile photos in one place.",
};

function normalizePhotoUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `${API_BASE_URL}${trimmed.startsWith("/") ? "" : "/"}${trimmed}`;
}

export default async function FindLoveVerificationPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const [{ token }, params] = await Promise.all([requireAdmin(), searchParams]);
  const initialTab =
    params.tab === "payments" || params.tab === "photos"
      ? params.tab
      : "verifications";

  if (USE_MOCK_DATA) {
    const demoSnapshot: LiveMembershipSnapshot = {
      state: seedMembershipDemo(),
      revision: 1,
    };
    return (
      <FindLoveVerificationsWorkspace
        initialSnapshot={demoSnapshot}
        initialPayments={[]}
        initialPhotos={getFindLoveStore().photos}
        initialTab={initialTab}
        live={false}
      />
    );
  }

  const [workspaceRes, paymentsRes, photosRes] = await Promise.all([
    toResult(() =>
      apiFetch<LiveMembershipSnapshot>("/admin/findlove-workspace", { token }),
    ),
    loadManualPaymentsPage(token, {
      platform: "findlove",
      page: 1,
      limit: 100,
    }),
    toResult(() =>
      apiFetch<PhotoModerationItem[]>("/admin/findlove/photos", { token }),
    ),
  ]);

  if (!workspaceRes.ok) {
    return (
      <ErrorState
        title="Could not load verifications"
        message={workspaceRes.error}
      />
    );
  }

  const normalizedPhotos: PhotoModerationItem[] = (
    photosRes.ok ? photosRes.data : []
  ).map((photo) => ({
    ...photo,
    url: normalizePhotoUrl(photo.url),
  }));

  const primaryPhotoByUser = new Map<string, string>();
  for (const photo of normalizedPhotos) {
    if (!photo.url || photo.status === "rejected") continue;
    if (photo.type === "profile" || !primaryPhotoByUser.has(photo.userId)) {
      primaryPhotoByUser.set(photo.userId, photo.url);
    }
  }

  const enrichedSnapshot: LiveMembershipSnapshot = {
    ...workspaceRes.data,
    state: {
      ...workspaceRes.data.state,
      members: workspaceRes.data.state.members.map((member) => ({
        ...member,
        avatarUrl: member.avatarUrl || primaryPhotoByUser.get(member.id) || null,
      })),
    },
  };

  return (
    <FindLoveVerificationsWorkspace
      initialSnapshot={enrichedSnapshot}
      initialPayments={paymentsRes.ok ? paymentsRes.data.items : []}
      initialPhotos={normalizedPhotos}
      initialTab={initialTab}
      live
    />
  );
}
