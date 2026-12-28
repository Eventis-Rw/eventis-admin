"use client";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { useBrowserRecord, saveBrowserRecord } from "@/lib/browser-record";
import {
  MEMBERSHIP_KEY,
  seedMembershipDemo,
  applyMembershipCommand,
  type Command,
  type Demo,
} from "@/lib/find-love/membership-demo";
import { Plans, Rules } from "./configuration";
import { Members } from "./members";
import { Audit, Payments } from "./monitoring";
import { FindLoveOverviewVisual } from "./overview-visual";
import { Verification, Safety } from "./reviews";
import { Metrics } from "./shared";
import {
  saveMembershipCommand,
  type LiveMembershipSnapshot,
} from "@/lib/find-love/membership-actions";
const initial = seedMembershipDemo();
const views = {
  overview: [
    "FindLove overview",
    "Memberships, payments and trust operations in one place.",
  ],
  plans: [
    "Membership plans & pricing",
    "Two paid tiers. Three durations. Clear control over future purchases.",
  ],
  members: [
    "Members & access",
    "Manage memberships, expiry and account restrictions.",
  ],
  payments: [
    "Membership payments",
    "Monitor full-period purchases and simulate provider outcomes.",
  ],
  rules: [
    "Membership rules",
    "Control connection permissions and check member eligibility.",
  ],
  verification: [
    "Age verification",
    "Review adult eligibility before enabling membership access.",
  ],
  safety: [
    "Reports & safety",
    "Review member reports and enforce account restrictions.",
  ],
  audit: [
    "Activity log",
    "Trace changes made in this browser’s FindLove demo.",
  ],
  statistics: [
    "Membership reporting",
    "Revenue, member access and filtered customer payment history.",
  ],
};
export type MembershipView = keyof typeof views;
export function MembershipWorkspace({
  view = "overview",
  memberId,
  adminName,
  initialSnapshot,
}: {
  view?: MembershipView;
  memberId?: string;
  adminName?: string;
  initialSnapshot?: LiveMembershipSnapshot;
}) {
  const [liveSnapshot, setLiveSnapshot] = useState(initialSnapshot);
  const raw = useBrowserRecord(MEMBERSHIP_KEY);
  const [now, setNow] = useState(Date.parse("2026-11-10T09:00:00Z"));
  const [message, setMessage] = useState(""),
    [error, setError] = useState("");
  useEffect(() => {
    const update = () => setNow(Date.now());
    const first = setTimeout(update, 0);
    const interval = setInterval(update, 30_000);
    window.addEventListener("focus", update);
    return () => {
      clearTimeout(first);
      clearInterval(interval);
      window.removeEventListener("focus", update);
    };
  }, []);
  const parsed = useMemo(() => {
    if (liveSnapshot) return { state: liveSnapshot.state, valid: true };
    if (!raw) return { state: initial, valid: true };
    try {
      const state = JSON.parse(raw) as Demo;
      if (
        state.version !== 1 ||
        !Array.isArray(state.plans) ||
        state.plans.length !== 6 ||
        !Array.isArray(state.members) ||
        !state.members.length ||
        !Array.isArray(state.payments) ||
        !Array.isArray(state.audit) ||
        !Array.isArray(state.reports) ||
        !state.permissions
      )
        throw new Error();
      return { state, valid: true };
    } catch {
      return { state: initial, valid: false };
    }
  }, [raw, liveSnapshot]);
  const mutate = async (command: Command): Promise<boolean> => {
    try {
      if (liveSnapshot) {
        const result = await saveMembershipCommand(
          command,
          liveSnapshot.revision,
          crypto.randomUUID(),
        );
        if (!result.ok) throw new Error(result.error);
        setLiveSnapshot((prev) => {
          if (!prev) return result.data;
          const prevById = new Map(prev.state.members.map((m) => [m.id, m]));
          return {
            ...result.data,
            state: {
              ...result.data.state,
              members: result.data.state.members.map((m) => {
                const old = prevById.get(m.id);
                return {
                  ...m,
                  avatarUrl: m.avatarUrl || old?.avatarUrl || null,
                  ...(m.photos?.length
                    ? { photos: m.photos }
                    : old?.photos?.length
                      ? { photos: old.photos }
                      : {}),
                  ...(m.photoItems?.length
                    ? { photoItems: m.photoItems }
                    : old?.photoItems?.length
                      ? { photoItems: old.photoItems }
                      : {}),
                };
              }),
            },
          };
        });
        setNow(Date.now());
        setError("");
        setMessage("Saved. Related screens are updated.");
        return true;
      }
      if (!parsed.valid)
        throw new Error(
          "Saved demo data could not be read. Reset the demo to continue.",
        );
      // Read the latest record at action time so another tab’s changes are retained.
      const latest = localStorage.getItem(MEMBERSHIP_KEY);
      const current = latest ? (JSON.parse(latest) as Demo) : initial;
      const updated = applyMembershipCommand(
        current,
        command,
        Date.now(),
        crypto.randomUUID(),
      );
      saveBrowserRecord(MEMBERSHIP_KEY, updated);
      setNow(Date.now());
      setError("");
      setMessage("Saved to the FindLove demo. Related screens are updated.");
      return true;
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not save this change.",
      );
      return false;
    }
  };
  const props = { state: parsed.state, now, mutate, live: !!liveSnapshot };
  return (
    <div className="space-y-6">
      {view !== "overview" && view !== "members" && view !== "plans" ? (
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-primary">
              FindLove administration
            </p>
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              {views[view][0]}
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {liveSnapshot && view === "audit"
                ? "Administrative changes recorded by the platform."
                : liveSnapshot && view === "payments"
                  ? "Monitor membership payments and confirmation status."
                  : views[view][1]}
            </p>
          </div>
        </div>
      ) : null}
      {!parsed.valid && (
        <div
          role="alert"
          className="rounded-xl border border-destructive p-4 text-sm"
        >
          Saved data is unreadable.{" "}
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              if (
                window.confirm(
                  "Reset FindLove demo memberships, payments, rules and activity in this browser?",
                )
              ) {
                try {
                  saveBrowserRecord(
                    MEMBERSHIP_KEY,
                    seedMembershipDemo(Date.now()),
                  );
                  setError("");
                } catch {
                  setError(
                    "Browser storage is unavailable. Enable storage to use this demo.",
                  );
                }
              }
            }}
          >
            Reset FindLove demo
          </Button>
        </div>
      )}
      {message && (
        <div
          role="status"
          className="flex items-center justify-between gap-4 rounded-xl border border-success/30 bg-card p-4 text-sm"
        >
          <span>{message}</span>
          <Button variant="ghost" size="sm" onClick={() => setMessage("")}>
            Dismiss
          </Button>
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="fixed bottom-6 right-6 z-[60] max-w-sm rounded-xl border border-destructive bg-card p-5 text-sm shadow-xl"
        >
          <p>{error}</p>
          <Button
            variant="ghost"
            size="sm"
            className="mt-2"
            onClick={() => setError("")}
          >
            Dismiss
          </Button>
        </div>
      )}
      {["statistics", "payments"].includes(view) && <Metrics {...props} />}
      {view === "plans" && <Plans {...props} />}
      {view === "rules" && <Rules {...props} />}
      {view === "members" && <Members {...props} memberId={memberId} />}
      {(view === "payments" || view === "statistics") && (
        <Payments {...props} />
      )}
      {view === "verification" && <Verification {...props} />}
      {view === "safety" && <Safety {...props} />}
      {view === "audit" && <Audit {...props} />}
      {view === "overview" && (
        <FindLoveOverviewVisual
          state={parsed.state}
          now={now}
          adminName={adminName}
        />
      )}
    </div>
  );
}
