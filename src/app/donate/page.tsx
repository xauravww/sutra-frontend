"use client";

import { useState } from "react";
import Link from "next/link";
import Logo from "@/components/Logo";
import AppShell from "@/components/AppShell";
import { useAuth } from "@/lib/auth-context";

const RAZORPAY_DONATE_URL = (process.env.NEXT_PUBLIC_RAZORPAY_DONATE_URL ?? "").trim();

export default function DonatePage() {
  const { user, loading } = useAuth();
  const hasLink = RAZORPAY_DONATE_URL.length > 0;
  const [menuOpen, setMenuOpen] = useState(false);

  const content = (
    <main className="flex-1 py-12 sm:py-16">
        <div className="mx-auto max-w-4xl px-5 sm:px-6">
          <div className="border border-sutra-line bg-white p-8 sm:p-12 shadow-xs">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-navy mb-2">
              Support Sutra
            </p>
            <h1 className="text-[32px] sm:text-[40px] font-semibold tracking-[-0.015em] text-sutra-ink font-serif">
              Support Our Vision for Accessible Justice
            </h1>
            <p className="mt-2 text-[15px] text-sutra-ink-2 leading-relaxed">
              We believe every judge, mediator, and legal practitioner deserves fast, reliable legal tools. Subscriptions are right now waived off for a limited time. If Sutra helps your work, consider supporting us.
            </p>

            {/* Vision & Free Access */}
            <section className="mt-8 pt-8 border-t border-sutra-line grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div className="border border-sutra-line bg-sutra-bg/40 p-6">
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-navy mb-2">
                  Our Vision
                </p>
                <p className="text-[14.5px] leading-relaxed text-sutra-ink-2">
                  A faster, more transparent justice and dispute-resolution ecosystem where every decision-maker has instant clarity over facts, law, and evidence.
                </p>
              </div>
              <div className="border border-sutra-line bg-sutra-bg/40 p-6">
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-navy mb-2">
                  Subscriptions Waived Off
                </p>
                <p className="text-[14.5px] leading-relaxed text-sutra-ink-2">
                  Subscriptions are right now waived off for a limited time, so you can use Sutra&apos;s full workspace free while we grow together with the legal community.
                </p>
              </div>
              <div className="sm:col-span-2 border border-sutra-line bg-sutra-bg/40 p-6">
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-navy mb-2">
                  Built &amp; Sustained Independently
                </p>
                <p className="text-[14.5px] leading-relaxed text-sutra-ink-2">
                  Right now, we are handling everything on our own, from managing ongoing compute costs to storing and training on crores of legal documents and knowledge. We are also learning from user data and evolving every day with your feedback, and any contribution directly helps keep Sutra fast, reliable, and accessible.
                </p>
              </div>
            </section>

            {/* Razorpay CTA / Fallback */}
            <section className="mt-8 pt-8 border-t border-sutra-line">
              {hasLink ? (
                <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                  <a
                    href={RAZORPAY_DONATE_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 bg-navy px-6 py-3 text-[14px] font-medium text-white transition-colors hover:bg-navy-dark no-underline"
                  >
                    Donate via Razorpay
                  </a>
                  <p className="text-[13px] text-sutra-ink-3">
                    You will be redirected to our secure Razorpay payment page.
                  </p>
                </div>
              ) : (
                <div className="border border-sutra-line bg-sutra-bg/40 p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div>
                    <p className="text-[14.5px] font-semibold text-sutra-ink">
                      No Razorpay link has been set by the website owner.
                    </p>
                    <p className="text-[13.5px] text-sutra-ink-2 mt-1">
                      Try contacting them if you would like to contribute.
                    </p>
                  </div>
                  <Link
                    href="/contact"
                    className="inline-flex items-center justify-center bg-navy px-4 py-2 text-[13px] font-medium text-white transition-colors hover:bg-navy-dark no-underline shrink-0"
                  >
                    Contact Us
                  </Link>
                </div>
              )}
            </section>
          </div>
        </div>
      </main>
  );

  if (user) {
    return (
      <AppShell>
        <div className="bg-sutra-bg text-sutra-ink font-inter min-h-full">
          {content}
        </div>
      </AppShell>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-sutra-bg text-sutra-ink font-inter">
      <header className="sticky top-0 z-40 border-b border-sutra-line bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center" aria-label="Sutra home">
            <Logo className="h-6 w-auto sm:h-7" />
          </Link>
          <div className="hidden sm:flex items-center gap-4 text-[14px]">
            <Link href="/about" className="text-sutra-ink-2 hover:text-navy transition-colors">
              About
            </Link>
            <Link href="/contact" className="text-sutra-ink-2 hover:text-navy transition-colors">
              Contact
            </Link>
            {!loading && (
              <Link
                href={user ? "/workspace" : "/login"}
                className="inline-flex items-center bg-navy px-3.5 py-1.5 text-[13px] font-medium text-white transition-colors hover:bg-navy-dark"
              >
                {user ? "Workspace" : "Sign in"}
              </Link>
            )}
          </div>
          <div className="flex sm:hidden items-center gap-2">
            {!loading && (
              <Link
                href={user ? "/workspace" : "/login"}
                className="inline-flex items-center bg-navy px-3 py-1.5 text-[12.5px] font-medium text-white transition-colors hover:bg-navy-dark"
              >
                {user ? "Workspace" : "Sign in"}
              </Link>
            )}
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label={menuOpen ? "Close menu" : "Open menu"}
              aria-expanded={menuOpen}
              className="w-9 h-9 rounded-lg border border-sutra-line grid place-items-center text-sutra-ink-2 hover:text-navy"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                {menuOpen ? (
                  <>
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                  </>
                ) : (
                  <>
                    <line x1="3" y1="6" x2="21" y2="6" />
                    <line x1="3" y1="12" x2="21" y2="12" />
                    <line x1="3" y1="18" x2="21" y2="18" />
                  </>
                )}
              </svg>
            </button>
          </div>
        </div>
        {menuOpen && (
          <div className="sm:hidden border-t border-sutra-line bg-white px-4 py-3 flex flex-col gap-2 text-[14px]">
            <Link href="/about" onClick={() => setMenuOpen(false)} className="py-1.5 text-sutra-ink-2 hover:text-navy">
              About
            </Link>
            <Link href="/contact" onClick={() => setMenuOpen(false)} className="py-1.5 text-sutra-ink-2 hover:text-navy">
              Contact
            </Link>
          </div>
        )}
      </header>

      {content}
    </div>
  );
}
