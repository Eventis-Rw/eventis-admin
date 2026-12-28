import { notFound } from "next/navigation";
import { apiFetch } from "@/lib/api";
import { API_BASE_URL, USE_MOCK_DATA } from "@/lib/config";
import { fullName } from "@/lib/format";
import { cachedFetch, tokenCacheId } from "@/lib/server-cache";
import { requireAdmin } from "@/lib/session";
import {
  seedMembershipDemo,
  type MemberPhoto,
} from "@/lib/find-love/membership-demo";
import type { LiveMembershipSnapshot } from "@/lib/find-love/membership-actions";
import type { PhotoModerationItem } from "@/lib/find-love/types";
import { MembershipWorkspace, type MembershipView } from "./workspace";

function normalizePhotoUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `${API_BASE_URL}${trimmed.startsWith("/") ? "" : "/"}${trimmed}`;
}

async function loadFindLovePhotosMap(token: string) {
  const photos = await cachedFetch(
    `findlove-photos:${tokenCacheId(token)}`,
    20_000,
    () =>
      apiFetch<PhotoModerationItem[]>("/admin/findlove/photos", { token }).catch(
        () => [] as PhotoModerationItem[],
      ),
    (items) => items.length > 0,
  );

  const byUser = new Map<
    string,
    { primary: string | null; gallery: string[]; items: MemberPhoto[] }
  >();
  for (const photo of photos) {
    const url = photo.url ? normalizePhotoUrl(photo.url) : "";
    if (!url) continue;
    const entry = byUser.get(photo.userId) ?? {
      primary: null,
      gallery: [],
      items: [],
    };
    if (photo.type === "profile" && photo.status !== "rejected" && !entry.primary) {
      entry.primary = url;
    }
    if (!entry.gallery.includes(url)) {
      entry.gallery.push(url);
      entry.items.push({
        id: photo.id,
        url,
        type: photo.type,
        status: photo.status,
        uploadedAt: photo.uploadedAt,
      });
    }
    byUser.set(photo.userId, entry);
  }

  // Order each member's photos with primary profile photo first.
  for (const entry of byUser.values()) {
    entry.items.sort((a, b) =>
      a.type === b.type ? 0 : a.type === "profile" ? -1 : 1,
    );
    entry.gallery = entry.items.map((item) => item.url);
  }

  return byUser;
}

export async function MembershipPage(props: {
  view?: MembershipView;
  memberId?: string;
}) {
  const { user, token } = await requireAdmin();
  const adminName =
    user.displayName ??
    fullName({ firstName: null, lastName: null, displayName: null, phone: user.phone });

  if (USE_MOCK_DATA) {
    if (
      props.memberId &&
      !seedMembershipDemo().members.some((m) => m.id === props.memberId)
    )
      notFound();
    return <MembershipWorkspace {...props} adminName={adminName} />;
  }

  const [rawSnapshot, photosByUser] = await Promise.all([
    apiFetch<LiveMembershipSnapshot>("/admin/findlove-workspace", { token }),
    props.view === "members"
      ? loadFindLovePhotosMap(token)
      : Promise.resolve(
          new Map<
            string,
            { primary: string | null; gallery: string[]; items: MemberPhoto[] }
          >(),
        ),
  ]);

  const snapshot: LiveMembershipSnapshot =
    photosByUser.size > 0
      ? {
          ...rawSnapshot,
          state: {
            ...rawSnapshot.state,
            members: rawSnapshot.state.members.map((member) => {
              const found = photosByUser.get(member.id);
              const mergedPhotos = found?.gallery.length
                ? found.gallery
                : member.photos ?? [];
              const photoItems: MemberPhoto[] = found?.items.length
                ? found.items
                : mergedPhotos.map((url, idx) => ({
                    id: `${member.id}-photo-${idx}`,
                    url,
                    type: idx === 0 ? "profile" : "gallery",
                    status: "approved",
                  }));
              const firstApproved = photoItems.find((p) => p.status !== "rejected")?.url;
              const avatarUrl =
                member.avatarUrl || found?.primary || firstApproved || mergedPhotos[0] || null;
              return {
                ...member,
                avatarUrl,
                ...(mergedPhotos.length > 0 ? { photos: mergedPhotos } : {}),
                ...(photoItems.length > 0 ? { photoItems } : {}),
              };
            }),
          },
        }
      : rawSnapshot;

  if (
    props.memberId &&
    !snapshot.state.members.some((m) => m.id === props.memberId)
  )
    notFound();
  return (
    <MembershipWorkspace
      {...props}
      adminName={adminName}
      initialSnapshot={snapshot}
    />
  );
}
