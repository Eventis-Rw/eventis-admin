"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";

import { Rules } from "@/components/find-love/membership/configuration";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SearchInput } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/states";
import { Table, Td, Th } from "@/components/ui/table";
import {
  saveMembershipCommand,
  type LiveMembershipSnapshot,
} from "@/lib/find-love/membership-actions";
import {
  applyMembershipCommand,
  type Command,
  type Demo,
} from "@/lib/find-love/membership-demo";
import { cn } from "@/lib/utils";

type TabId = "rules" | "audit";
const AUDIT_PAGE_SIZE = 15;

export function FindLoveSettingsWorkspace({
  initialSnapshot,
  initialDemo,
  initialTab = "rules",
  live,
}: {
  initialSnapshot?: LiveMembershipSnapshot;
  initialDemo?: Demo;
  initialTab?: TabId;
  live: boolean;
}) {
  const [activeTab, setActiveTab] = useState<TabId>(initialTab);
  const [snapshot, setSnapshot] = useState<LiveMembershipSnapshot | undefined>(
    initialSnapshot,
  );
  const [demoState, setDemoState] = useState<Demo | undefined>(initialDemo);
  const [now, setNow] = useState(() => Date.parse("2026-11-10T09:00:00Z"));
  const [notice, setNotice] = useState<{ ok: boolean; message: string } | null>(
    null,
  );
  const [auditSearch, setAuditSearch] = useState("");
  const [auditPage, setAuditPage] = useState(1);

  useEffect(() => {
    const id = window.setTimeout(() => setNow(Date.now()), 0);
    return () => window.clearTimeout(id);
  }, []);

  const state = snapshot?.state ?? demoState;

  function switchTab(next: TabId) {
    setActiveTab(next);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (next === "rules") {
        url.searchParams.delete("tab");
      } else {
        url.searchParams.set("tab", next);
      }
      window.history.replaceState(null, "", url.toString());
    }
  }

  async function mutate(command: Command): Promise<boolean> {
    setNotice(null);
    try {
      if (live && snapshot) {
        const res = await saveMembershipCommand(
          command,
          snapshot.revision,
          crypto.randomUUID(),
        );
        if (!res.ok) {
          setNotice({ ok: false, message: res.error });
          return false;
        }
        setSnapshot(res.data);
        setNow(Date.now());
        setNotice({ ok: true, message: "Settings saved." });
        return true;
      }
      if (demoState) {
        setDemoState(
          applyMembershipCommand(
            demoState,
            command,
            Date.now(),
            crypto.randomUUID(),
          ),
        );
        setNow(Date.now());
        setNotice({ ok: true, message: "Settings saved." });
        return true;
      }
      return false;
    } catch (err) {
      setNotice({
        ok: false,
        message: err instanceof Error ? err.message : "Could not save changes.",
      });
      return false;
    }
  }

  const filteredAudit = useMemo(() => {
    const entries = state?.audit ?? [];
    const q = auditSearch.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter((e) =>
      `${e.action} ${e.target} ${e.reason} ${e.actorName ?? ""} ${e.details ?? ""}`
        .toLowerCase()
        .includes(q),
    );
  }, [state?.audit, auditSearch]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredAudit.length / AUDIT_PAGE_SIZE),
  );
  const safePage = Math.min(auditPage, totalPages);
  const pageLogs = filteredAudit.slice(
    (safePage - 1) * AUDIT_PAGE_SIZE,
    safePage * AUDIT_PAGE_SIZE,
  );

  if (!state) return null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Settings
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage tier connection permissions and inspect administrative activity.
          </p>
        </div>
      </div>

      {/* Underline Tabs */}
      <div
        role="tablist"
        aria-label="Find Love settings sections"
        className="flex items-center gap-6 border-b border-border"
      >
        {(
          [
            { id: "rules" as const, label: "Membership rules", count: 0 },
            {
              id: "audit" as const,
              label: "Audit log",
              count: state.audit.length,
            },
          ] as const
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => switchTab(tab.id)}
              className={cn(
                "-mb-px inline-flex items-center gap-2 border-b-2 pb-3 text-[15px] font-semibold transition-colors",
                active
                  ? "border-primary text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              <span>{tab.label}</span>
              {tab.count > 0 ? (
                <span
                  className={cn(
                    "tabular-nums text-xs font-semibold",
                    active ? "text-primary" : "text-muted-foreground",
                  )}
                >
                  {tab.count}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {/* Inline Feedback */}
      {notice ? (
        <div
          role="status"
          className={cn(
            "flex items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-sm font-medium",
            notice.ok
              ? "border-success/25 bg-success-soft text-success"
              : "border-destructive/25 bg-destructive-soft text-destructive",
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

      {/* TAB 1: MEMBERSHIP RULES */}
      {activeTab === "rules" ? (
        <Rules state={state} now={now} mutate={mutate} live={live} />
      ) : null}

      {/* TAB 2: AUDIT LOG */}
      {activeTab === "audit" ? (
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3.5">
            <div>
              <h2 className="text-[15px] font-semibold text-foreground">
                Administrative activity
              </h2>
              <p className="text-[13px] text-muted-foreground">
                Timestamped record of plan, member, verification, and rule changes.
              </p>
            </div>
            <SearchInput
              className="w-full sm:w-72"
              aria-label="Search audit log"
              placeholder="Search actor, action, or target"
              value={auditSearch}
              onChange={(e) => {
                setAuditSearch(e.target.value);
                setAuditPage(1);
              }}
            />
          </div>

          {pageLogs.length === 0 ? (
            <EmptyState
              title="No activity recorded"
              description="Administrative actions will appear here once changes are saved."
            />
          ) : (
            <>
              <Table className="min-w-0">
                <thead>
                  <tr>
                    <Th>When</Th>
                    <Th>Actor</Th>
                    <Th>Action</Th>
                    <Th>Target</Th>
                    <Th>Reason</Th>
                  </tr>
                </thead>
                <tbody>
                  {pageLogs.map((entry) => (
                    <tr key={entry.id}>
                      <Td className="whitespace-nowrap text-[13px] tabular-nums text-muted-foreground">
                        {new Date(entry.at).toLocaleString("en-GB", {
                          timeZone: "Africa/Kigali",
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </Td>
                      <Td className="whitespace-nowrap text-[14px] font-semibold text-foreground">
                        {entry.actorName ?? "Admin"}
                      </Td>
                      <Td>
                        <p className="text-[14px] font-medium text-foreground">
                          {entry.action}
                        </p>
                        {entry.details ? (
                          <p className="mt-0.5 max-w-xs whitespace-normal text-[13px] text-muted-foreground">
                            {entry.details}
                          </p>
                        ) : null}
                      </Td>
                      <Td className="font-mono text-[13px] text-muted-foreground">
                        {entry.target}
                      </Td>
                      <Td className="max-w-sm whitespace-normal text-[13px] text-muted-foreground">
                        {entry.reason}
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>

              <div className="flex items-center justify-between gap-3 border-t border-border px-5 py-3 text-[13px] text-muted-foreground tabular-nums">
                <span>
                  Showing {(safePage - 1) * AUDIT_PAGE_SIZE + 1}–
                  {Math.min(safePage * AUDIT_PAGE_SIZE, filteredAudit.length)} of{" "}
                  {filteredAudit.length}
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={safePage <= 1}
                    onClick={() => setAuditPage((p) => Math.max(1, p - 1))}
                    aria-label="Previous page"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <span>
                    Page {safePage} / {totalPages}
                  </span>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={safePage >= totalPages}
                    onClick={() =>
                      setAuditPage((p) => Math.min(totalPages, p + 1))
                    }
                    aria-label="Next page"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </>
          )}
        </Card>
      ) : null}
    </div>
  );
}
