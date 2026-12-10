import type { Metadata } from "next";
import { AlertCircle } from "lucide-react";

import { describeReactivationAction } from "./actions";
import { BrandMark } from "@/components/layout/brand-mark";
import { ReactivationForm } from "@/components/reactivate/reactivation-form";
import { fmtDate } from "@/lib/format";

export const metadata: Metadata = { title: "Reopen your account" };

export default async function ReactivatePage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center justify-center gap-3">
          <BrandMark className="h-11 w-11 text-lg" />
          <div>
            <p className="text-lg font-extrabold tracking-tight">EVENTIS</p>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
              Account recovery
            </p>
          </div>
        </div>
        <div className="rounded-2xl border border-border bg-card p-6 shadow-card">
          {!token ? (
            <InvalidLink message="This link is missing its token. Use the link from your account-deletion email." />
          ) : (
            <Content token={token} />
          )}
        </div>
      </div>
    </main>
  );
}

async function Content({ token }: { token: string }) {
  const result = await describeReactivationAction(token);
  if (!result.ok || !result.data) return <InvalidLink message={result.error ?? "This link is invalid or has expired."} />;

  const { firstName, maskedEmail, maskedPhone, scheduledPurgeAt, alreadyRequested } = result.data;

  return (
    <>
      <h1 className="text-xl font-bold">
        {firstName ? `Hi ${firstName}, want` : "Want"} your account back?
      </h1>
      <p className="mb-5 mt-1 text-sm text-muted-foreground">
        Your account ({maskedEmail || maskedPhone || "yours"}) is deactivated and scheduled to be permanently
        deleted{scheduledPurgeAt ? ` on ${fmtDate(scheduledPurgeAt)}` : ""}. The fastest way back is simply
        signing back in. If that isn&apos;t working for you, submit a request below and an admin will review it.
      </p>
      <ReactivationForm token={token} alreadyRequested={alreadyRequested} />
    </>
  );
}

function InvalidLink({ message }: { message: string }) {
  return (
    <>
      <h1 className="text-xl font-bold">Link not valid</h1>
      <div role="alert" className="mt-4 flex items-start gap-2 rounded-xl bg-destructive-soft px-3 py-2.5 text-sm text-destructive">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        <span>{message}</span>
      </div>
    </>
  );
}
