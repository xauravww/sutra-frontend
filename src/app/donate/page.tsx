"use client";

import Link from "next/link";
import TopBar from "@/components/TopBar";

const RAZORPAY_DONATE_URL = (process.env.NEXT_PUBLIC_RAZORPAY_DONATE_URL ?? "").trim();

export default function DonatePage() {
  const hasLink = RAZORPAY_DONATE_URL.length > 0;

  return (
    <div className="min-h-screen flex flex-col bg-sutra-bg text-sutra-ink">
      <TopBar />
      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-lg border border-stone-200 rounded-2xl bg-white p-8 shadow-sm text-center">
          <div className="mx-auto mb-4 w-12 h-12 rounded-full bg-navy/10 text-navy grid place-items-center">
            <svg
              className="w-6 h-6"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
            </svg>
          </div>

          <h1 className="text-[26px] font-bold tracking-tight text-stone-900 mb-2">
            Donate Us
          </h1>
          <p className="text-[14px] text-stone-600 mb-6">
            Support our mission to keep legal research and AI-assisted case tools accessible.
          </p>

          {hasLink ? (
            <div className="space-y-4">
              <a
                href={RAZORPAY_DONATE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 w-full sm:w-auto px-6 py-3 rounded-xl bg-navy text-white font-semibold text-[14px] hover:opacity-95 transition-opacity no-underline"
              >
                Donate via Razorpay
                <svg
                  className="w-4 h-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                  <polyline points="15 3 21 3 21 9" />
                  <line x1="10" y1="14" x2="21" y2="3" />
                </svg>
              </a>
              <p className="text-[12px] text-stone-400">
                You will be redirected to our secure Razorpay payment page.
              </p>
            </div>
          ) : (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-[13px] text-amber-900">
              <p className="font-medium mb-2">
                No Razorpay link has been set by the website owner.
              </p>
              <p className="text-amber-800">
                Try contacting them via our{" "}
                <Link
                  href="/contact"
                  className="font-semibold underline text-navy hover:opacity-80"
                >
                  Contact page
                </Link>
                .
              </p>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
