"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";
import Logo from "@/components/Logo";

export default function LandingNav() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open]);

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-sutra-line bg-white/95 backdrop-blur">
        <div className="mx-auto grid h-16 max-w-6xl grid-cols-[1fr_auto] md:grid-cols-3 items-center px-4 sm:px-5">
          <div className="flex items-center">
            <Link href="/" className="flex items-center" aria-label="Sutra home">
              <Logo className="h-6 w-auto sm:h-7" />
            </Link>
          </div>
          <nav className="hidden md:flex items-center justify-center gap-7" aria-label="Main">
            <Link
              href="/"
              className="text-[14px] font-medium text-sutra-ink-2 transition-colors hover:text-navy"
            >
              Home
            </Link>
            <Link
              href="/about"
              className="text-[14px] font-medium text-sutra-ink-2 transition-colors hover:text-navy"
            >
              About
            </Link>
            <Link
              href="/contact"
              className="text-[14px] font-medium text-sutra-ink-2 transition-colors hover:text-navy"
            >
              Contact Us
            </Link>
          </nav>
          <nav className="flex items-center justify-end gap-3 sm:gap-6" aria-label="Account">
            <Link
              href="/login"
              className="hidden text-[15px] font-medium text-sutra-ink-2 transition-colors hover:text-navy min-[420px]:inline"
            >
              Sign in
            </Link>
            <Link
              href="/register"
              className="hidden md:inline-flex items-center bg-navy px-4 py-2 text-[14px] font-medium text-white transition-colors hover:bg-navy-dark"
            >
              Get started
            </Link>
            <button
              type="button"
              onClick={() => setOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={open}
              className="md:hidden inline-flex items-center justify-center p-2 text-sutra-ink-2 hover:text-navy transition-colors"
            >
              <Menu className="h-6 w-6" />
            </button>
          </nav>
        </div>
      </header>

      {/* Mobile slide-over sidebar */}
      {open && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-[1px]"
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />
          <aside
            className="fixed inset-y-0 right-0 w-72 max-w-[85vw] bg-white border-l border-sutra-line shadow-xl flex flex-col"
            aria-label="Mobile navigation"
          >
            <div className="flex h-16 items-center justify-between px-5 border-b border-sutra-line">
              <Logo className="h-6 w-auto" />
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close navigation menu"
                className="p-2 text-sutra-ink-2 hover:text-navy transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex flex-col gap-1 p-5">
              <Link
                href="/"
                onClick={() => setOpen(false)}
                className="px-3 py-2.5 text-[15px] font-medium text-sutra-ink-2 hover:text-navy hover:bg-sutra-bg transition-colors"
              >
                Home
              </Link>
              <Link
                href="/about"
                onClick={() => setOpen(false)}
                className="px-3 py-2.5 text-[15px] font-medium text-sutra-ink-2 hover:text-navy hover:bg-sutra-bg transition-colors"
              >
                About
              </Link>
              <Link
                href="/contact"
                onClick={() => setOpen(false)}
                className="px-3 py-2.5 text-[15px] font-medium text-sutra-ink-2 hover:text-navy hover:bg-sutra-bg transition-colors"
              >
                Contact Us
              </Link>
              <Link
                href="/login"
                onClick={() => setOpen(false)}
                className="px-3 py-2.5 text-[15px] font-medium text-sutra-ink-2 hover:text-navy hover:bg-sutra-bg transition-colors"
              >
                Sign in
              </Link>
              <Link
                href="/register"
                onClick={() => setOpen(false)}
                className="mt-3 inline-flex items-center justify-center bg-navy px-4 py-2.5 text-[14px] font-medium text-white transition-colors hover:bg-navy-dark"
              >
                Get started
              </Link>
            </nav>
          </aside>
        </div>
      )}
    </>
  );
}
