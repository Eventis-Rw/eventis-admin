"use client";

import { useState, useTransition, type ReactNode } from "react";
import { Gift as GiftIcon, Pencil, Plus, Power, PowerOff } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Dialog } from "@/components/ui/overlay";
import { EmptyState } from "@/components/ui/states";
import { Table, Td, Th } from "@/components/ui/table";
import { createGiftAction, updateGiftAction } from "@/lib/live/catalog-actions";
import { GIFT_EMOJI_CATALOG } from "@/lib/live/gift-catalog";
import type { LiveGift } from "@/lib/live/types";

import { IconUpload } from "./icon-upload";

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
  coinCost: number;
  animationKey: string;
  emoji: string;
  sortOrder: number;
  isActive: boolean;
};

function emptyDraft(): Draft {
  return { name: "", coinCost: 0, animationKey: "", emoji: "", sortOrder: 0, isActive: true };
}

function toDraft(item: LiveGift): Draft {
  return {
    name: item.name,
    coinCost: item.coinCost,
    animationKey: item.animationKey ?? "",
    emoji: item.emoji ?? "",
    sortOrder: item.sortOrder,
    isActive: item.isActive,
  };
}

export function GiftsTable({ initialItems }: { initialItems: LiveGift[] }) {
  const [items, setItems] = useState(initialItems);
  const [editing, setEditing] = useState<LiveGift | "new" | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; message: string } | null>(null);
  const [formError, setFormError] = useState("");
  const [isPending, startTransition] = useTransition();

  const sorted = [...items].sort((a, b) => a.sortOrder - b.sortOrder);

  function submitDraft(draft: Draft, icon: File | null) {
    setFormError("");
    if (!draft.name.trim()) {
      setFormError("Name is required.");
      return;
    }
    if (draft.coinCost <= 0) {
      setFormError("Coin cost must be greater than 0.");
      return;
    }
    const hasExistingIcon = editing !== "new" && editing !== null && (editing.iconUrl || editing.emoji);
    if (!draft.emoji.trim() && !icon && !hasExistingIcon) {
      setFormError("Provide an emoji or upload an icon image.");
      return;
    }
    const payload = {
      name: draft.name.trim(),
      coinCost: draft.coinCost,
      animationKey: draft.animationKey.trim() || null,
      emoji: draft.emoji.trim() || null,
      sortOrder: draft.sortOrder,
      isActive: draft.isActive,
    };
    startTransition(async () => {
      const result =
        editing && editing !== "new" ? await updateGiftAction(editing.id, payload, icon) : await createGiftAction(payload, icon);
      if (!result.ok) {
        setFormError(result.error);
        return;
      }
      setItems((prev) =>
        editing && editing !== "new"
          ? prev.map((item) => (item.id === result.data.id ? result.data : item))
          : [...prev, result.data],
      );
      setNotice({ ok: true, message: editing === "new" ? "Gift created." : "Gift updated." });
      setEditing(null);
    });
  }

  function toggleActive(item: LiveGift) {
    startTransition(async () => {
      const result = await updateGiftAction(item.id, { isActive: !item.isActive });
      if (result.ok) setItems((prev) => prev.map((entry) => (entry.id === item.id ? result.data : entry)));
      setNotice(
        result.ok
          ? { ok: true, message: result.data.isActive ? "Gift activated." : "Gift deactivated." }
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
          title="Gifts"
          description="Shown to viewers in the Live gift picker. Deactivate instead of deleting once a gift has been shown to members."
          action={
            <Button size="sm" onClick={() => setEditing("new")}>
              <Plus className="h-4 w-4" />
              New gift
            </Button>
          }
        />
        {sorted.length === 0 ? (
          <EmptyState title="No gifts yet" description="Create a gift for viewers to send during a Live." />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Icon</Th>
                <Th>Name</Th>
                <Th>Coin cost</Th>
                <Th>Order</Th>
                <Th>Status</Th>
                <Th>Actions</Th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((item) => (
                <tr key={item.id}>
                  <Td>
                    {item.iconUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element -- remote URL, not optimizable here
                      <img src={item.iconUrl} alt="" className="h-8 w-8 rounded-lg object-cover" />
                    ) : item.emoji ? (
                      <span className="text-2xl leading-none" aria-hidden>
                        {item.emoji}
                      </span>
                    ) : (
                      <GiftIcon className="h-5 w-5 text-muted-foreground" aria-hidden />
                    )}
                  </Td>
                  <Td className="font-medium">{item.name}</Td>
                  <Td className="tabular-nums">{item.coinCost.toLocaleString()}</Td>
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
        <GiftEditor
          initial={editing === "new" ? emptyDraft() : toDraft(editing)}
          existingIconUrl={editing !== "new" ? editing?.iconUrl : null}
          title={editing === "new" ? "New gift" : `Edit ${editing.name}`}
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

function GiftEditor({
  initial,
  existingIconUrl,
  title,
  error,
  pending,
  onClose,
  onSave,
}: {
  initial: Draft;
  existingIconUrl?: string | null;
  title: string;
  error: string;
  pending: boolean;
  onClose: () => void;
  onSave: (draft: Draft, icon: File | null) => void;
}) {
  const [draft, setDraft] = useState(initial);
  const [icon, setIcon] = useState<File | null>(null);

  return (
    <Dialog open onClose={onClose} title={title} description="Provide an emoji, an uploaded icon, or both.">
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          onSave(draft, icon);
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
        <Field label="Coin cost">
          <Input
            type="number"
            min="1"
            value={draft.coinCost}
            onChange={(event) => setDraft({ ...draft, coinCost: Number(event.target.value) || 0 })}
          />
        </Field>
        <Field label="Gift image">
          <div className="grid grid-cols-5 gap-2 rounded-xl border border-border p-2 sm:grid-cols-8">
            {GIFT_EMOJI_CATALOG.map((option) => {
              const active = draft.emoji === option.emoji;
              return (
                <button
                  key={option.emoji}
                  type="button"
                  title={option.name}
                  aria-pressed={active}
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      emoji: option.emoji,
                      name: prev.name.trim() ? prev.name : option.name,
                    }))
                  }
                  className={`flex aspect-square items-center justify-center rounded-lg border text-2xl leading-none transition ${
                    active ? "border-primary bg-primary-soft" : "border-transparent hover:bg-muted"
                  }`}
                >
                  {option.emoji}
                </button>
              );
            })}
          </div>
        </Field>
        <Field label="Or type a custom emoji">
          <Input maxLength={16} value={draft.emoji} onChange={(event) => setDraft({ ...draft, emoji: event.target.value })} />
        </Field>
        <Field label="Or upload a custom icon image">
          <IconUpload existingUrl={existingIconUrl} onChange={setIcon} />
        </Field>
        <Field label="Animation key (optional)">
          <Input
            maxLength={60}
            value={draft.animationKey}
            onChange={(event) => setDraft({ ...draft, animationKey: event.target.value })}
          />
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
