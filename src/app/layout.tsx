import Link from "next/link";
import type { Metadata } from "next";
import Script from "next/script";
import { Public_Sans, Newsreader, Inter } from "next/font/google";
import ClientProviders from "@/components/ClientProviders";
import SkipLink from "@/components/SkipLink";
import "./globals.css";

const publicSans = Public_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-public-sans",
  display: "swap",
});

const newsreader = Newsreader({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  style: ["normal", "italic"],
  variable: "--font-newsreader",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Sutra · Legal Intelligence Workspace",
  description: "AI-assisted case analysis for advocates and the judiciary",
  icons: {
    icon: "/logo-mark.png",
    apple: "/logo-mark.png",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${publicSans.variable} ${newsreader.variable} ${inter.variable} h-full antialiased`} suppressHydrationWarning>
      <body className="min-h-full flex flex-col" suppressHydrationWarning>
        {/* Bug #1600 (WCAG 2.1 SC 2.4.1): first focusable element in the
            document, ahead of every header/nav, so the first Tab press can
            bypass the navigation and jump to <main id="main-content">. */}
        <SkipLink />
        <ClientProviders>{children}</ClientProviders>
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
        <Script defer src="https://saltinsocial.com/t.js" data-site="sis_9594808a0263f56c553e4ea0" strategy="afterInteractive" />
      </body>
    </html>
  );
}
