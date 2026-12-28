"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Building2, CheckCircle2, ShieldAlert, User } from "lucide-react";

import { updateUserRoleAction } from "@/lib/eventis/platform-actions";
import { cn } from "@/lib/utils";

export function HostClassificationToggle({
  userId,
  initialKind,
  compact = false,
}: {
  userId: string;
  initialKind: "BUSINESS" | "INDIVIDUAL";
  compact?: boolean;
}) {
  const router = useRouter();
  const [kind, setKind] = useState<"BUSINESS" | "INDIVIDUAL">(initialKind);
  const [pending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  function selectKind(next: "BUSINESS" | "INDIVIDUAL") {
    if (next === kind || pending) return;
    startTransition(async () => {
      const res = await updateUserRoleAction(userId, { posterKind: next });
      if (res.ok) {
        setKind(next);
        setFeedback({
          ok: true,
          message:
            next === "BUSINESS"
              ? "Saved as Organisation (Business)."
              : "Saved as Individual Host.",
        });
        router.refresh();
      } else {
        setFeedback({ ok: false, message: res.message });
      }
    });
  }

  return (
    <div className={cn("space-y-1.5", compact && "inline-block")}>
      <div className="inline-flex rounded-xl border border-border bg-surface/65 p-0.5">
        <button
          type="button"
          disabled={pending}
          onClick={() => selectKind("BUSINESS")}
          className={cn(
            "inline-flex items-center gap-1 rounded-lg font-semibold transition-colors",
            compact ? "px-2 py-1 text-[11px]" : "px-3 py-1.5 text-xs",
            kind === "BUSINESS"
              ? "bg-primary text-primary-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          <Building2 className={cn(compact ? "h-3 w-3" : "h-3.5 w-3.5")} aria-hidden />
          Organisation
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => selectKind("INDIVIDUAL")}
          className={cn(
            "inline-flex items-center gap-1 rounded-lg font-semibold transition-colors",
            compact ? "px-2 py-1 text-[11px]" : "px-3 py-1.5 text-xs",
            kind === "INDIVIDUAL"
              ? "bg-primary text-primary-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          <User className={cn(compact ? "h-3 w-3" : "h-3.5 w-3.5")} aria-hidden />
          Individual
        </button>
      </div>
      {!compact && feedback ? (
        <p
          role="status"
          className={cn(
            "flex items-center gap-1.5 text-xs font-medium",
            feedback.ok ? "text-success" : "text-destructive",
          )}
        >
          {feedback.ok ? (
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
          ) : (
            <ShieldAlert className="h-3.5 w-3.5" aria-hidden />
          )}
          {feedback.message}
        </p>
      ) : null}
    </div>
  );
}
