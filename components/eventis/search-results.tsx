"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Building2, CalendarDays } from "lucide-react";

import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/states";
import { Table, Td, Th } from "@/components/ui/table";
import type { GlobalSearchResults } from "@/lib/eventis/search";
import { fmtDate, fmtNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

type TabId = "all" | "users" | "organisers" | "events";

function statusTone(status: string): "success" | "warning" | "danger" | "neutral" {
  const normalized = status.toUpperCase();
  if (normalized === "ACTIVE" || normalized === "PUBLISHED") return "success";
  if (normalized === "INACTIVE" || normalized === "CANCELLED") return "danger";
  if (normalized === "PENDING_DELETION" || normalized === "PAUSED") return "warning";
  return "neutral";
}

export function SearchResultsView({ results }: { results: GlobalSearchResults }) {
  const [tab, setTab] = useState<TabId>("all");

  if (!results.query) {
    return (
      <Card className="p-10">
        <EmptyState
          title="Search Eventis"
          description="Type a user name, email, phone number, organiser name, or event title in the top search bar and press Enter."
        />
      </Card>
    );
  }

  const tabs: { id: TabId; label: string; count: number }[] = [
    { id: "all", label: "All results", count: results.totals.all },
    { id: "users", label: "Users", count: results.totals.users },
    { id: "organisers", label: "Organisers", count: results.totals.organisers },
    { id: "events", label: "Events", count: results.totals.events },
  ];

  const showUsers = (tab === "all" || tab === "users") && results.users.length > 0;
  const showOrganisers = (tab === "all" || tab === "organisers") && results.organisers.length > 0;
  const showEvents = (tab === "all" || tab === "events") && results.events.length > 0;

  const hasVisibleResults = showUsers || showOrganisers || showEvents;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
            Results for “{results.query}”
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            {results.totals.all === 0
              ? "No matching records across users, organisers, or events."
              : `${fmtNumber(results.totals.all)} match${results.totals.all === 1 ? "" : "es"} found across your console.`}
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Filter search results"
          className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-border bg-surface p-1"
        >
          {tabs.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(item.id)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
                  active
                    ? "bg-card text-foreground shadow-sm ring-1 ring-border/70"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <span>{item.label}</span>
                <span
                  className={cn(
                    "rounded-md px-1.5 py-0.5 text-[10px] font-bold leading-none",
                    active ? "bg-primary-soft text-primary" : "bg-muted text-muted-foreground",
                  )}
                >
                  {item.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {!hasVisibleResults ? (
        <Card className="p-10">
          <EmptyState
            title={`No ${tab === "all" ? "results" : tab} for “${results.query}”`}
            description="Check the spelling or try a shorter keyword such as a first name, phone number, email, or city."
          />
        </Card>
      ) : (
        <div className="space-y-6">
          {showUsers ? (
            <Card className="overflow-hidden">
              <CardHeader
                title={`Users (${results.totals.users})`}
                description="Accounts matching your query by name, email, phone, or organisation."
                action={
                  tab === "all" && results.totals.users > 8 ? (
                    <button
                      type="button"
                      onClick={() => setTab("users")}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                    >
                      View all {results.totals.users}
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                    </button>
                  ) : null
                }
              />
              <Table>
                <thead>
                  <tr>
                    <Th>User</Th>
                    <Th>Contact</Th>
                    <Th>Type</Th>
                    <Th>Status</Th>
                    <Th>Joined</Th>
                    <Th className="text-right">Action</Th>
                  </tr>
                </thead>
                <tbody>
                  {(tab === "all" ? results.users.slice(0, 8) : results.users).map((user) => (
                    <tr key={user.id} className="hover:bg-muted/40">
                      <Td>
                        <div className="flex items-center gap-2.5">
                          <Avatar name={user.name} src={user.avatarUrl} className="h-8 w-8" />
                          <span className="font-medium text-foreground">{user.name}</span>
                        </div>
                      </Td>
                      <Td className="text-muted-foreground">{user.subtitle}</Td>
                      <Td>
                        <Badge tone="neutral">{user.badge}</Badge>
                      </Td>
                      <Td>
                        <Badge tone={statusTone(user.status)} dot>
                          {user.status}
                        </Badge>
                      </Td>
                      <Td className="text-muted-foreground">{fmtDate(user.createdAt)}</Td>
                      <Td className="text-right">
                        <Link
                          href={user.href}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                        >
                          Open
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                        </Link>
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </Card>
          ) : null}

          {showOrganisers ? (
            <Card className="overflow-hidden">
              <CardHeader
                title={`Organisers (${results.totals.organisers})`}
                description="Organiser accounts and organisations matching your query."
                action={
                  tab === "all" && results.totals.organisers > 8 ? (
                    <button
                      type="button"
                      onClick={() => setTab("organisers")}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                    >
                      View all {results.totals.organisers}
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                    </button>
                  ) : null
                }
              />
              <Table>
                <thead>
                  <tr>
                    <Th>Organiser</Th>
                    <Th>Owner</Th>
                    <Th>Contact</Th>
                    <Th>Status</Th>
                    <Th className="text-right">Action</Th>
                  </tr>
                </thead>
                <tbody>
                  {(tab === "all" ? results.organisers.slice(0, 8) : results.organisers).map(
                    (org) => (
                      <tr key={org.id} className="hover:bg-muted/40">
                        <Td>
                          <div className="flex items-center gap-2.5">
                            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface text-primary ring-1 ring-border">
                              <Building2 className="h-4 w-4" aria-hidden />
                            </span>
                            <span className="font-medium text-foreground">{org.name}</span>
                          </div>
                        </Td>
                        <Td className="text-muted-foreground">{org.ownerName}</Td>
                        <Td className="text-muted-foreground">{org.email || org.phone}</Td>
                        <Td>
                          <Badge tone={statusTone(org.status)} dot>
                            {org.status}
                          </Badge>
                        </Td>
                        <Td className="text-right">
                          <Link
                            href={org.href}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                          >
                            Open
                            <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                          </Link>
                        </Td>
                      </tr>
                    ),
                  )}
                </tbody>
              </Table>
            </Card>
          ) : null}

          {showEvents ? (
            <Card className="overflow-hidden">
              <CardHeader
                title={`Events (${results.totals.events})`}
                description="Events matching your query by title, location, category, or organiser."
                action={
                  tab === "all" && results.totals.events > 8 ? (
                    <button
                      type="button"
                      onClick={() => setTab("events")}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                    >
                      View all {results.totals.events}
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                    </button>
                  ) : null
                }
              />
              <Table>
                <thead>
                  <tr>
                    <Th>Event</Th>
                    <Th>Organiser</Th>
                    <Th>Location</Th>
                    <Th>Date</Th>
                    <Th>Status</Th>
                    <Th className="text-right">Action</Th>
                  </tr>
                </thead>
                <tbody>
                  {(tab === "all" ? results.events.slice(0, 8) : results.events).map((event) => (
                    <tr key={event.id} className="hover:bg-muted/40">
                      <Td>
                        <div className="flex items-center gap-2.5">
                          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface text-primary ring-1 ring-border">
                            <CalendarDays className="h-4 w-4" aria-hidden />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate font-medium text-foreground">{event.title}</p>
                            {event.category ? (
                              <p className="text-[11px] text-muted-foreground">{event.category}</p>
                            ) : null}
                          </div>
                        </div>
                      </Td>
                      <Td className="text-muted-foreground">{event.organiserName ?? "—"}</Td>
                      <Td className="text-muted-foreground">{event.location || "—"}</Td>
                      <Td className="text-muted-foreground">
                        {event.startDate ? fmtDate(event.startDate) : "—"}
                      </Td>
                      <Td>
                        <Badge tone={statusTone(event.status)} dot>
                          {event.status}
                        </Badge>
                      </Td>
                      <Td className="text-right">
                        <Link
                          href={event.href}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                        >
                          Inspect
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                        </Link>
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </Card>
          ) : null}

          {!results.permissions.users && !results.permissions.events ? (
            <Card className="p-8">
              <EmptyState
                title="Limited search scope"
                description="Your admin role does not include user or event read permissions."
              />
            </Card>
          ) : null}
        </div>
      )}
    </div>
  );
}
