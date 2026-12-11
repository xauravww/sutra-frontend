"use client";

import { useState } from "react";
import Link from "next/link";
import Logo from "@/components/Logo";
import Input from "@/components/ui/Input";
import PasswordInput from "@/components/ui/PasswordInput";
import PasswordStrength from "@/components/ui/PasswordStrength";
import Radio from "@/components/ui/Radio";
import Button from "@/components/ui/Button";
import CountryCodeSelect from "@/components/ui/CountryCodeSelect";
import { useRegisterForm, type RegisterRole } from "@/hooks/useRegisterForm";

const ROLES: { value: RegisterRole; label: string }[] = [
  { value: "legal_practitioner", label: "Legal Practitioner" },
  { value: "judiciary", label: "Honourable Judiciary" },
];

export default function RegisterPage() {
  const { role, setRole, email, setEmail, phone, setPhone, password, setPassword, error, fieldErrors, setFieldErrors, loading, submit } =
    useRegisterForm();
  const [confirmPassword, setConfirmPassword] = useState("");
  const passwordMismatch = Boolean(confirmPassword && password !== confirmPassword);

  return (
    <div className="h-dvh overflow-hidden flex flex-col bg-sutra-bg">
      <header className="flex-none border-b border-sutra-line bg-white px-5 py-3.5 sm:px-8">
        <Link href="/" className="inline-flex items-center" aria-label="Sutra home">
          <Logo className="h-7 sm:h-8 w-auto" />
        </Link>
      </header>

      <main id="main-content" tabIndex={-1} className="flex-1 min-h-0 overflow-y-auto grid place-items-center px-4 py-5 sm:px-6">
        {/* method="post" (bug #1605): native/pre-hydration submit defaults to
            GET, which would put the password in the URL query string. */}
        <form
          method="post"
          noValidate
          onSubmit={(e) => {
            if (password !== confirmPassword) {
              e.preventDefault();
              return;
            }
            submit(e);
          }}
          className="w-full max-w-[380px] rounded-xl border border-sutra-line bg-white p-5 sm:p-7"
        >
          <h1 className="text-[17px] font-bold text-sutra-ink mb-1">Create Account</h1>
          <p className="text-[12.5px] text-sutra-ink-3 mb-5">
            Choose your role to get started.
          </p>

          <fieldset>
            <legend className="text-[13px] font-semibold text-sutra-ink-2 mb-2">I Am</legend>
            <div className="flex flex-wrap gap-x-4 gap-y-2 mb-2">
              {ROLES.map((r) => (
                <Radio
                  key={r.value}
                  name="role"
                  value={r.value}
                  label={r.label}
                  checked={role === r.value}
                  onChange={(v) => setRole(v as RegisterRole)}
                />
              ))}
            </div>
            <p className="text-[11px] text-sutra-ink-3 mb-5">
              {role === "judiciary"
                ? "Upload and analyze case files with judicial case intelligence"
                : "Facilitate party negotiations through mediation sessions"}
            </p>
          </fieldset>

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

          <div className="mb-4">
            <label className="block text-[13px] font-semibold text-sutra-ink-2 mb-1.5">
              Mobile Number (Optional)
            </label>
            <div className="flex gap-2">
              <CountryCodeSelect
                value={phone.startsWith("+") ? phone.split(" ")[0] : "+91"}
                onChange={(code) => {
                  const num = phone.replace(/^\+\d+\s*/, "");
                  setPhone(num ? `${code} ${num}` : "");
                }}
              />
              <input
                name="phone"
                type="tel"
                inputMode="numeric"
                autoComplete="tel-national"
                placeholder="9876543210"
                maxLength={15}
                value={phone.replace(/^\+\d+\s*/, "").replace(/\D/g, "")}
                onChange={(e) => {
                  const code = phone.startsWith("+") ? phone.split(" ")[0] : "+91";
                  const digits = e.target.value.replace(/\D/g, "");
                  setPhone(digits ? `${code} ${digits}` : "");
                  if (fieldErrors.phone) setFieldErrors((p) => ({ ...p, phone: "" }));
                }}
                className={`min-w-0 flex-1 h-11 rounded-lg border bg-white px-3.5 text-[15px] text-sutra-ink outline-none ${
                  fieldErrors.phone ? "border-red-500 focus:border-red-600" : "border-sutra-line focus:border-navy"
                }`}
              />
            </div>
            {(fieldErrors.phone || (phone.trim() && !/^\d{10,15}$/.test(phone.replace(/^\+\d+\s*/, "")))) && (
              <p className="mt-1 text-[12px] text-red-600">
                {fieldErrors.phone || "Enter 10 to 15 digits (numbers only)"}
              </p>
            )}
          </div>

          <PasswordInput
            label="Password"
            name="password"
            autoComplete="new-password"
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
          <PasswordStrength value={password} />

          <div className="mt-4">
            <PasswordInput
              label="Confirm Password"
              name="confirmPassword"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
            />
            {passwordMismatch && (
              <p className="mt-1 text-[12px] text-red-600">Passwords do not match</p>
            )}
          </div>

          {error && (
            <div className="mt-3">
              <p className="text-[13px] text-red-700">{error}</p>
              {error.toLowerCase().includes("already exists") && (
                <Link
                  href="/login"
                  className="text-[13px] font-semibold text-navy hover:underline mt-1 inline-block"
                >
                  Try signing in instead →
                </Link>
              )}
            </div>
          )}

          <div className="mt-5 flex flex-col sm:flex-row justify-center gap-2.5">
            <Button type="submit" loading={loading} className="w-full sm:w-auto whitespace-nowrap">
              {loading ? "Creating Account..." : "Create Account"}
            </Button>
            <button
              type="button"
              onClick={() => {
                setEmail("");
                setPhone("");
                setPassword("");
                setConfirmPassword("");
              }}
              className="w-full sm:w-auto px-4 py-2 rounded-lg border border-sutra-line bg-white text-[13.5px] font-medium text-sutra-ink-2 hover:bg-sutra-bg cursor-pointer"
            >
              Clear
            </button>
          </div>

          <div className="mt-4 text-center">
            <Link
              href="/login"
              className="text-[13px] font-medium text-sutra-ink-2 no-underline hover:text-navy"
            >
              Already have an account? Login
            </Link>
          </div>
        </form>
      </main>
    </div>
  );
}
