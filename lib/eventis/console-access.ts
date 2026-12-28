import "server-only";

import { cache } from "react";
import { apiFetch, toResult } from "@/lib/api";
import { USE_MOCK_DATA } from "@/lib/config";
import {
  cachedFetch,
  invalidateCacheKey,
  invalidateCachePrefix,
  tokenCacheId,
} from "@/lib/server-cache";
import type { ConsoleAccess, PublicEventisSettings } from "./console-settings";

const ACCESS_TTL_MS = 30_000;
const PUBLIC_SETTINGS_TTL_MS = 30_000;
const PUBLIC_SETTINGS_KEY = "public:eventis-settings";

export function invalidateConsoleAccessCache() {
  invalidateCachePrefix("access:");
}

export function invalidatePublicEventisSettingsCache() {
  invalidateCacheKey(PUBLIC_SETTINGS_KEY);
}

export const loadConsoleAccess = cache(async (token: string) =>
  USE_MOCK_DATA
    ? ({ unrestricted: true, permissions: [] } satisfies ConsoleAccess)
    : cachedFetch(
        `access:${tokenCacheId(token)}`,
        ACCESS_TTL_MS,
        () => apiFetch<ConsoleAccess>("/me/console-access", { token }).catch(() => null),
        (val) => val !== null,
      ),
);

export const loadPublicEventisSettings = cache(async () =>
  USE_MOCK_DATA
    ? null
    : cachedFetch(
        PUBLIC_SETTINGS_KEY,
        PUBLIC_SETTINGS_TTL_MS,
        () => toResult(() => apiFetch<PublicEventisSettings>("/eventis/settings")),
        (res) => res.ok,
      ),
);
