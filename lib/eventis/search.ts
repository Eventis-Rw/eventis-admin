import "server-only";

import { createHash } from "node:crypto";

import { loadConsoleAccess } from "@/lib/eventis/console-access";
import { loadEvents, loadUsers } from "@/lib/eventis/data";
import { fmtDate, fullName } from "@/lib/format";
import type { AdminEvent, AdminUser } from "@/types";

export interface SearchUserHit {
  id: string;
  name: string;
  email: string | null;
  phone: string;
  subtitle: string;
  avatarUrl: string | null;
  accountType: string;
  status: string;
  badge: string;
  createdAt: string;
  href: string;
}

export interface SearchOrganiserHit {
  id: string;
  name: string;
  ownerName: string;
  email: string | null;
  phone: string;
  subtitle: string;
  avatarUrl: string | null;
  status: string;
  href: string;
}

export interface SearchEventHit {
  id: string;
  title: string;
  location: string;
  category: string | null;
  startDate: string;
  subtitle: string;
  status: string;
  viewsCount: number;
  organiserName: string | null;
  href: string;
}

export interface GlobalSearchResults {
  query: string;
  users: SearchUserHit[];
  organisers: SearchOrganiserHit[];
  events: SearchEventHit[];
  totals: {
    users: number;
    organisers: number;
    events: number;
    all: number;
  };
  permissions: {
    users: boolean;
    events: boolean;
  };
}

interface CacheEntry {
  expiresAt: number;
  users: AdminUser[] | null;
  events: AdminEvent[] | null;
}

const CACHE_TTL_MS = 30_000;
const MAX_CACHE_ENTRIES = 20;
const searchCache = new Map<string, CacheEntry>();

function cacheKey(userId: string, token: string): string {
  return createHash("sha256").update(`${userId}:${token}`).digest("hex").slice(0, 24);
}

function getCached(key: string): CacheEntry | null {
  const entry = searchCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    searchCache.delete(key);
    return null;
  }
  return entry;
}

function setCached(key: string, entry: CacheEntry) {
  if (searchCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = searchCache.keys().next().value;
    if (oldestKey) searchCache.delete(oldestKey);
  }
  searchCache.set(key, entry);
}

function matchesAllTokens(haystack: string, tokens: string[]): boolean {
  const normalized = haystack.toLowerCase();
  return tokens.every((token) => normalized.includes(token));
}

function scoreMatch(primary: string, tokens: string[]): number {
  const lower = primary.toLowerCase();
  if (tokens.length === 1 && lower.startsWith(tokens[0]!)) return 0;
  if (tokens.every((token) => lower.includes(token))) return 1;
  return 2;
}

