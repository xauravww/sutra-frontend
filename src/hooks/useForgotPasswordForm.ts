"use client";

import { useCallback, useState } from "react";
import { auth, parseApiFieldErrors } from "@/lib/api";

const EMAIL_RE = /^[^\s@]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

/** Reusable forgot-password form state + submit. */
export function useForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = useCallback(async () => {
    setError("");
    setSuccess("");
    if (!email.trim()) {
      setFieldErrors({ email: "Email is required" });
      setError("Email is required");
      return;
    }
    if (!EMAIL_RE.test(email.trim())) {
      setFieldErrors({ email: "Invalid email format" });
      setError("Invalid email format");
      return;
    }
    setFieldErrors({});
    setLoading(true);
    try {
      await auth.forgotPassword(email.trim());
      setSuccess("If an account with that email exists, a reset link has been sent.");
    } catch (err: unknown) {
      const parsed = parseApiFieldErrors(err);
      setFieldErrors(parsed.fields);
      setError(parsed.message || "Failed to send reset link");
    } finally {
      setLoading(false);
    }
  }, [email]);

  return { email, setEmail, error, fieldErrors, setFieldErrors, success, loading, submit };
}
