"use client";

import { useState, useTransition } from "react";
import { CheckCircle2, XCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { fmtDateTime } from "@/lib/format";
import { testPaypackConnectionAction } from "@/lib/payment-settings/actions";
import type { PaypackSubscriptionsStatus, TestConnectionResult } from "@/lib/payment-settings/types";

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-2 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium">{value}</span>
    </div>
  );
}

function YesNo({ value }: { value: boolean }) {
  return value ? (
    <span className="inline-flex items-center gap-1 text-success">
      <CheckCircle2 className="h-4 w-4" aria-hidden /> Yes
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 text-muted-foreground">
      <XCircle className="h-4 w-4" aria-hidden /> No
    </span>
  );
}

export function PaypackStatusCard({ initial }: { initial: PaypackSubscriptionsStatus }) {
  const [testResult, setTestResult] = useState<TestConnectionResult | null>(null);
  const [testError, setTestError] = useState("");
  const [isPending, startTransition] = useTransition();

  function runTest() {
    setTestError("");
    setTestResult(null);
    startTransition(async () => {
      const result = await testPaypackConnectionAction();
      if (!result.ok) {
        setTestError(result.error);
        return;
      }
      setTestResult(result.data);
    });
  }

  return (
    <Card>
      <CardHeader
        title="Subscriptions Paypack application"
        description="A separate Paypack application from the one used for Live coin purchases, dedicated to Organiser and
          FindLove automatic payments. Secret values are never shown here, only whether they are configured."
        action={
          <Button variant="secondary" size="sm" onClick={runTest} loading={isPending}>
            Test connection
          </Button>
        }
      />
      <div className="divide-y divide-border px-5">
        <Row label="Credentials configured" value={<YesNo value={initial.configured} />} />
        <Row label="Webhook secret configured" value={<YesNo value={initial.webhookSecretConfigured} />} />
        <Row label="Kill switch enabled (SUBSCRIPTION_PAYPACK_ENABLED)" value={<YesNo value={initial.killSwitchEnabled} />} />
        <Row label="Environment" value={initial.environment} />
        <Row label="Last webhook received" value={fmtDateTime(initial.lastWebhookReceivedAt)} />
        <Row label="Last webhook event type" value={initial.lastWebhookEventType ?? "—"} />
      </div>
      {testResult ? (
        <p
          className={`mx-5 mb-4 mt-3 rounded-xl px-3 py-2 text-sm ${
            testResult.ok ? "bg-success-soft text-success" : "bg-destructive-soft text-destructive"
          }`}
        >
          {testResult.detail}
        </p>
      ) : null}
      {testError ? (
        <p role="alert" className="px-5 pb-4 text-sm text-destructive">
          {testError}
        </p>
      ) : null}
    </Card>
  );
}
