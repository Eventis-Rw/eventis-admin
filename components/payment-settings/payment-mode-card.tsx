"use client";

import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Select } from "@/components/ui/input";
import { updatePaymentModeAction } from "@/lib/payment-settings/actions";
import type { PaymentMode, PaymentModeSetting, PaymentPlatform } from "@/lib/payment-settings/types";
import { fmtDateTime } from "@/lib/format";

const PLATFORM_LABEL: Record<PaymentPlatform, string> = {
  findlove: "Find Love membership",
  organiser: "Eventis organiser plans",
};

export function PaymentModeCard({
  platform,
  initial,
}: {
  platform: PaymentPlatform;
  initial: PaymentModeSetting;
}) {
  const [setting, setSetting] = useState(initial);
  const [draft, setDraft] = useState<PaymentMode>(initial.mode);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [isPending, startTransition] = useTransition();

  function save() {
    setError("");
    setSaved(false);
    startTransition(async () => {
      const result = await updatePaymentModeAction(platform, draft);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setSetting(result.data);
      setDraft(result.data.mode);
      setSaved(true);
    });
  }

  return (
    <Card>
      <CardHeader
        title={`Payment mode — ${PLATFORM_LABEL[platform]}`}
        description="Manual keeps the existing screenshot-and-approval flow. Automatic charges Mobile Money directly through
          the subscriptions Paypack application and activates on a verified webhook, with no admin review step. New
          platforms always start on Manual; switching back to Manual is always allowed, even without Paypack
          credentials configured, as an emergency rollback. Every change is written to the audit log."
      />
      <div className="flex flex-wrap items-end gap-3 p-5">
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Mode
          <Select
            value={draft}
            onChange={(event) => {
              setDraft(event.target.value as PaymentMode);
              setSaved(false);
            }}
            className="w-56"
          >
            <option value="manual">Manual (screenshot + approval)</option>
            <option value="automatic">Automatic (Paypack Mobile Money)</option>
          </Select>
        </label>
        <Button onClick={save} loading={isPending} disabled={draft === setting.mode}>
          Save
        </Button>
        {saved ? <span className="text-sm text-muted-foreground">Saved.</span> : null}
      </div>
      <p className="px-5 pb-4 text-xs text-muted-foreground">
        Last changed {fmtDateTime(setting.updatedAt)}
        {setting.updatedById ? ` by admin ${setting.updatedById}` : ""}.
      </p>
      {error ? (
        <p role="alert" className="px-5 pb-4 text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </Card>
  );
}
