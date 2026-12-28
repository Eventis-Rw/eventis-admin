"use client";

import { useActionState, useState } from "react";
import { AlertCircle, Eye, EyeOff, Loader2 } from "lucide-react";

import { loginAction, type LoginState } from "@/app/login/actions";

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
    <form action={action} className="space-y-6" noValidate>
      {next ? <input type="hidden" name="next" value={next} /> : null}

      {message ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/15 px-3.5 py-2.5 text-xs font-medium text-rose-200 backdrop-blur-md"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>{message}</span>
        </div>
      ) : null}

      <div className="space-y-2">
        <label
          htmlFor="email"
          className="block text-xs font-medium tracking-wide text-white/60"
        >
          Email address
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="Enter your email address"
          defaultValue={state.email}
          maxLength={255}
          disabled={pending}
          required
          className="h-11 w-full rounded-xl border border-white/[0.12] bg-white/[0.08] px-4 text-sm text-white backdrop-blur-md transition duration-150 placeholder:text-white/35 focus-visible:border-[#F5B82E]/70 focus-visible:bg-white/[0.12] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5B82E]/25 disabled:opacity-50"
        />
      </div>

      <div className="space-y-2">
        <label
          htmlFor="password"
          className="block text-xs font-medium tracking-wide text-white/60"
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
            className="h-11 w-full rounded-xl border border-white/[0.12] bg-white/[0.08] px-4 pr-11 text-sm text-white backdrop-blur-md transition duration-150 placeholder:text-white/35 focus-visible:border-[#F5B82E]/70 focus-visible:bg-white/[0.12] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5B82E]/25 disabled:opacity-50"
          />
          <button
            type="button"
            tabIndex={-1}
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            className="absolute inset-y-0 right-0 flex cursor-pointer items-center px-3.5 text-white/50 transition hover:text-[#F5B82E]"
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
          className="inline-flex h-10 min-w-[132px] cursor-pointer items-center justify-center gap-2 rounded-full border border-white/15 bg-white/[0.10] px-8 text-sm font-medium text-white/90 shadow-[0_8px_24px_rgba(0,0,0,0.45)] backdrop-blur-md transition duration-200 hover:border-[#F5B82E]/50 hover:bg-[#F5B82E]/15 hover:text-white active:scale-[0.98] disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50"
        >
          {pending ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          ) : null}
          {pending ? "Logging in…" : "Login"}
        </button>
      </div>
    </form>
  );
}
