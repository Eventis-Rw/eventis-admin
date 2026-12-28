"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Bell,
  Building2,
  CalendarDays,
  Camera,
  ChevronDown,
  Loader2,
  LogOut,
  Menu,
  Search,
  Settings,
  ShieldCheck,
  Trash2,
  Upload,
  User as UserIcon,
  X,
} from "lucide-react";

import { logoutAction } from "@/app/login/actions";
import { Avatar } from "@/components/ui/avatar";
import type {
  SearchEventHit,
  SearchOrganiserHit,
  SearchUserHit,
} from "@/lib/eventis/search";
import type { NavItem, Platform, PlatformId } from "@/lib/platforms";
import { cn } from "@/lib/utils";

export interface TopbarUser {
  name: string;
  phone: string;
  email?: string | null;
  avatarUrl?: string | null;
  roles: string[];
}

export interface CommandItem {
  platformId: PlatformId;
  platformName: string;
  item: NavItem;
  count?: number;
}

interface ConsoleTopbarProps {
  platform: Platform;
  current: NavItem;
  pathname: string;
  user: TopbarUser;
  pendingLiveHostRequests?: number;
  commandItems: CommandItem[];
  onOpenMobileNav: () => void;
}

export function ConsoleTopbar({
  platform,
  current,
  user,
  pendingLiveHostRequests = 0,
  commandItems,
  onOpenMobileNav,
}: ConsoleTopbarProps) {
  const [profileOpen, setProfileOpen] = useState(false);
  const [profileOverride, setProfileOverride] = useState<{
    name: string;
    avatarUrl: string | null;
  } | null>(null);

  const effectiveUser = useMemo<TopbarUser>(
    () =>
      profileOverride
        ? {
            ...user,
            name: profileOverride.name,
            avatarUrl: profileOverride.avatarUrl,
          }
        : user,
    [user, profileOverride],
  );

  const accessibleHrefs = useMemo(
    () => new Set(commandItems.map((entry) => entry.item.href)),
    [commandItems],
  );

  const alertsHref =
    platform.id === "find-love"
      ? accessibleHrefs.has("/find-love/notifications")
        ? "/find-love/notifications"
        : null
      : accessibleHrefs.has("/eventis/moderation")
        ? "/eventis/moderation"
        : accessibleHrefs.has("/eventis/activity")
          ? "/eventis/activity"
          : null;

  const showAlertDot =
    platform.id === "eventis" && pendingLiveHostRequests > 0 && Boolean(alertsHref);

  return (
    <>
      <header className="sticky top-0 z-20 flex h-[68px] shrink-0 items-center justify-between gap-3 border-b border-border/80 bg-surface/75 px-4 backdrop-blur-2xl sm:px-6 lg:px-8">
        <span className="sr-only">{current.label}</span>

        <div className="flex min-w-0 flex-1 items-center gap-3">
          <button
            type="button"
            onClick={onOpenMobileNav}
            aria-label="Open navigation"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-border/70 bg-card text-foreground transition-colors hover:bg-muted lg:hidden"
          >
            <Menu className="h-[18px] w-[18px]" aria-hidden />
          </button>

          <GlobalSearch />
        </div>

        <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
          {alertsHref ? (
            <Link
              href={alertsHref}
              aria-label={
                showAlertDot
                  ? `${pendingLiveHostRequests} pending go-live requests`
                  : "Notifications & alerts"
              }
              title={
                platform.id === "find-love"
                  ? "Notifications"
                  : "Complaints & safety alerts"
              }
              className="relative inline-flex h-10 w-10 items-center justify-center rounded-full border border-border/70 bg-card text-foreground/80 transition-colors hover:bg-muted hover:text-foreground"
            >
              <Bell className="h-[18px] w-[18px]" aria-hidden />
              {showAlertDot ? (
                <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-primary ring-2 ring-card" />
              ) : null}
            </Link>
          ) : null}

          <AccountMenu
            user={effectiveUser}
            platformId={platform.id}
            onOpenProfile={() => setProfileOpen(true)}
          />
        </div>
      </header>

      {profileOpen ? (
        <AdminProfileModal
          user={effectiveUser}
          onClose={() => setProfileOpen(false)}
          onSaved={(updated) => setProfileOverride(updated)}
        />
      ) : null}
    </>
  );
}

