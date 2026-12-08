import Link from "next/link";

export default function NotFound() {
  return (
    <div className="min-h-screen bg-sutra-bg flex flex-col items-center justify-center px-4 text-center">
      <Link href="/" className="text-2xl font-bold tracking-tight text-navy no-underline mb-6">
        Sutra
      </Link>
      <p className="text-xs font-bold uppercase tracking-widest text-sutra-ink-3 mb-2">404</p>
      <h1 className="text-2xl sm:text-3xl font-bold text-sutra-ink mb-2">Page not found</h1>
      <p className="text-sm text-sutra-ink-3 max-w-md mb-6">
        The page you are looking for does not exist or may have been moved.
      </p>
      <Link
        href="/"
        className="inline-flex items-center justify-center h-10 px-5 rounded-xl bg-navy text-white text-sm font-semibold hover:bg-navy-dark transition-colors no-underline"
      >
        Back to Home
      </Link>
    </div>
  );
}
