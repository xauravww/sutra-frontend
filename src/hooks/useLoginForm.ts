"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { ApiError, parseApiFieldErrors } from "@/lib/api";

const EMAIL_RE = /^[^\s@]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

/** Post-login destination per role. */
export const ROLE_HOME: Record<string, string> = {
  legal_practitioner: "/mediation",
  judiciary: "/new-chat",
  admin: "/admin",
  owner: "/admin",
  corpus_researcher: "/curation",
  corpus_curator: "/curation",
};

/**
 * Reusable login form state + submit.
 *
 * No "I Am" role selector: the backend derives the role from the account, so
 * the post-login destination comes straight from `user.role`.
 */
export function useLoginForm(redirectTo = "/workspace") {
  const router = useRouter();
  const { login } = useAuth();

  const [email, setEmail] = useState("");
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
      if (!password) nextErrors.password = "Password is required";
      if (Object.keys(nextErrors).length > 0) {
        setFieldErrors(nextErrors);
        setError(Object.values(nextErrors)[0]);
        return;
      }
      setFieldErrors({});
      setLoading(true);
      try {
        await login(email.trim(), password);
        // Redirect based on role from stored user
        const stored = typeof window !== "undefined" ? localStorage.getItem("user") : null;
        const user = stored ? JSON.parse(stored) : null;
        router.push((user?.role && ROLE_HOME[user.role]) || redirectTo);
      } catch (err: unknown) {
        const status = err instanceof ApiError ? err.status : 0;
        const parsed = parseApiFieldErrors(err);
        const msg = parsed.message || "Login failed";
        // Valid credentials on an account that still needs email verification:
        // route straight to the OTP screen (AUTH-05) instead of stranding the
        // user between "not verified" and "already registered".
        if (status === 403 && /(not verified|pending verification|otp)/i.test(msg)) {
          router.push(`/verify-email?email=${encodeURIComponent(email.trim())}&reason=pending`);
          setError("");
          return;
        }
        setFieldErrors(parsed.fields);
        setError(msg);
      } finally {
        setLoading(false);
      }
    },
    [login, email, password, router, redirectTo]
  );

  return { email, setEmail, password, setPassword, error, fieldErrors, setFieldErrors, loading, submit };
}
