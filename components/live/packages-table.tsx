"use client";

import { useState, useTransition, type ReactNode } from "react";
import { Coins, Pencil, Plus, Power, PowerOff } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Dialog } from "@/components/ui/overlay";
import { EmptyState } from "@/components/ui/states";
import { Table, Td, Th } from "@/components/ui/table";
import { createCoinPackageAction, updateCoinPackageAction } from "@/lib/live/catalog-actions";
import { formatCoinPrice } from "@/lib/live/format";
import type { LiveCoinPackage } from "@/lib/live/types";

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5 text-sm font-medium">
      {label}
      {children}
    </label>
  );
}

type Draft = {
  name: string;
  coins: number;
  priceMinor: string;
  badge: string;
  sortOrder: number;
  isActive: boolean;
};

function emptyDraft(): Draft {
  return { name: "", coins: 0, priceMinor: "0", badge: "", sortOrder: 0, isActive: true };
}

function toDraft(item: LiveCoinPackage): Draft {
  return {
    name: item.name,
    coins: item.coins,
    priceMinor: item.priceMinor,
    badge: item.badge ?? "",
    sortOrder: item.sortOrder,
    isActive: item.isActive,
  };
}

export function PackagesTable({ initialItems }: { initialItems: LiveCoinPackage[] }) {
  const [items, setItems] = useState(initialItems);
  const [editing, setEditing] = useState<LiveCoinPackage | "new" | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; message: string } | null>(null);
  const [formError, setFormError] = useState("");
  const [isPending, startTransition] = useTransition();

  const sorted = [...items].sort((a, b) => a.sortOrder - b.sortOrder);

  function submitDraft(draft: Draft) {
    setFormError("");
    if (!draft.name.trim()) {
      setFormError("Name is required.");
      return;
    }
    if (draft.coins <= 0) {
      setFormError("Coins must be greater than 0.");
      return;
    }
    const priceMinor = draft.priceMinor.trim();
    if (!/^[0-9]+$/.test(priceMinor) || priceMinor === "0") {
      setFormError("Price must be a positive whole number of RWF minor units.");
      return;
    }
    const payload = {
      name: draft.name.trim(),
      coins: draft.coins,
      priceMinor,
      currency: "RWF" as const,
      badge: draft.badge.trim() || null,
      sortOrder: draft.sortOrder,
      isActive: draft.isActive,
    };
    startTransition(async () => {
      const result =
        editing && editing !== "new"
          ? await updateCoinPackageAction(editing.id, payload)
          : await createCoinPackageAction(payload);
      if (!result.ok) {
        setFormError(result.error);
        return;
      }
      setItems((prev) =>
        editing && editing !== "new"
          ? prev.map((item) => (item.id === result.data.id ? result.data : item))
          : [...prev, result.data],
      );
      setNotice({ ok: true, message: editing === "new" ? "Package created." : "Package updated." });
      setEditing(null);
    });
  }

  function toggleActive(item: LiveCoinPackage) {
    startTransition(async () => {
      const result = await updateCoinPackageAction(item.id, { isActive: !item.isActive });
      if (result.ok) setItems((prev) => prev.map((entry) => (entry.id === item.id ? result.data : entry)));
      setNotice(
        result.ok
          ? { ok: true, message: result.data.isActive ? "Package activated." : "Package deactivated." }
          : { ok: false, message: result.error },
      );
    });
  }

  return (
    <>
      {notice ? (
        <div
          role="status"
          className={`mb-4 flex items-center justify-between gap-3 rounded-xl px-4 py-3 text-sm font-medium ${notice.ok ? "bg-success-soft text-success" : "bg-destructive-soft text-destructive"}`}
        >
          <span>{notice.message}</span>
          <button type="button" className="text-xs underline" onClick={() => setNotice(null)}>
            Dismiss
          </button>
        </div>
      ) : null}

      <Card>
        <CardHeader
          title="Coin packages"
          description="Shown to members in the Live recharge screen, priced in RWF. Deactivate instead of deleting once a package has been shown to members."
          action={
            <Button size="sm" onClick={() => setEditing("new")}>
              <Plus className="h-4 w-4" />
              New package
            </Button>
          }
        />
        {sorted.length === 0 ? (
          <EmptyState title="No coin packages yet" description="Create a package for members to buy coins with." />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Name</Th>
                <Th>Coins</Th>
                <Th>Price</Th>
                <Th>Badge</Th>
                <Th>Order</Th>
                <Th>Status</Th>
                <Th>Actions</Th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((item) => (
                <tr key={item.id}>
                  <Td>
                    <span className="flex items-center gap-2 font-medium">
                      <Coins className="h-4 w-4 text-primary" aria-hidden />
                      {item.name}
                    </span>
                  </Td>
                  <Td className="tabular-nums">{item.coins.toLocaleString()}</Td>
                  <Td className="tabular-nums">{formatCoinPrice(item.priceMinor, item.currency)}</Td>
                  <Td>{item.badge ?? <span className="text-muted-foreground">—</span>}</Td>
                  <Td className="tabular-nums">{item.sortOrder}</Td>
                  <Td>
                    <Badge tone={item.isActive ? "success" : "neutral"} dot>
                      {item.isActive ? "Active" : "Inactive"}
                    </Badge>
                  </Td>
                  <Td>
                    <div className="flex flex-wrap gap-2">
                      <Button variant="secondary" size="sm" onClick={() => setEditing(item)}>
                        <Pencil className="h-3.5 w-3.5" />
                        Edit
                      </Button>
                      <Button variant="secondary" size="sm" onClick={() => toggleActive(item)} disabled={isPending}>
                        {item.isActive ? <PowerOff className="h-3.5 w-3.5" /> : <Power className="h-3.5 w-3.5" />}
                        {item.isActive ? "Deactivate" : "Activate"}
                      </Button>
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>

      {editing ? (
        <PackageEditor
          initial={editing === "new" ? emptyDraft() : toDraft(editing)}
          title={editing === "new" ? "New coin package" : `Edit ${editing.name}`}
          error={formError}
          pending={isPending}
          onClose={() => {
            setEditing(null);
            setFormError("");
          }}
          onSave={submitDraft}
        />
      ) : null}
    </>
  );
}

function PackageEditor({
  initial,
  title,
  error,
  pending,
  onClose,
  onSave,
}: {
  initial: Draft;
  title: string;
  error: string;
  pending: boolean;
  onClose: () => void;
  onSave: (draft: Draft) => void;
}) {
  const [draft, setDraft] = useState(initial);

  return (
    <Dialog open onClose={onClose} title={title} description="Priced in RWF, no subdivision (minor units = whole RWF).">
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          onSave(draft);
        }}
      >
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <Field label="Name">
          <Input
            required
            maxLength={60}
            value={draft.name}
            onChange={(event) => setDraft({ ...draft, name: event.target.value })}
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Coins">
            <Input
              type="number"
              min="1"
              value={draft.coins}
              onChange={(event) => setDraft({ ...draft, coins: Number(event.target.value) || 0 })}
            />
          </Field>
          <Field label="Price (RWF)">
            <Input
              inputMode="numeric"
              value={draft.priceMinor}
              onChange={(event) => setDraft({ ...draft, priceMinor: event.target.value.replace(/[^0-9]/g, "") })}
            />
          </Field>
        </div>
        <Field label={'Badge (optional, e.g. "Best value")'}>
          <Input maxLength={24} value={draft.badge} onChange={(event) => setDraft({ ...draft, badge: event.target.value })} />
        </Field>
        <Field label="Display order">
          <Input
            type="number"
            min="0"
            max="999"
            value={draft.sortOrder}
            onChange={(event) => setDraft({ ...draft, sortOrder: Number(event.target.value) || 0 })}
          />
        </Field>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={draft.isActive}
            onChange={(event) => setDraft({ ...draft, isActive: event.target.checked })}
          />
          Active (visible to members)
        </label>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button type="submit" loading={pending}>
            Save
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
