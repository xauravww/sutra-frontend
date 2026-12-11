"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { auth, parseApiFieldErrors } from "@/lib/api";

export type RegisterRole = "legal_practitioner" | "judiciary";

const EMAIL_RE = /^[^\s@]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

/** Reusable registration form state + submit. */
export function useRegisterForm() {
  const router = useRouter();

  const [role, setRole] = useState<RegisterRole>("legal_practitioner");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);

  const submit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      setError("");
      const nextErrors: Record<string, string> = {};
      if (!email.trim()) nextErrors.email = "Email is required";
      else if (!EMAIL_RE.test(email.trim())) nextErrors.email = "Invalid email format";

      const localDigits = phone.replace(/^\+\d+\s*/, "").replace(/\D/g, "");
      if (localDigits.length > 0 && (localDigits.length < 10 || localDigits.length > 15)) {
        nextErrors.phone = "Please enter a valid mobile number (10 to 15 digits)";
      }
      if (!password) nextErrors.password = "Password is required";
      else if (password.length < 8) nextErrors.password = "Password must be at least 8 characters";

      if (Object.keys(nextErrors).length > 0) {
        setFieldErrors(nextErrors);
        setError(Object.values(nextErrors)[0]);
        return;
      }

      setFieldErrors({});
      setLoading(true);
      try {
        await auth.register({ email: email.trim(), password, role, phone: phone.trim() || undefined });
        router.push(`/verify-email?email=${encodeURIComponent(email.trim())}`);
      } catch (err: unknown) {
        const parsed = parseApiFieldErrors(err);
        setFieldErrors(parsed.fields);
        setError(parsed.message || "Registration failed");
      } finally {
        setLoading(false);
      }
    },
    [email, phone, password, role, router]
  );

  return { role, setRole, email, setEmail, phone, setPhone, password, setPassword, error, fieldErrors, setFieldErrors, loading, submit };
}
