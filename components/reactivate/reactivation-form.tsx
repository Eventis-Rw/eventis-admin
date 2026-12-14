"use client";

import { useActionState } from "react";
import { AlertCircle, CheckCircle2 } from "lucide-react";

import { submitReactivationAction, type SubmitState } from "@/app/reactivate/actions";
import { Button } from "@/components/ui/button";

export function ReactivationForm({ token, alreadyRequested }: { token: string; alreadyRequested: boolean }) {
  const [state, action, pending] = useActionState<SubmitState, FormData>(submitReactivationAction, {
    status: "idle",
  });

  if (state.status === "ok" || (alreadyRequested && state.status === "idle")) {
    return (
      <div className="flex items-start gap-2 rounded-xl bg-success-soft px-3 py-2.5 text-sm text-success">
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        <span>
          Your request has been sent to our team. We&apos;ll review it and reach out if we need anything else from
          you — there&apos;s nothing more to do here.
        </span>
      </div>
    );
  }

  return (
    <form action={action} className="space-y-4" noValidate>
      <input type="hidden" name="token" value={token} />

      {state.status === "error" ? (
        <div role="alert" className="flex items-start gap-2 rounded-xl bg-destructive-soft px-3 py-2.5 text-sm text-destructive">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>{state.message}</span>
        </div>
      ) : null}

      <div className="space-y-1.5">
        <label htmlFor="message" className="text-sm font-medium">
          Anything that helps us confirm it&apos;s you (optional)
        </label>
        <textarea
          id="message"
          name="message"
          rows={4}
          maxLength={1000}
          disabled={pending}
          placeholder="E.g. why you'd like your account reopened, or how to reach you"
          className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-primary disabled:opacity-60"
        />
      </div>

      <Button type="submit" className="w-full" loading={pending}>
        {pending ? "Sending request…" : "Request to reopen my account"}
      </Button>
    </form>
  );
}
