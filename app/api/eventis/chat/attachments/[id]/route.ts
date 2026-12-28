import { NextResponse, type NextRequest } from "next/server";

import { API_BASE_URL, USE_MOCK_DATA } from "@/lib/config";
import { isAdmin } from "@/lib/permissions";
import { getSession } from "@/lib/session";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Same-origin authenticated proxy for audited chat evidence attachments
 * (voice notes, images, videos, documents). Forwards HTTP Range headers so
 * HTML5 audio/video playback and seeking work seamlessly while keeping the
 * admin bearer token server-side and recording every access in the API audit log.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getSession();
  if (!session || !isAdmin(session.user)) {
    return new NextResponse(null, { status: 401 });
  }

  const { id } = await params;
  if (!UUID.test(id)) return new NextResponse(null, { status: 400 });
  if (USE_MOCK_DATA) return new NextResponse(null, { status: 404 });

  const caseReference = (request.nextUrl.searchParams.get("caseReference") ?? "").trim();
  const reason = (request.nextUrl.searchParams.get("reason") ?? "").trim();
  const disposition =
    request.nextUrl.searchParams.get("disposition") === "attachment"
      ? "attachment"
      : "inline";

  if (caseReference.length < 2 || reason.length < 3) {
    return NextResponse.json(
      { message: "Case reference and reason are required to access evidence media." },
      { status: 400 },
    );
  }

  const upstreamUrl = new URL(
    `${API_BASE_URL}/api/v1/admin/chat/attachments/${encodeURIComponent(id)}/content`,
  );
  upstreamUrl.searchParams.set("caseReference", caseReference);
  upstreamUrl.searchParams.set("reason", reason);
  upstreamUrl.searchParams.set("disposition", disposition);

  const forwardHeaders: Record<string, string> = {
    Authorization: `Bearer ${session.token}`,
  };
  const range = request.headers.get("range");
  if (range) forwardHeaders.Range = range;

  let upstream: Response;
  try {
    upstream = await fetch(upstreamUrl, {
      headers: forwardHeaders,
      cache: "no-store",
    });
  } catch {
    return new NextResponse(null, { status: 502 });
  }

  if (!upstream.ok || !upstream.body) {
    return new NextResponse(null, { status: upstream.status || 502 });
  }

  const responseHeaders = new Headers({
    "Content-Type":
      upstream.headers.get("content-type") ?? "application/octet-stream",
    "Cache-Control": "private, no-store",
  });

  for (const headerName of [
    "content-disposition",
    "content-length",
    "content-range",
    "accept-ranges",
    "x-evidence-sha256",
  ]) {
    const value = upstream.headers.get(headerName);
    if (value) responseHeaders.set(headerName, value);
  }

  return new NextResponse(upstream.body, {
    status: upstream.status,
    headers: responseHeaders,
  });
}
