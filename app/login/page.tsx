import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { LoginForm } from "@/components/auth/login-form";
import { isAdmin } from "@/lib/permissions";
import { getSession } from "@/lib/session";

export const metadata: Metadata = { title: "Login" };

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
    <main className="relative flex min-h-screen w-full items-center overflow-hidden bg-black">
      {/* Full-bleed 3D liquid-glass wave backdrop */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 select-none"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/login-wave.jpg"
          alt=""
          className="h-full w-full object-cover object-center opacity-95"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-black/30 via-transparent to-black/45" />
      </div>

      {/* Full-screen split editorial + glassmorphic login layout */}
      <div className="relative z-10 mx-auto grid min-h-screen w-full max-w-[1280px] grid-cols-1 lg:grid-cols-[1.08fr_0.92fr]">
        {/* Left column: centered welcome copy */}
        <div className="flex flex-col items-center justify-center p-8 text-center sm:p-12 lg:p-16">
          <div className="max-w-[400px]">
            <h1 className="text-4xl font-extrabold tracking-[0.04em] text-white sm:text-5xl lg:text-6xl">
              WELCOME !
            </h1>
            <p className="mt-4 text-sm leading-relaxed text-[#9499a8] sm:text-base">
              Control events, memberships, and payments in one place.
            </p>
          </div>
        </div>

        {/* Right column: floating frosted glass login card */}
        <div className="flex items-center justify-center p-6 pt-0 sm:p-12 sm:pt-0 lg:p-16">
          <div className="w-full max-w-[400px] rounded-[24px] border border-white/[0.09] bg-[#090a0e]/55 px-7 py-10 shadow-[0_28px_80px_rgba(0,0,0,0.75)] backdrop-blur-2xl sm:px-10 sm:py-12">
            <h2 className="mb-8 text-center text-2xl font-semibold tracking-tight text-white">
              Login
            </h2>

            <LoginForm
              next={next}
              notice={error ? NOTICES[error] : undefined}
            />
          </div>
        </div>
      </div>
    </main>
  );
}
