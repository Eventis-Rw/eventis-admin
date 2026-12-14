"use client";

import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { updatePayoutRateAction } from "@/lib/live/withdrawals-actions";
import type { LiveWithdrawalSettings } from "@/lib/live/withdrawals-data";

export function PayoutRateSettingsCard({ initial }: { initial: LiveWithdrawalSettings }) {
  const [settings, setSettings] = useState(initial);
  const [draft, setDraft] = useState(String(initial.payoutRateMinor));
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [isPending, startTransition] = useTransition();

  function save() {
    setError("");
    setSaved(false);
    const trimmed = draft.trim();
    if (!/^[1-9]\d*$/.test(trimmed)) {
      setError("Enter a positive whole number of minor units per coin (e.g. 100 for 1 coin = 100 RWF).");
      return;
    }
    startTransition(async () => {
      const result = await updatePayoutRateAction(Number(trimmed));
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setSettings(result.data);
      setDraft(String(result.data.payoutRateMinor));
      setSaved(true);
    });
  }

  return (
    <Card>
      <CardHeader
        title="Coin payout rate"
        description="How much one coin is worth in RWF on cash-out. Unlike the minimum withdrawal, changing this instantly re-prices every coin every user currently holds right now — not just future requests. Every change is written to the audit log."
      />
      <div className="flex flex-wrap items-end gap-3 p-5">
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Rate ({settings.currency} minor units per coin)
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
