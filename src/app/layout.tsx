import Link from "next/link";
import type { Metadata } from "next";
import Script from "next/script";
import { Public_Sans, Newsreader, Inter } from "next/font/google";
import ClientProviders from "@/components/ClientProviders";
import SkipLink from "@/components/SkipLink";
import { FloatingDonateButton } from "@/components/FloatingDonateButton";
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
        <ClientProviders>
          {children}
          <FloatingDonateButton />
        </ClientProviders>
        <Script defer src="https://saltinsocial.com/t.js" data-site="sis_9594808a0263f56c553e4ea0" strategy="afterInteractive" />
      </body>
    </html>
  );
}
