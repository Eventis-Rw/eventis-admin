"use client";

import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { updateWithdrawalSettingsAction } from "@/lib/live/withdrawals-actions";
import type { LiveWithdrawalSettings } from "@/lib/live/withdrawals-data";

export function WithdrawalSettingsCard({ initial }: { initial: LiveWithdrawalSettings }) {
  const [settings, setSettings] = useState(initial);
  const [draft, setDraft] = useState(initial.minWithdrawalMinor);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [isPending, startTransition] = useTransition();

  function save() {
    setError("");
    setSaved(false);
    const trimmed = draft.trim();
    if (!/^(0|[1-9]\d{0,18})$/.test(trimmed)) {
      setError("Enter a whole number of minor units (e.g. 5000 for 5,000 RWF).");
      return;
    }
    startTransition(async () => {
      const result = await updateWithdrawalSettingsAction(trimmed);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setSettings(result.data);
      setDraft(result.data.minWithdrawalMinor);
      setSaved(true);
    });
  }

  return (
    <Card>
      <CardHeader
        title="Minimum withdrawal"
        description="Anyone whose coin balance converts to at least this amount can request a cash-out. Changing it takes effect on the next request — it doesn't touch requests already made."
      />
      <div className="flex flex-wrap items-end gap-3 p-5">
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Minimum amount ({settings.currency}, minor units)
          <Input
            value={draft}
            onChange={(event) => {
              setDraft(event.target.value);
              setSaved(false);
            }}
            inputMode="numeric"
            className="w-48"
          />
        </label>
        <Button onClick={save} loading={isPending}>
          Save
        </Button>
        {saved ? <span className="text-sm text-muted-foreground">Saved.</span> : null}
      </div>
      {error ? (
        <p role="alert" className="px-5 pb-4 text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </Card>
  );
}
