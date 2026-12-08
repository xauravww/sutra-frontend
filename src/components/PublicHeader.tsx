"use client";

import { useState } from "react";
import Link from "next/link";
import Logo from "@/components/Logo";

export function PublicHeader() {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-sutra-line bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4 sm:px-6">
        <Link href="/" className="flex items-center shrink-0" aria-label="Sutra home">
          <Logo className="h-6 w-auto sm:h-7" />
        </Link>
        <div className="hidden sm:flex items-center gap-4 text-[14px]">
          <Link href="/privacy" className="text-sutra-ink-2 hover:text-navy transition-colors">
            Privacy Policy
          </Link>
          <Link href="/terms" className="text-sutra-ink-2 hover:text-navy transition-colors">
            Terms of Service
          </Link>
          <Link
            href="/login"
            className="inline-flex items-center bg-navy px-3.5 py-1.5 text-[13px] font-medium text-white transition-colors hover:bg-navy-dark"
          >
            Sign in
          </Link>
        </div>
        <div className="flex sm:hidden items-center gap-2">
          <Link
            href="/login"
            className="inline-flex items-center bg-navy px-3 py-1.5 text-[12.5px] font-medium text-white transition-colors hover:bg-navy-dark"
          >
            Sign in
          </Link>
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
                  <path d="M18 6 6 18" />
                  <path d="m6 6 12 12" />
                </>
              ) : (
                <>
                  <path d="M4 6h16" />
                  <path d="M4 12h16" />
                  <path d="M4 18h16" />
                </>
              )}
            </svg>
          </button>
        </div>
      </div>
      {menuOpen && (
        <div className="sm:hidden border-t border-sutra-line bg-white px-4 py-3 flex flex-col gap-2 text-[14px]">
          <Link
            href="/privacy"
            onClick={() => setMenuOpen(false)}
            className="py-1.5 text-sutra-ink-2 hover:text-navy transition-colors"
          >
            Privacy Policy
          </Link>
          <Link
            href="/terms"
            onClick={() => setMenuOpen(false)}
            className="py-1.5 text-sutra-ink-2 hover:text-navy transition-colors"
          >
            Terms of Service
          </Link>
        </div>
      )}
    </header>
  );
}
