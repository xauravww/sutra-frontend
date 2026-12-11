"use client";

import { useState } from "react";
import Link from "next/link";
import LandingNav from "@/components/LandingNav";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3015";
const EMAIL_RE = /^[^\s@]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

export default function ContactPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{ name?: string; email?: string; message?: string }>({});
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  const validate = () => {
    const errs: { name?: string; email?: string; message?: string } = {};
    if (name.trim().length < 2) errs.name = "Please enter at least 2 characters.";
    if (!EMAIL_RE.test(email.trim())) errs.email = "Please enter a valid email address.";
    if (message.trim().length < 10) errs.message = "Please enter at least 10 characters.";
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!validate()) return;

    setSending(true);
    try {
      const res = await fetch(`${API_BASE}/api/v1/contact`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          subject: subject.trim() || "Contact Inquiry",
          message: message.trim(),
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        if (Array.isArray(data?.errors)) {
          const next: { name?: string; email?: string; message?: string } = {};
          for (const errItem of data.errors) {
            if (errItem?.field && errItem?.message && (errItem.field === "name" || errItem.field === "email" || errItem.field === "message")) {
              next[errItem.field as "name" | "email" | "message"] = errItem.message;
            }
          }
          if (Object.keys(next).length > 0) setFieldErrors(next);
        }
        throw new Error(data?.message || "Failed to send message");
      }
      setSent(true);
      setName("");
      setEmail("");
      setSubject("");
      setMessage("");
      setFieldErrors({});
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send message");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-sutra-bg text-sutra-ink font-inter">
      <LandingNav />

      <main className="flex-1 flex items-center py-6 sm:py-8">
        <div className="mx-auto w-full max-w-2xl px-4 sm:px-6">
          <div className="border border-sutra-line bg-white p-6 sm:p-8 shadow-xs">
            <h1 className="text-[26px] sm:text-[32px] font-semibold tracking-[-0.015em] text-sutra-ink font-serif">
              Contact Us
            </h1>
            <p className="mt-1 text-[14px] text-sutra-ink-2">
              Have a question about Sutra? Send us a message and our team will get back to you.
            </p>

            {sent ? (
              <div className="mt-6 border border-emerald-200 bg-emerald-50 p-5 text-emerald-900">
                <p className="font-semibold text-[15px]">Message sent</p>
                <p className="mt-1 text-[14px]">
                  Thank you for reaching out. We have received your inquiry and will respond shortly.
                </p>
                <button
                  type="button"
                  onClick={() => setSent(false)}
                  className="mt-4 inline-flex items-center bg-navy px-4 py-2 text-[13px] font-medium text-white hover:bg-navy-dark cursor-pointer"
                >
                  Send another message
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-3.5">
                {error && (
                  <div className="border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] text-red-700">
                    {error}
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-[12.5px] font-semibold text-sutra-ink-2 mb-1">
                      Name *
                    </label>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => {
                        const v = e.target.value;
                        setName(v);
                        setFieldErrors((p) => ({
                          ...p,
                          name: v.trim().length < 2 ? "Please enter at least 2 characters." : undefined,
                        }));
                      }}
                      placeholder="Your full name"
                      className="w-full h-10 border border-sutra-line bg-white px-3 text-[14px] text-sutra-ink outline-none focus:border-navy"
                    />
                    {fieldErrors.name && (
                      <p className="mt-1 text-[12px] text-red-600">{fieldErrors.name}</p>
                    )}
                  </div>
                  <div>
                    <label className="block text-[12.5px] font-semibold text-sutra-ink-2 mb-1">
                      Email *
                    </label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => {
                        const v = e.target.value;
                        setEmail(v);
                        setFieldErrors((p) => ({
                          ...p,
                          email: !EMAIL_RE.test(v.trim()) ? "Please enter a valid email address." : undefined,
                        }));
                      }}
                      placeholder="you@example.com"
                      className="w-full h-10 border border-sutra-line bg-white px-3 text-[14px] text-sutra-ink outline-none focus:border-navy"
                    />
                    {fieldErrors.email && (
                      <p className="mt-1 text-[12px] text-red-600">{fieldErrors.email}</p>
                    )}
                  </div>
                </div>
                <div>
                  <label className="block text-[12.5px] font-semibold text-sutra-ink-2 mb-1">
                    Subject
                  </label>
                  <input
                    type="text"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="How can we help?"
                    className="w-full h-10 border border-sutra-line bg-white px-3 text-[14px] text-sutra-ink outline-none focus:border-navy"
                  />
                </div>
                <div>
                  <label className="block text-[12.5px] font-semibold text-sutra-ink-2 mb-1">
                    Message *
                  </label>
                  <textarea
                    rows={3}
                    value={message}
                    onChange={(e) => {
                      const v = e.target.value;
                      setMessage(v);
                      setFieldErrors((p) => ({
                        ...p,
                        message: v.trim().length < 10 ? "Please enter at least 10 characters." : undefined,
                      }));
                    }}
                    placeholder="Write your message..."
                    className="w-full border border-sutra-line bg-white p-3 text-[14px] text-sutra-ink outline-none focus:border-navy resize-y"
                  />
                  {fieldErrors.message && (
                    <p className="mt-1 text-[12px] text-red-600">{fieldErrors.message}</p>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="submit"
                    disabled={sending}
                    className="inline-flex items-center justify-center bg-navy px-5 py-2 text-[14px] font-medium text-white transition-colors hover:bg-navy-dark disabled:opacity-50 cursor-pointer"
                  >
                    {sending ? "Sending..." : "Send Message"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setName("");
                      setEmail("");
                      setSubject("");
                      setMessage("");
                      setFieldErrors({});
                      setError("");
                    }}
                    className="inline-flex items-center justify-center border border-sutra-line bg-white px-4 py-2 text-[14px] font-medium text-sutra-ink-2 transition-colors hover:bg-sutra-bg cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </main>

      <footer className="border-t border-sutra-line bg-white py-5">
        <div className="mx-auto flex max-w-4xl flex-col items-center justify-between gap-3 px-5 text-[13px] text-sutra-ink-3 sm:flex-row sm:px-6">
          <p>&copy; 2024 Sutra. All rights reserved.</p>
          <div className="flex items-center gap-5">
            <Link href="/about" className="hover:text-navy transition-colors">
              About
            </Link>
            <Link href="/contact" className="hover:text-navy transition-colors">
              Contact Us
            </Link>
            <Link href="/privacy" className="hover:text-navy transition-colors">
              Privacy Policy
            </Link>
            <Link href="/terms" className="hover:text-navy transition-colors">
              Terms of Service
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
