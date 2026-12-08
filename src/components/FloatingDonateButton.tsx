"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/lib/auth-context";

export function FloatingDonateButton() {
  const pathname = usePathname();
  const { user, loading } = useAuth();
  if (loading || user || pathname === "/donate") return null;

  return (
    <Link
      href="/donate"
      title="Donate Us"
      aria-label="Donate Us"
      className="fixed bottom-[96px] right-4 sm:bottom-24 sm:right-6 z-40 group"
    >
      <span className="absolute -inset-0.5 rounded-full bg-navy/15 animate-pulse" />
      <span className="relative w-11 h-11 rounded-full bg-white border border-sutra-line shadow-md grid place-items-center text-navy group-hover:border-navy group-hover:bg-tint transition-colors">
        <svg className="w-[18px] h-[18px] animate-pulse" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
        </svg>
      </span>
    </Link>
  );
}