export async function runGlobalSearch(options: {
  userId: string;
  token: string;
  query: string;
  limits?: { users?: number; organisers?: number; events?: number };
}): Promise<GlobalSearchResults> {
  const trimmed = options.query.trim();
  const access = await loadConsoleAccess(options.token);
  const unrestricted = !access || access.unrestricted;
  const canReadUsers = unrestricted || Boolean(access?.permissions.includes("users:read"));
  const canReadEvents =
    unrestricted ||
    Boolean(
      access?.permissions.includes("events:read") || access?.permissions.includes("events:manage"),
    );

  if (trimmed.length < 1) {
    return {
      query: "",
      users: [],
      organisers: [],
      events: [],
      totals: { users: 0, organisers: 0, events: 0, all: 0 },
      permissions: { users: canReadUsers, events: canReadEvents },
    };
  }

  const tokens = trimmed.toLowerCase().split(/\s+/).filter(Boolean).slice(0, 6);
  const key = cacheKey(options.userId, options.token);
  let cached = getCached(key);
  if (!cached) {
    const [usersResult, eventsResult] = await Promise.all([
      canReadUsers ? loadUsers(options.token) : Promise.resolve(null),
      canReadEvents ? loadEvents(options.token) : Promise.resolve(null),
    ]);
    cached = {
      expiresAt: Date.now() + CACHE_TTL_MS,
      users: usersResult && usersResult.ok ? usersResult.data : null,
      events: eventsResult && eventsResult.ok ? eventsResult.data.items : null,
    };
    setCached(key, cached);
  }

  const userIndex = new Map<string, AdminUser>();
  for (const user of cached.users ?? []) {
    userIndex.set(user.id, user);
  }

  const allUsers: SearchUserHit[] = [];
  const allOrganisers: SearchOrganiserHit[] = [];

  if (canReadUsers && cached.users) {
    const matchedUsers = cached.users
      .filter((user) => {
        if (user.accountType === "LOVE") return false;
        const haystack = [
          user.id,
          user.displayName,
          user.firstName,
          user.lastName,
          user.email,
          user.phone,
          user.organizationName,
        ]
          .filter(Boolean)
          .join(" ");
        return matchesAllTokens(haystack, tokens);
      })
      .sort((a, b) => scoreMatch(fullName(a), tokens) - scoreMatch(fullName(b), tokens));

    for (const user of matchedUsers) {
      const name = fullName(user);
      const isOrganiser = user.accountType === "POSTER" || Boolean(user.organizationName);
      const subtitle =
        user.email && user.phone
          ? `${user.email} · ${user.phone}`
          : user.email || user.phone || "No contact info";
      const badge =
        user.role === "ADMIN"
          ? "Admin"
          : user.accountType === "POSTER"
            ? "Organiser"
            : "Attendee";

      allUsers.push({
        id: user.id,
        name,
        email: user.email,
        phone: user.phone,
        subtitle,
        avatarUrl: user.avatarUrl,
        accountType: user.accountType ?? "CUSTOMER",
        status: user.status,
        badge,
        createdAt: user.createdAt,
        href: `/eventis/users/${user.id}`,
      });

      if (isOrganiser) {
        const orgName = user.organizationName?.trim() || name;
        allOrganisers.push({
          id: user.id,
          name: orgName,
          ownerName: name,
          email: user.email,
          phone: user.phone,
          subtitle:
            orgName !== name
              ? `${name} · ${user.email || user.phone}`
              : user.email || user.phone || "Organiser",
          avatarUrl: user.avatarUrl,
          status: user.status,
          href: `/eventis/users/${user.id}`,
        });
      }
    }
  }

  const allEvents: SearchEventHit[] = [];
  if (canReadEvents && cached.events) {
    const matchedEvents = cached.events
      .filter((event) => {
        const host = userIndex.get(event.poster_id);
        const hostLabel = host ? (host.organizationName ?? fullName(host)) : "";
        const haystack = [
          event.id,
          event.title,
          event.description,
          event.location,
          event.category,
          event.status,
          hostLabel,
        ]
          .filter(Boolean)
          .join(" ");
        return matchesAllTokens(haystack, tokens);
      })
      .sort((a, b) => scoreMatch(a.title, tokens) - scoreMatch(b.title, tokens));

    for (const event of matchedEvents) {
      const host = userIndex.get(event.poster_id);
      const organiserName = host ? (host.organizationName ?? fullName(host)) : null;
      const dateLabel = event.start_date ? fmtDate(event.start_date) : "";
      const subtitle = [event.location, dateLabel].filter(Boolean).join(" · ");
      allEvents.push({
        id: event.id,
        title: event.title,
        location: event.location,
        category: event.category,
        startDate: event.start_date,
        subtitle: subtitle || event.category || "Event",
        status: event.status,
        viewsCount: event.views_count,
        organiserName,
        href: `/eventis/events/${encodeURIComponent(event.id)}`,
      });
    }
  }

  const users = options.limits?.users ? allUsers.slice(0, options.limits.users) : allUsers;
  const organisers = options.limits?.organisers
    ? allOrganisers.slice(0, options.limits.organisers)
    : allOrganisers;
  const events = options.limits?.events ? allEvents.slice(0, options.limits.events) : allEvents;

  return {
    query: trimmed,
    users,
    organisers,
    events,
    totals: {
      users: allUsers.length,
      organisers: allOrganisers.length,
      events: allEvents.length,
      all: allUsers.length + allOrganisers.length + allEvents.length,
    },
    permissions: {
      users: canReadUsers,
      events: canReadEvents,
    },
  };
}
