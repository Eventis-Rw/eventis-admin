import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { LoginForm } from "@/components/auth/login-form";
import { BrandMark } from "@/components/layout/brand-mark";
import { isAdmin } from "@/lib/permissions";
import { getSession } from "@/lib/session";

export const metadata: Metadata = { title: "Sign in" };

const NOTICES: Record<string, string> = {
  forbidden: "This account does not have administrator access.",
  expired: "Your session has expired. Sign in again to continue.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const { next, error } = await searchParams;
  const session = await getSession().catch(() => null);
  if (session && isAdmin(session.user)) redirect("/eventis");

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-12">
      <div className="w-full max-w-[380px]">
        <div className="mb-7 flex flex-col items-center text-center">
          <div className="flex items-center gap-2.5">
            <BrandMark className="h-10 w-10" />
            <span className="text-2xl font-bold tracking-tight text-foreground">
              eventis
            </span>
          </div>
          <p className="mt-2 text-xs font-medium uppercase tracking-[0.18em] text-muted-foreground">
            Admin Console
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-card p-6">
          <div className="mb-5">
            <h1 className="text-lg font-semibold text-foreground">Sign in</h1>
            <p className="mt-1 text-xs text-muted-foreground">
              Enter your administrator credentials to manage Eventis.
            </p>
          </div>
          <LoginForm next={next} notice={error ? NOTICES[error] : undefined} />
        </div>

        <p className="mt-5 text-center text-xs text-muted-foreground">
          Restricted to authorised Eventis administrators.
        </p>
      </div>
    </main>
  );
}
