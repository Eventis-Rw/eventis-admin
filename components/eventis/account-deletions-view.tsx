"use client";

import { useState, useTransition } from "react";

import { reactivateAccountDeletionAction } from "@/app/(console)/eventis/users/account-deletions/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/overlay";
import { EmptyState } from "@/components/ui/states";
import { Table, Td, Th } from "@/components/ui/table";
import { fmtDateTime } from "@/lib/format";
import type { AccountDeletionEvent, AccountDeletionsPayload, PendingAccountDeletion } from "@/types";

const ACTION_LABEL: Record<string, string> = {
  "account.deletion.requested": "Requested",
  "account.deletion.cancelled": "Recovered (signed back in)",
  "account.deletion.completed": "Permanently deleted",
  "account.deletion.reactivation_requested": "Reopen requested",
};

const ACTION_TONE: Record<string, "warning" | "success" | "danger" | "info"> = {
  "account.deletion.requested": "warning",
  "account.deletion.cancelled": "success",
  "account.deletion.completed": "danger",
  "account.deletion.reactivation_requested": "info",
};

function identify(user: PendingAccountDeletion): string {
  return user.displayName || [user.firstName, user.lastName].filter(Boolean).join(" ") || user.username || user.email || user.phone || user.id;
}

function daysUntil(iso: string | null): string {
  if (!iso) return "—";
  const ms = new Date(iso).getTime() - Date.now();
  const days = Math.ceil(ms / (24 * 60 * 60 * 1000));
  if (days <= 0) return "Due now";
  return `${days} day${days === 1 ? "" : "s"}`;
}

export function AccountDeletionsView({ data }: { data: AccountDeletionsPayload }) {
  const [target, setTarget] = useState<PendingAccountDeletion | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; message: string } | null>(null);
  const [pending, startTransition] = useTransition();

  function runReactivate() {
    if (!target) return;
    startTransition(async () => {
      const result = await reactivateAccountDeletionAction(target.id);
      setNotice(result);
      setTarget(null);
    });
  }

  return (
    <div className="space-y-6">
      {notice ? (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 rounded-xl px-4 py-3 text-sm font-medium ${notice.ok ? "bg-success-soft text-success" : "bg-destructive-soft text-destructive"}`}
        >
          {notice.message}
        </div>
      ) : null}

      <Card>
        <div className="border-b border-border p-4">
          <h2 className="text-sm font-bold">Pending deletions ({data.pending.length})</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            These accounts are deactivated and hidden everywhere on Eventis. Most recover on their own — the
            person simply signs back in before their scheduled purge date. If they can&apos;t sign in, the
            deletion-confirmation email they received has a link to request help; once they submit it, it
            shows up here as &quot;Reopen requested&quot; for you to review and reactivate manually. After the purge
            date, the backend permanently and irreversibly deletes the account on its own.
          </p>
        </div>
        {data.pending.length === 0 ? (
          <EmptyState title="No accounts are currently pending deletion" />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Account</Th>
                <Th>Contact</Th>
                <Th>Requested</Th>
                <Th>Permanently deleted on</Th>
                <Th>Time left</Th>
                <Th>Status</Th>
                <Th></Th>
              </tr>
            </thead>
            <tbody>
              {data.pending.map((user) => (
                <tr key={user.id}>
                  <Td className="font-semibold">{identify(user)}</Td>
                  <Td className="text-muted-foreground">{user.email || user.phone || "—"}</Td>
                  <Td className="whitespace-nowrap text-muted-foreground">{fmtDateTime(user.deletionRequestedAt)}</Td>
                  <Td className="whitespace-nowrap text-muted-foreground">{fmtDateTime(user.scheduledPurgeAt)}</Td>
                  <Td><Badge tone="warning">{daysUntil(user.scheduledPurgeAt)}</Badge></Td>
                  <Td>{user.reactivationRequestedAt ? <Badge tone="info">Reopen requested</Badge> : null}</Td>
                  <Td>
                    <Button variant="secondary" onClick={() => setTarget(user)}>Reactivate</Button>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>

      <Dialog
        open={target !== null}
        onClose={() => (pending ? undefined : setTarget(null))}
        title="Reactivate this account?"
        description={target ? identify(target) : undefined}
        footer={
          <>
            <Button variant="secondary" onClick={() => setTarget(null)} disabled={pending}>Cancel</Button>
            <Button variant="success" onClick={runReactivate} loading={pending}>Reactivate</Button>
          </>
        }
      >
        <p className="text-sm text-muted-foreground">
          This cancels the pending deletion immediately and restores full access — the same as if the person
          had signed back in themselves. Only do this once you&apos;ve confirmed the request is genuinely theirs.
        </p>
      </Dialog>

      <Card>
        <div className="border-b border-border p-4">
          <h2 className="text-sm font-bold">Recent deletion activity</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Every deletion request, recovery and permanent purge, most recent first.
          </p>
        </div>
        {data.events.length === 0 ? (
          <EmptyState title="No deletion activity yet" />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>When</Th>
                <Th>Event</Th>
                <Th>Account</Th>
                <Th>Triggered by</Th>
              </tr>
            </thead>
            <tbody>
              {data.events.map((event) => (
                <EventRow key={event.id} event={event} />
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </div>
  );
}

function EventRow({ event }: { event: AccountDeletionEvent }) {
  return (
    <tr>
      <Td className="whitespace-nowrap text-muted-foreground">{fmtDateTime(event.createdAt)}</Td>
      <Td>
        <Badge tone={ACTION_TONE[event.action] ?? "neutral"}>{ACTION_LABEL[event.action] ?? event.action}</Badge>
      </Td>
      <Td className="font-mono text-xs text-muted-foreground">{event.subjectId ?? "—"}</Td>
      <Td className="text-muted-foreground">{event.actorRole === "system" ? "System (automatic)" : event.actorRole === "user" ? "The account holder" : event.actorRole}</Td>
    </tr>
  );
}
