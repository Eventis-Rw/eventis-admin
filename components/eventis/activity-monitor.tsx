"use client";

import { useState } from "react";
import Link from "next/link";
import { Activity, ExternalLink } from "lucide-react";

import { PAGE_SIZE, Pagination } from "@/components/shared/pagination";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader } from "@/components/ui/card";
import { SearchInput, Select } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/states";
import { Table, Td, Th } from "@/components/ui/table";
import type { PlatformActivityItem } from "@/lib/eventis/platform-data";
import { fmtDateTime } from "@/lib/format";

const CATEGORY_LABELS: Record<string, string> = {
  auth: "Registration / Auth",
  organisers: "Organisers",
  events: "Events",
  bookings: "Bookings",
  checkins: "Gate Check-Ins",
  stories: "Stories",
  live: "Live",
  chat: "Chat & Calls",
  payments: "Payments",
  reports: "Reports",
  admin: "Admin Audit",
};

function categoryTone(category: string): "info" | "success" | "warning" | "danger" | "neutral" {
  if (category === "auth" || category === "organisers") return "info";
  if (category === "bookings" || category === "payments" || category === "checkins") return "success";
  if (category === "reports") return "danger";
  if (category === "live" || category === "stories") return "warning";
  return "neutral";
}

export function ActivityMonitor({
  items,
  filteredUserId,
}: {
  items: PlatformActivityItem[];
  filteredUserId?: string;
}) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [page, setPage] = useState(1);

  const needle = query.trim().toLowerCase();
  const filtered = items.filter((item) => {
    if (category !== "all" && item.category !== category) return false;
    if (!needle) return true;
    return [item.action, item.actorName, item.target, item.detail, item.status].some((v) =>
      v?.toLowerCase().includes(needle),
    );
  });

  const current = Math.min(page, Math.max(1, Math.ceil(filtered.length / PAGE_SIZE)));
  const rows = filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);

  return (
    <div className="space-y-4">
      {filteredUserId ? (
        <div className="flex items-center justify-between rounded-xl bg-info-soft px-4 py-2.5 text-sm text-primary">
          <span>Showing actions for user {filteredUserId}</span>
          <Link href="/eventis/activity" className="font-semibold underline">
            Show all users
          </Link>
        </div>
      ) : null}

      <Card>
        <CardHeader
          title="Live Platform Activity Monitor"
          description="Unified timeline of mobile registrations, organiser applications, events, ticket orders, gate scans, stories, live streams, chat groups/calls, payments, reports, and admin actions."
          action={
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
              <Activity className="h-3.5 w-3.5 text-primary" /> {filtered.length} events
            </span>
          }
        />

        <div className="grid gap-3 border-b border-border p-4 sm:grid-cols-[1fr_220px]">
          <SearchInput
            aria-label="Search platform activity"
            placeholder="Search user, action, event, ticket code, payment…"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
          />
          <Select
            aria-label="Filter by category"
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">All categories ({items.length})</option>
            {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </Select>
        </div>

        {rows.length === 0 ? (
          <EmptyState
            title="No matching activity"
            description="Try selecting a different category or clearing your search."
          />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>When</Th>
                <Th>Category</Th>
                <Th>Action</Th>
                <Th>Actor</Th>
                <Th>Target &amp; Details</Th>
                <Th>Status</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((item) => (
                <tr key={item.id}>
                  <Td className="whitespace-nowrap text-xs text-muted-foreground">
                    {fmtDateTime(item.at)}
                  </Td>
                  <Td>
                    <Badge tone={categoryTone(item.category)}>
                      {CATEGORY_LABELS[item.category] ?? item.category}
                    </Badge>
                  </Td>
                  <Td className="font-semibold">{item.action}</Td>
                  <Td>
                    {item.actorId ? (
                      <Link
                        href={`/eventis/users/${item.actorId}`}
                        className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                      >
                        <span className="max-w-[140px] truncate">{item.actorName}</span>
                        <ExternalLink className="h-3 w-3 shrink-0" />
                      </Link>
                    ) : (
                      <span className="text-muted-foreground">{item.actorName}</span>
                    )}
                    <span className="block text-[11px] capitalize text-muted-foreground">
                      {item.actorRole.replace(/_/g, " ")}
                    </span>
                  </Td>
                  <Td>
                    <span className="block max-w-[260px] truncate font-medium">{item.target}</span>
                    <span className="block max-w-[260px] truncate text-xs text-muted-foreground">
                      {item.detail}
                    </span>
                  </Td>
                  <Td>
                    {item.status ? (
                      <Badge tone="neutral">{item.status.replace(/_/g, " ")}</Badge>
                    ) : (
                      <span className="text-xs text-muted-foreground">—</span>
                    )}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
        <Pagination page={current} total={filtered.length} onPage={setPage} />
      </Card>
    </div>
  );
}
