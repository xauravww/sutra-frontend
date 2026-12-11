"use client";

import Link from "next/link";
import Logo from "@/components/Logo";
import Input from "@/components/ui/Input";
import PasswordInput from "@/components/ui/PasswordInput";
import Button from "@/components/ui/Button";
import { useLoginForm } from "@/hooks/useLoginForm";

export default function LoginPage() {
  const { email, setEmail, password, setPassword, error, fieldErrors, setFieldErrors, loading, submit } =
    useLoginForm();

  return (
    <div className="h-dvh overflow-hidden flex flex-col bg-sutra-bg">
      <header className="flex-none border-b border-sutra-line bg-white px-5 py-3.5 sm:px-8">
        <Link href="/" className="inline-flex items-center" aria-label="Sutra home">
          <Logo className="h-7 sm:h-8 w-auto" />
        </Link>
      </header>

      <main id="main-content" tabIndex={-1} className="flex-1 min-h-0 grid place-items-center px-4 py-5 sm:px-6">
        {/* method="post" is required (bug #1605): without it a native submit —
            before hydration, or with JS disabled — falls back to GET and puts
            email/password in the query string (CWE-598), which then lands in
            browser history, proxy logs and Referer headers. onSubmit still
            preventDefaults for the normal hydrated path. */}
        <form
          method="post"
          noValidate
          onSubmit={submit}
          className="w-full max-w-[380px] rounded-xl border border-sutra-line bg-white p-5 sm:p-7"
        >
          <h1 className="text-[17px] font-bold text-sutra-ink mb-1">Sign in</h1>
          <p className="text-[12.5px] text-sutra-ink-3 mb-5">
            We&apos;ll take you straight to your portal.
          </p>

          <div className="mb-4">
            <Input
              label="Email"
              name="email"
              type="email"
              autoComplete="username"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: "" }));
              }}
              error={
                fieldErrors.email ||
                (email && !/^[^\s@]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(email.trim())
                  ? "Enter a valid email address"
                  : undefined)
              }
              required
            />
          </div>

          <PasswordInput
            label="Password"
            name="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: "" }));
            }}
            required
          />
          {fieldErrors.password && (
            <p className="mt-1 text-[12px] font-medium text-red-600">{fieldErrors.password}</p>
          )}

          <div className="mt-2 text-right">
            <Link
              href="/forgot-password"
              className="text-[12.5px] font-medium text-sutra-ink-2 no-underline hover:text-navy"
            >
              Forgot password?
            </Link>
          </div>

          {error && (
            <div className="mt-3">
              <p className="text-[13px] text-red-700">{error}</p>
            </div>
          )}

          <div className="mt-5 flex flex-col sm:flex-row justify-center gap-2.5">
            <Button type="submit" loading={loading} className="w-full sm:w-auto">
              {loading ? "Signing in..." : "Login"}
            </Button>
            <button
              type="button"
              onClick={() => {
                setEmail("");
                setPassword("");
              }}
              className="w-full sm:w-auto px-4 py-2 rounded-lg border border-sutra-line bg-white text-[13.5px] font-medium text-sutra-ink-2 hover:bg-sutra-bg cursor-pointer"
            >
              Clear
            </button>
          </div>

          <div className="mt-4 text-center">
            <Link
              href="/register"
              className="text-[13px] font-medium text-sutra-ink-2 no-underline hover:text-navy"
            >
              Create a New Account
            </Link>
          </div>
        </form>
      </main>
    </div>
  );
}
