"use client";

import { useActionState, useState } from "react";
import { AlertCircle, Eye, EyeOff, Loader2 } from "lucide-react";

import { loginAction, type LoginState } from "@/app/login/actions";

const UNDERLINE_INPUT =
  "w-full border-0 border-b border-white/20 bg-transparent pb-2.5 pt-1 text-[15px] text-white placeholder:text-white/30 transition-colors focus:border-[#0A84FF] focus:outline-none disabled:opacity-50 [&:-webkit-autofill]:shadow-[inset_0_0_0px_1000px_#1C1C1E] [&:-webkit-autofill]:[-webkit-text-fill-color:#ffffff]";

export function LoginForm({
  next,
  notice,
}: {
  next?: string;
  notice?: string;
}) {
  const [state, action, pending] = useActionState<LoginState, FormData>(
    loginAction,
    {},
  );
  const [showPassword, setShowPassword] = useState(false);
  const message = state.error ?? notice;

  return (
    <form action={action} className="space-y-7" noValidate>
      {next ? <input type="hidden" name="next" value={next} /> : null}

      {message ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/12 px-3.5 py-2.5 text-[13px] font-medium text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>{message}</span>
        </div>
      ) : null}

      <div className="space-y-1.5">
        <label
          htmlFor="email"
          className="block text-[11px] font-semibold uppercase tracking-[0.16em] text-white/65"
        >
          E-mail
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="admin@eventis.rw"
          defaultValue={state.email}
          maxLength={255}
          disabled={pending}
          required
          className={UNDERLINE_INPUT}
        />
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="password"
          className="block text-[11px] font-semibold uppercase tracking-[0.16em] text-white/65"
        >
          Password
        </label>
        <div className="relative">
          <input
            id="password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            placeholder="••••••••••••"
            maxLength={256}
            disabled={pending}
            required
            className={`${UNDERLINE_INPUT} pr-9`}
          />
          <button
            type="button"
            tabIndex={-1}
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            className="absolute inset-y-0 right-0 flex cursor-pointer items-center pb-2 pl-2 text-white/45 transition-colors hover:text-[#0A84FF]"
          >
            {showPassword ? (
              <EyeOff className="h-4 w-4" aria-hidden />
            ) : (
              <Eye className="h-4 w-4" aria-hidden />
            )}
          </button>
        </div>
      </div>

      <div className="flex justify-center pt-3">
        <button
          type="submit"
          disabled={pending}
          className="inline-flex h-11 min-w-[144px] cursor-pointer items-center justify-center gap-2 rounded-full bg-[#0A84FF] px-8 text-xs font-bold uppercase tracking-[0.14em] text-white shadow-[0_12px_28px_rgba(10,132,255,0.32)] transition duration-200 hover:bg-[#2E96FF] hover:text-white active:scale-[0.98] disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-55"
        >
          {pending ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          ) : null}
          <span>{pending ? "Signing in…" : "Sign in"}</span>
        </button>
      </div>
    </form>
  );
}
