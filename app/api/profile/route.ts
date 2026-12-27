import { revalidatePath } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";

import { API_BASE_URL, USE_MOCK_DATA } from "@/lib/config";
import { isAdmin } from "@/lib/permissions";
import { getSession } from "@/lib/session";

const MAX_AVATAR_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
]);

export async function PATCH(request: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json(
      { error: "Your session has expired. Please sign in again." },
      { status: 401 },
    );
  }
  if (!isAdmin(session.user)) {
    return NextResponse.json({ error: "Admin access is required." }, { status: 403 });
  }

  let incoming: FormData;
  try {
    incoming = await request.formData();
  } catch {
    return NextResponse.json({ error: "Invalid profile payload." }, { status: 400 });
  }

  const rawDisplayName = incoming.get("displayName");
  const displayName = typeof rawDisplayName === "string" ? rawDisplayName.trim() : "";
  const removeAvatar = incoming.get("removeAvatar") === "true";
  const avatarEntry = incoming.get("avatar_image");
  const avatarFile = avatarEntry instanceof File && avatarEntry.size > 0 ? avatarEntry : null;

  if (displayName && (displayName.length < 2 || displayName.length > 60)) {
    return NextResponse.json(
      { error: "Display name must be between 2 and 60 characters." },
      { status: 400 },
    );
  }

  if (avatarFile) {
    if (!ALLOWED_MIME_TYPES.has(avatarFile.type)) {
      return NextResponse.json(
        { error: "Please upload a JPG, PNG, WebP, GIF, or AVIF image." },
        { status: 400 },
      );
    }
    if (avatarFile.size > MAX_AVATAR_BYTES) {
      return NextResponse.json(
        { error: "Profile picture must be 5 MB or smaller." },
        { status: 400 },
      );
    }
  }

  if (USE_MOCK_DATA) {
    return NextResponse.json({
      displayName: displayName || session.user.displayName || "Admin",
      avatarUrl: removeAvatar ? null : session.user.avatarUrl,
    });
  }

  // Eventis API's updateProfileSchema requires at least one non-file text field alongside avatar_image.
  const fallbackName =
    session.user.displayName && session.user.displayName.trim().length >= 2
      ? session.user.displayName.trim()
      : "Admin";
  const effectiveDisplayName = displayName || fallbackName;

  const outgoing = new FormData();
  outgoing.set("displayName", effectiveDisplayName);
  if (removeAvatar && !avatarFile) {
    outgoing.set("removeAvatar", "true");
  }
  if (avatarFile) {
    outgoing.set("avatar_image", avatarFile, avatarFile.name || "avatar.jpg");
  }

  let upstream: Response;
  try {
    upstream = await fetch(`${API_BASE_URL}/api/v1/users/me`, {
      method: "PATCH",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${session.token}`,
      },
      body: outgoing,
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    return NextResponse.json(
      { error: "Unable to reach the Eventis API right now. Please try again." },
      { status: 503 },
    );
  }

  const payload: unknown = await upstream.json().catch(() => null);
  if (!upstream.ok) {
    const body = (payload ?? {}) as {
      message?: string;
      fields?: Record<string, string[]>;
      error?: {
        message?: string;
        fields?: Record<string, string[]>;
        details?: Record<string, string[]>;
      };
    };
    const fieldBag = body.fields ?? body.error?.fields ?? body.error?.details;
    const firstFieldError = fieldBag
      ? Object.values(fieldBag)
          .flat()
          .find((entry): entry is string => typeof entry === "string" && entry.trim().length > 0)
      : undefined;
    const message =
      firstFieldError ??
      body.error?.message ??
      body.message ??
      `Profile update failed (${upstream.status}).`;
    return NextResponse.json({ error: message }, { status: upstream.status });
  }

  const updated = (payload ?? {}) as {
    displayName?: string | null;
    avatarUrl?: string | null;
  };

  revalidatePath("/", "layout");

  return NextResponse.json({
    displayName: updated.displayName ?? effectiveDisplayName,
    avatarUrl: updated.avatarUrl ?? null,
  });
}
