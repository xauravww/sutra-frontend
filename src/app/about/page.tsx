import Link from "next/link";
import type { Metadata } from "next";
import Logo from "@/components/Logo";

export const metadata: Metadata = {
  title: "About · Sutra",
  description: "Leadership and Legal Advisory Board at Sutra.",
};

export default function AboutPage() {
  return (
    <div className="min-h-screen flex flex-col bg-sutra-bg text-sutra-ink font-inter">
      <header className="sticky top-0 z-40 border-b border-sutra-line bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center" aria-label="Sutra home">
            <Logo className="h-6 w-auto sm:h-7" />
          </Link>
          <div className="flex items-center gap-4 text-[14px]">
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
        </div>
      </header>

      <main className="flex-1 py-12 sm:py-16">
        <div className="mx-auto max-w-4xl px-5 sm:px-6">
          <div className="border border-sutra-line bg-white p-8 sm:p-12 shadow-xs">
            <h1 className="text-[32px] sm:text-[40px] font-semibold tracking-[-0.015em] text-sutra-ink font-serif">
              About Sutra
            </h1>
            <p className="mt-2 text-[15px] text-sutra-ink-2">
              Legal Intelligence Workspace
            </p>

            {/* Mission & Vision */}
            <section className="mt-8 pt-8 border-t border-sutra-line grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div className="border border-sutra-line bg-sutra-bg/40 p-6">
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-navy mb-2">
                  Our Mission
                </p>
                <p className="text-[14.5px] leading-relaxed text-sutra-ink-2">
                  To equip judges, mediators, and legal practitioners with structured case intelligence that turns scattered filings and evidence into one clear, reviewable record.
                </p>
              </div>
              <div className="border border-sutra-line bg-sutra-bg/40 p-6">
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-navy mb-2">
                  Our Vision
                </p>
                <p className="text-[14.5px] leading-relaxed text-sutra-ink-2">
                  A faster, more transparent justice and dispute-resolution ecosystem where every decision-maker has instant clarity over facts, law, and evidence.
                </p>
              </div>
            </section>

            {/* Head of Legal Advisory Board */}
            <section className="mt-10 pt-8 border-t border-sutra-line">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-sutra-ink-3 mb-5">
                Head of Legal Advisory Board
              </p>

              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-6 sm:gap-8">
                <div className="w-36 h-44 sm:w-40 sm:h-48 shrink-0 overflow-hidden border border-sutra-line bg-sutra-bg">
                  <img
                    src="/team/dr-vijay-singh.jpg"
                    alt="Dr. Vijay Singh, Head of Legal Advisory Board"
                    className="w-full h-full object-cover object-top"
                  />
                </div>
                <div>
                  <h2 className="text-[24px] sm:text-[28px] font-semibold text-sutra-ink font-serif leading-tight">
                    Dr. Vijay Singh
                  </h2>
                  <p className="mt-1.5 text-[15px] font-medium text-navy">
                    Advocate | Vijay Singh &amp; Associates
                  </p>
                  <p className="mt-2 text-[14px] text-sutra-ink-2">
                    LL.B., LL.M., Ph.D. (Cybercrime &amp; Cyber Security)
                  </p>
                </div>
              </div>
            </section>

            {/* Leadership */}
            <section className="mt-10 pt-8 border-t border-sutra-line">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-sutra-ink-3 mb-5">
                Leadership
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div className="border border-sutra-line bg-sutra-bg/40 p-6">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-sutra-ink-3">
                    CTO
                  </p>
                  <h3 className="mt-1.5 text-[20px] font-semibold text-sutra-ink font-serif">
                    Yasar Arafat
                  </h3>
                </div>

                <div className="border border-sutra-line bg-sutra-bg/40 p-6">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-sutra-ink-3">
                    Operations Manager
                  </p>
                  <h3 className="mt-1.5 text-[20px] font-semibold text-sutra-ink font-serif">
                    Astha Saxena
                  </h3>
                </div>
              </div>
            </section>
          </div>
        </div>
      </main>

      <footer className="border-t border-sutra-line bg-white py-8">
        <div className="mx-auto flex max-w-4xl flex-col items-center justify-between gap-4 px-5 text-[13px] text-sutra-ink-3 sm:flex-row sm:px-6">
          <p>&copy; 2024 Sutra. All rights reserved.</p>
          <div className="flex items-center gap-5">
            <Link href="/about" className="hover:text-navy transition-colors">
              About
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