type SuggestionOption =
  | { kind: "user"; key: string; href: string; user: SearchUserHit }
  | { kind: "organiser"; key: string; href: string; organiser: SearchOrganiserHit }
  | { kind: "event"; key: string; href: string; event: SearchEventHit }
  | { kind: "all"; key: string; href: string };

function HighlightText({ text, query }: { text: string; query: string }) {
  const trimmed = query.trim();
  if (!trimmed) return <>{text}</>;
  const escaped = trimmed
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (escaped.length === 0) return <>{text}</>;
  const regex = new RegExp(`(${escaped.join("|")})`, "ig");
  const parts = text.split(regex);
  return (
    <>
      {parts.map((part, index) =>
        index % 2 === 1 ? (
          <mark
            key={index}
            className="rounded-sm bg-primary-soft px-0.5 font-semibold text-primary"
          >
            {part}
          </mark>
        ) : (
          <span key={index}>{part}</span>
        ),
      )}
    </>
  );
}

function GlobalSearch() {
  const router = useRouter();
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [remoteState, setRemoteState] = useState<{
    query: string;
    users: SearchUserHit[];
    organisers: SearchOrganiserHit[];
    events: SearchEventHit[];
    total: number;
    loading: boolean;
  }>({ query: "", users: [], organisers: [], events: [], total: 0, loading: false });

  useEffect(() => {
    if (!focused) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setFocused(false);
        setActiveIndex(-1);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [focused]);

  const trimmed = query.trim();
  const showDropdown = focused && trimmed.length >= 2;

  useEffect(() => {
    if (!showDropdown) return;

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setRemoteState((prev) => ({ ...prev, query: trimmed, loading: true }));
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(trimmed)}`, {
          signal: controller.signal,
          cache: "no-store",
        });
        if (!res.ok) {
          setRemoteState({
            query: trimmed,
            users: [],
            organisers: [],
            events: [],
            total: 0,
            loading: false,
          });
          return;
        }
        const data = (await res.json()) as {
          users?: SearchUserHit[];
          organisers?: SearchOrganiserHit[];
          events?: SearchEventHit[];
          totals?: { all?: number };
        };
        setRemoteState({
          query: trimmed,
          users: data.users ?? [],
          organisers: data.organisers ?? [],
          events: data.events ?? [],
          total: data.totals?.all ?? 0,
          loading: false,
        });
      } catch (error) {
        if ((error as { name?: string })?.name === "AbortError") return;
        setRemoteState({
          query: trimmed,
          users: [],
          organisers: [],
          events: [],
          total: 0,
          loading: false,
        });
      }
    }, 180);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [showDropdown, trimmed]);

  const isFresh = remoteState.query === trimmed;
  const users = useMemo(() => (isFresh ? remoteState.users : []), [isFresh, remoteState.users]);
  const organisers = useMemo(
    () => (isFresh ? remoteState.organisers : []),
    [isFresh, remoteState.organisers],
  );
  const events = useMemo(() => (isFresh ? remoteState.events : []), [isFresh, remoteState.events]);
  const totalCount = isFresh ? remoteState.total : 0;
  const isFetching = showDropdown && (remoteState.loading || !isFresh);

  const searchPageHref = `/eventis/search?q=${encodeURIComponent(trimmed)}`;

  const flatOptions = useMemo<SuggestionOption[]>(() => {
    if (!showDropdown) return [];
    const list: SuggestionOption[] = [];
    for (const user of users) {
      list.push({ kind: "user", key: `user:${user.id}`, href: user.href, user });
    }
    for (const organiser of organisers) {
      list.push({
        kind: "organiser",
        key: `org:${organiser.id}`,
        href: organiser.href,
        organiser,
      });
    }
    for (const event of events) {
      list.push({ kind: "event", key: `event:${event.id}`, href: event.href, event });
    }
    list.push({ kind: "all", key: "all", href: searchPageHref });
    return list;
  }, [showDropdown, users, organisers, events, searchPageHref]);

  const safeIndex =
    activeIndex >= 0 && activeIndex < flatOptions.length ? activeIndex : -1;

  function navigateTo(href: string, keepQuery = false) {
    setFocused(false);
    setActiveIndex(-1);
    if (!keepQuery) setQuery("");
    inputRef.current?.blur();
    router.push(href);
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!trimmed) return;
    if (safeIndex >= 0 && flatOptions[safeIndex]) {
      const option = flatOptions[safeIndex];
      navigateTo(option.href, option.kind === "all");
      return;
    }
    navigateTo(searchPageHref, true);
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      if (query) {
        setQuery("");
        setActiveIndex(-1);
      } else {
        setFocused(false);
        setActiveIndex(-1);
        inputRef.current?.blur();
      }
      return;
    }

    if (!showDropdown || flatOptions.length === 0) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((prev) => (prev + 1 >= flatOptions.length ? 0 : prev + 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? flatOptions.length - 1 : prev - 1));
    }
  }

  const userOffset = 0;
  const organiserOffset = users.length;
  const eventOffset = users.length + organisers.length;
  const allOptionIndex = users.length + organisers.length + events.length;
  const hasAnyHit = users.length > 0 || organisers.length > 0 || events.length > 0;

  return (
    <div ref={containerRef} className="relative w-full max-w-[540px]">
      <form onSubmit={handleSubmit} role="search">
        <div
          className={cn(
            "flex h-11 w-full items-center gap-3 rounded-full border border-border bg-card px-4 shadow-sm transition-all hover:border-foreground/25",
            focused && "border-primary/70 ring-2 ring-primary/20",
          )}
        >
          <Search className="h-[18px] w-[18px] shrink-0 text-foreground/75" aria-hidden />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded={showDropdown}
            aria-controls={listboxId}
            aria-autocomplete="list"
            aria-activedescendant={
              showDropdown && safeIndex >= 0 ? `${listboxId}-opt-${safeIndex}` : undefined
            }
            value={query}
            onFocus={() => setFocused(true)}
            onChange={(event) => {
              setQuery(event.target.value);
              setActiveIndex(-1);
              if (!focused) setFocused(true);
            }}
            onKeyDown={handleKeyDown}
            placeholder="Search users, organisers, events…"
            className="min-w-0 flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground/90 outline-none focus:outline-none focus-visible:outline-none"
          />
          {isFetching ? (
            <Loader2
              className="h-3.5 w-3.5 shrink-0 animate-spin text-muted-foreground"
              aria-hidden
            />
          ) : query ? (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setActiveIndex(-1);
                inputRef.current?.focus();
              }}
              aria-label="Clear search"
              className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" aria-hidden />
            </button>
          ) : null}
        </div>
      </form>

      {showDropdown ? (
        <div
          id={listboxId}
          role="listbox"
          aria-label="Search suggestions"
          className="absolute left-0 top-full z-40 mt-2 w-full min-w-[290px] overflow-hidden rounded-2xl border border-border bg-card shadow-2xl"
        >
          <div className="max-h-[380px] overflow-y-auto p-2">
            {isFetching && !hasAnyHit ? (
              <div className="flex items-center gap-2 px-3 py-5 text-xs text-muted-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                <span>Searching for “{trimmed}”…</span>
              </div>
            ) : !hasAnyHit ? (
              <div className="px-3 py-5 text-center">
                <p className="text-xs font-medium text-foreground">
                  No direct matches for “{trimmed}”
                </p>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  Press Enter to view the full search page.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {users.length > 0 ? (
                  <div>
                    <p className="px-2.5 pb-1 pt-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground/75">
                      Users
                    </p>
                    <div className="space-y-0.5">
                      {users.map((user, idx) => {
                        const optionIndex = userOffset + idx;
                        const selected = optionIndex === safeIndex;
                        return (
                          <button
                            key={user.id}
                            id={`${listboxId}-opt-${optionIndex}`}
                            type="button"
                            role="option"
                            aria-selected={selected}
                            onMouseEnter={() => setActiveIndex(optionIndex)}
                            onMouseDown={(event) => event.preventDefault()}
                            onClick={() => navigateTo(user.href)}
                            className={cn(
                              "flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors",
                              selected ? "bg-muted" : "hover:bg-muted/60",
                            )}
                          >
                            <Avatar
                              name={user.name}
                              src={user.avatarUrl}
                              className="h-7 w-7 rounded-full text-[10px]"
                            />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-[13px] font-medium text-foreground">
                                <HighlightText text={user.name} query={trimmed} />
                              </span>
                              <span className="block truncate text-[11px] text-muted-foreground">
                                <HighlightText text={user.subtitle} query={trimmed} />
                              </span>
                            </span>
                            <span className="shrink-0 rounded-md border border-border bg-surface px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                              {user.badge}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : null}

                {organisers.length > 0 ? (
                  <div>
                    <p className="px-2.5 pb-1 pt-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground/75">
                      Organisers
                    </p>
                    <div className="space-y-0.5">
                      {organisers.map((org, idx) => {
                        const optionIndex = organiserOffset + idx;
                        const selected = optionIndex === safeIndex;
                        return (
                          <button
                            key={org.id}
                            id={`${listboxId}-opt-${optionIndex}`}
                            type="button"
                            role="option"
                            aria-selected={selected}
                            onMouseEnter={() => setActiveIndex(optionIndex)}
                            onMouseDown={(event) => event.preventDefault()}
                            onClick={() => navigateTo(org.href)}
                            className={cn(
                              "flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors",
                              selected ? "bg-muted" : "hover:bg-muted/60",
                            )}
                          >
                            <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-surface text-primary ring-1 ring-border">
                              <Building2 className="h-3.5 w-3.5" aria-hidden />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-[13px] font-medium text-foreground">
                                <HighlightText text={org.name} query={trimmed} />
                              </span>
                              <span className="block truncate text-[11px] text-muted-foreground">
                                <HighlightText text={org.subtitle} query={trimmed} />
                              </span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : null}

                {events.length > 0 ? (
                  <div>
                    <p className="px-2.5 pb-1 pt-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground/75">
                      Events
                    </p>
                    <div className="space-y-0.5">
                      {events.map((event, idx) => {
                        const optionIndex = eventOffset + idx;
                        const selected = optionIndex === safeIndex;
                        return (
                          <button
                            key={event.id}
                            id={`${listboxId}-opt-${optionIndex}`}
                            type="button"
                            role="option"
                            aria-selected={selected}
                            onMouseEnter={() => setActiveIndex(optionIndex)}
                            onMouseDown={(ev) => ev.preventDefault()}
                            onClick={() => navigateTo(event.href)}
                            className={cn(
                              "flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors",
                              selected ? "bg-muted" : "hover:bg-muted/60",
                            )}
                          >
                            <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-surface text-primary">
                              <CalendarDays className="h-3.5 w-3.5" aria-hidden />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-[13px] font-medium text-foreground">
                                <HighlightText text={event.title} query={trimmed} />
                              </span>
                              <span className="block truncate text-[11px] text-muted-foreground">
                                <HighlightText text={event.subtitle} query={trimmed} />
                              </span>
                            </span>
                            <span className="shrink-0 rounded-md border border-border bg-surface px-1.5 py-0.5 text-[10px] font-medium capitalize text-muted-foreground">
                              {event.status}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : null}
              </div>
            )}
          </div>

          <div className="border-t border-border bg-surface/70 p-1.5">
            <button
              id={`${listboxId}-opt-${allOptionIndex}`}
              type="button"
              role="option"
              aria-selected={safeIndex === allOptionIndex}
              onMouseEnter={() => setActiveIndex(allOptionIndex)}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => navigateTo(searchPageHref, true)}
              className={cn(
                "flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-primary transition-colors",
                safeIndex === allOptionIndex ? "bg-muted" : "hover:bg-muted/70",
              )}
            >
              <span className="truncate">
                View all results for “{trimmed}”
                {totalCount > 0 ? ` (${totalCount})` : ""}
              </span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden />
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function AccountMenu({
  user,
  platformId,
  onOpenProfile,
}: {
  user: TopbarUser;
  platformId: PlatformId;
  onOpenProfile: () => void;
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const subtitle = user.email || (user.phone && user.phone !== user.name ? user.phone : null);
  const settingsBase = platformId === "find-love" ? "/find-love/settings" : "/eventis/settings";

  return (
    <div ref={containerRef} className="relative pl-0.5 sm:pl-1">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Account menu"
        className={cn(
          "inline-flex items-center gap-2.5 rounded-full py-1 pl-1 pr-2 text-left transition-colors hover:bg-muted/80",
          open && "bg-muted/80",
        )}
      >
        <Avatar name={user.name} src={user.avatarUrl} className="h-10 w-10 rounded-full text-xs" />
        <span className="hidden min-w-0 leading-tight sm:block">
          <span className="block max-w-[148px] truncate text-[13.5px] font-semibold text-foreground">
            {user.name}
          </span>
          {subtitle ? (
            <span className="mt-0.5 block max-w-[168px] truncate text-[11.5px] text-muted-foreground">
              {subtitle}
            </span>
          ) : null}
        </span>
        <ChevronDown
          className={cn(
            "h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform",
            open && "rotate-180",
          )}
          aria-hidden
        />
      </button>

      {open ? (
        <div
          role="menu"
          aria-label="Account actions"
          className="absolute right-0 top-full z-30 mt-2 w-56 origin-top-right rounded-xl border border-border/90 bg-card p-1.5 ring-1 ring-inset ring-white/[0.05] shadow-[0_20px_48px_-12px_rgba(0,0,0,0.72)]"
        >
          <div className="border-b border-border/70 px-3 py-2">
            <p className="truncate text-xs font-semibold text-foreground">{user.name}</p>
            {subtitle ? (
              <p className="truncate text-[11px] text-muted-foreground">{subtitle}</p>
            ) : null}
          </div>

          <div className="py-1">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onOpenProfile();
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-muted"
            >
              <UserIcon className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
              <span>Edit profile</span>
            </button>

            <Link
              href="/eventis/settings?tab=account"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-muted"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
              <span>Account &amp; security</span>
            </Link>

            <Link
              href={settingsBase}
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-muted"
            >
              <Settings className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
              <span>Console settings</span>
            </Link>
          </div>

          <div className="my-1 border-t border-border/70" />

          <form action={logoutAction}>
            <button
              type="submit"
              role="menuitem"
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-destructive transition-colors hover:bg-destructive-soft"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden />
              <span>Log out</span>
            </button>
          </form>
        </div>
      ) : null}
    </div>
  );
}

const MAX_AVATAR_BYTES = 5 * 1024 * 1024;
const ALLOWED_AVATAR_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
]);

function AdminProfileModal({
  user,
  onClose,
  onSaved,
}: {
  user: TopbarUser;
  onClose: () => void;
  onSaved: (updated: { name: string; avatarUrl: string | null }) => void;
}) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [displayName, setDisplayName] = useState(user.name);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [removeAvatar, setRemoveAvatar] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !saving) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose, saving]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const roleLabel = user.roles.includes("admin")
    ? "Administrator"
    : user.roles.join(", ") || "Admin";
  const currentPhotoSrc = removeAvatar ? null : (previewUrl ?? user.avatarUrl ?? null);
  const trimmedName = displayName.trim();
  const hasChanges =
    Boolean(selectedFile) ||
    (removeAvatar && Boolean(user.avatarUrl)) ||
    (trimmedName.length > 0 && trimmedName !== user.name.trim());

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    if (!ALLOWED_AVATAR_MIMES.has(file.type)) {
      setError("Please select a JPG, PNG, WebP, GIF, or AVIF image.");
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      setError("Image must be 5 MB or smaller.");
      return;
    }

    setError(null);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    setRemoveAvatar(false);
  }

  function handleRemovePhoto() {
    setError(null);
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }
    setSelectedFile(null);
    if (user.avatarUrl) {
      setRemoveAvatar(true);
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (trimmedName.length < 2 || trimmedName.length > 60) {
      setError("Display name must be between 2 and 60 characters.");
      return;
    }

    setSaving(true);
    try {
      const formData = new FormData();
      formData.set("displayName", trimmedName);
      if (selectedFile) {
        formData.set("avatar_image", selectedFile);
      } else if (removeAvatar) {
        formData.set("removeAvatar", "true");
      }

      const response = await fetch("/api/profile", {
        method: "PATCH",
        body: formData,
      });
      const payload = (await response.json().catch(() => ({}))) as {
        displayName?: string;
        avatarUrl?: string | null;
        error?: string;
      };

      if (!response.ok) {
        setError(payload.error ?? "Unable to update your profile right now.");
        return;
      }

      onSaved({
        name: payload.displayName ?? trimmedName,
        avatarUrl: payload.avatarUrl ?? null,
      });
      router.refresh();
      onClose();
    } catch {
      setError("Network error while saving your profile. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-profile-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-overlay px-4 backdrop-blur-[2px]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onClose();
      }}
    >
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-border bg-card shadow-2xl">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div>
            <h2 id="admin-profile-title" className="text-base font-semibold text-foreground">
              Profile
            </h2>
            <p className="text-xs text-muted-foreground">
              Update your profile picture and display name.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Close profile dialog"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 p-5">
          <div className="flex items-center gap-4">
            <div className="relative shrink-0">
              <Avatar
                name={trimmedName || user.name}
                src={currentPhotoSrc}
                className="h-20 w-20 rounded-full text-xl ring-2 ring-border"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={saving}
                aria-label="Upload profile picture"
                title="Change photo"
                className="absolute -bottom-0.5 -right-0.5 inline-flex h-7 w-7 items-center justify-center rounded-full border border-border bg-card text-foreground shadow-md transition-colors hover:bg-muted disabled:opacity-50"
              >
                <Camera className="h-3.5 w-3.5" aria-hidden />
              </button>
            </div>

            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={saving}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-surface px-3 text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50"
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden />
                  <span>{currentPhotoSrc ? "Change photo" : "Add photo"}</span>
                </button>
                {currentPhotoSrc ? (
                  <button
                    type="button"
                    onClick={handleRemovePhoto}
                    disabled={saving}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-destructive-soft hover:text-destructive disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden />
                    <span>Remove</span>
                  </button>
                ) : null}
              </div>
              <p className="text-[11px] text-muted-foreground">
                JPG, PNG, WebP, or GIF. Max 5 MB.
              </p>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>

          <div className="space-y-3">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-muted-foreground">Display name</span>
              <input
                type="text"
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                minLength={2}
                maxLength={60}
                required
                disabled={saving}
                className="h-10 w-full rounded-xl border border-border bg-input px-3 text-sm text-foreground transition-colors placeholder:text-muted-foreground focus:border-primary focus:outline-none disabled:opacity-60"
              />
            </label>

            <div className="grid grid-cols-1 gap-2.5 rounded-xl border border-border bg-surface/60 px-3.5 py-3 text-xs sm:grid-cols-2">
              {user.email ? (
                <div className="min-w-0">
                  <p className="text-[11px] text-muted-foreground">Email</p>
                  <p className="truncate font-medium text-foreground">{user.email}</p>
                </div>
              ) : null}
              {user.phone ? (
                <div className="min-w-0">
                  <p className="text-[11px] text-muted-foreground">Phone</p>
                  <p className="truncate font-medium text-foreground">{user.phone}</p>
                </div>
              ) : null}
              <div className="min-w-0">
                <p className="text-[11px] text-muted-foreground">Role</p>
                <p className="truncate font-medium capitalize text-primary">{roleLabel}</p>
              </div>
            </div>
          </div>

          {error ? (
            <p
              role="alert"
              className="rounded-xl border border-destructive/30 bg-destructive-soft px-3 py-2 text-xs font-medium text-destructive"
            >
              {error}
            </p>
          ) : null}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="inline-flex h-9 items-center justify-center rounded-xl border border-border bg-surface px-4 text-xs font-semibold text-foreground transition-colors hover:bg-muted disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || !hasChanges}
              className="inline-flex h-9 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:pointer-events-none disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : null}
              <span>{saving ? "Saving…" : "Save changes"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
