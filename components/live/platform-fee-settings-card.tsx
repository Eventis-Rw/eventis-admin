"use client";

import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { updatePlatformFeeAction } from "@/lib/live/withdrawals-actions";
import type { LiveWithdrawalSettings } from "@/lib/live/withdrawals-data";

export function PlatformFeeSettingsCard({ initial }: { initial: LiveWithdrawalSettings }) {
  const [settings, setSettings] = useState(initial);
  const [draft, setDraft] = useState(String(initial.platformFeePercent));
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [isPending, startTransition] = useTransition();

  function save() {
    setError("");
    setSaved(false);
    const trimmed = draft.trim();
    if (!/^\d+$/.test(trimmed) || Number(trimmed) > 100) {
      setError("Enter a whole number between 0 and 100.");
      return;
    }
    startTransition(async () => {
      const result = await updatePlatformFeeAction(Number(trimmed));
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setSettings(result.data);
      setDraft(String(result.data.platformFeePercent));
      setSaved(true);
    });
  }

  return (
    <Card>
      <CardHeader
        title="Platform fee"
        description={`The platform's cut of every live gift's value. The rest goes to the host — split with co-hosts only when a host opts in for their own session. Currently: platform ${settings.platformFeePercent}%, host pool ${100 - settings.platformFeePercent}%. Every change is written to the audit log.`}
      />
      <div className="flex flex-wrap items-end gap-3 p-5">
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Platform fee (%)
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
