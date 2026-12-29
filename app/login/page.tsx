import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { LoginForm } from "@/components/auth/login-form";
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
    <main className="relative flex min-h-screen w-full items-center justify-center overflow-hidden bg-[#090A0E] px-4 py-10 sm:px-8">
      {/* Bold architectural diagonal split backdrop */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 select-none"
      >
        <div
          className="absolute inset-0"
          style={{
            clipPath: "polygon(4% 0%, 100% 0%, 100% 96%)",
            background:
              "linear-gradient(135deg, #F0B429 0%, #D99B16 58%, #BC810E 100%)",
          }}
        />
      </div>

      {/* Signature overlapping dual-card composition */}
      <section className="relative z-10 mx-auto w-full max-w-[920px] lg:pb-[64px]">
        {/* Back / Left atmospheric editorial card */}
        <div className="relative overflow-hidden rounded-[22px] bg-[#14171F] shadow-[0_32px_90px_rgba(0,0,0,0.55)] lg:min-h-[470px] lg:w-[74%]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/login-editorial.jpg"
            alt=""
            aria-hidden
            className="pointer-events-none absolute inset-0 h-full w-full select-none object-cover object-left"
          />
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 bg-gradient-to-r from-black/35 via-black/10 to-transparent"
          />

          <div className="relative z-10 flex min-h-[240px] flex-col justify-center px-8 py-12 sm:px-12 lg:min-h-[470px] lg:max-w-[54%] lg:pl-14 lg:pr-6">
            <h1 className="select-none text-[64px] font-light leading-[0.94] tracking-[0.04em] text-white drop-shadow-[0_6px_28px_rgba(0,0,0,0.35)] sm:text-[84px] lg:text-[108px]">
              <span className="block">SIGN</span>
              <span className="block">IN</span>
            </h1>
          </div>
        </div>

        {/* Front / Right overlapping admin sign-in card */}
        <div className="relative z-20 mx-3 -mt-8 flex flex-col justify-center rounded-[22px] border border-white/[0.08] bg-[#10121A] px-7 py-10 shadow-[0_40px_100px_rgba(0,0,0,0.68)] sm:mx-6 sm:px-10 sm:py-12 lg:absolute lg:right-0 lg:top-[58px] lg:mx-0 lg:mt-0 lg:min-h-[436px] lg:w-[436px] lg:px-12 lg:py-14">
          <LoginForm next={next} notice={error ? NOTICES[error] : undefined} />
        </div>
      </section>
    </main>
  );
}
