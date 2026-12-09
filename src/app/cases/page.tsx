"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import AppShell from "@/components/AppShell";
import Link from "next/link";
import Button, { Spinner } from "@/components/ui/Button";
import { judicialCases, type JudicialCase } from "@/lib/api";
import { useNotify } from "@/components/ui/Notify";

const ALLOWED_CASE_ROLES = new Set(["judiciary", "admin", "owner"]);

export default function CasesPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { toast, confirm } = useNotify();
  const [cases, setCases] = useState<JudicialCase[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [showNew, setShowNew] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newCaseNumber, setNewCaseNumber] = useState("");
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState("");
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const canAccess = !!user && ALLOWED_CASE_ROLES.has(user.role);

  useEffect(() => {
    if (!authLoading && user && !canAccess) {
      router.replace("/workspace");
    }
  }, [authLoading, user, canAccess, router]);

  const fetchCases = useCallback(() => {
    if (!canAccess) return;
    judicialCases
      .list()
      .then((res) => setCases(Array.isArray(res.data) ? res.data : []))
      .catch(() => setCases([]))
      .finally(() => setLoading(false));
  }, [canAccess]);

  useEffect(() => {
    fetchCases();
  }, [fetchCases]);

  if (authLoading || !user || !canAccess) return null;

  const filtered = cases.filter((c) => {
    const q = search.toLowerCase();
    return (
      !q ||
      c.title.toLowerCase().includes(q) ||
      (c.case_number && c.case_number.toLowerCase().includes(q))
    );
  });

  const handleCreate = async () => {
    if (!newTitle.trim()) return;
    setCreating(true);
    try {
      await judicialCases.create({
        title: newTitle.trim(),
        case_number: newCaseNumber.trim() || undefined,
      });
      setNewTitle("");
      setNewCaseNumber("");
      setShowNew(false);
      toast("Case created", "success");
      fetchCases();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to create case", "error");
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (id: number) => {
    const ok = await confirm({
      title: "Delete case",
      message: "Delete this case? This cannot be undone.",
      confirmLabel: "Delete",
      tone: "danger",
    });
    if (!ok) return;
    setDeletingId(id);
    try {
      await judicialCases.delete(id);
      setCases((prev) => prev.filter((c) => c.id !== id));
      toast("Case deleted", "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to delete case", "error");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <AppShell>
      <main id="main-content" tabIndex={-1} className="max-w-[1200px] w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-21">
          <div className="flex items-center justify-end mb-4">
            <button
              onClick={() => setShowNew(!showNew)}
              className={showNew
                ? "inline-flex items-center gap-1.5 bg-white text-sutra-ink-2 border border-sutra-line rounded-xl text-[14px] font-semibold px-3.5 py-2 min-h-[40px] transition-colors hover:bg-tint hover:border-navy/30 cursor-pointer"
                : "inline-flex items-center gap-2 bg-navy text-white border-0 rounded-xl text-[14px] font-semibold px-4 py-2 min-h-[40px] transition-colors hover:bg-navy-dark cursor-pointer"}
            >
              {showNew ? (
                <>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4"><path d="M15 18l-6-6 6-6" /></svg>
                  <span>Back<span className="hidden sm:inline"> to Cases</span></span>
                </>
              ) : (
                <>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="w-4 h-4"><path d="M12 5v14M5 12h14" /></svg>
                  <span>New<span className="hidden sm:inline"> Case</span></span>
                </>
              )}
            </button>
          </div>

        {/* New case form */}
        {showNew && (
          <div className="bg-white border border-sutra-line rounded-2xl p-4 sm:p-6 mb-6">
            <h3 className="text-[16px] sm:text-[17px] font-bold text-sutra-ink mb-4">Create New Case</h3>
            <div className="grid grid-cols-1 gap-4 mb-4">
              <div>
                <label className="block text-[13px] font-semibold text-sutra-ink-2 mb-1.5">
                  Case Title *
                </label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => {
                    setNewTitle(e.target.value);
                    if (formError) setFormError("");
                  }}
                  placeholder="e.g. State vs. Accused Name"
                  className="w-full h-11 rounded-lg border border-sutra-line bg-white px-3.5 text-[16px] text-sutra-ink outline-none focus:border-navy"
                />
                {formError && (
                  <p className="mt-1.5 text-[13px] font-medium text-red-600">{formError}</p>
                )}
              </div>
              <div>
                <label className="block text-[13px] font-semibold text-sutra-ink-2 mb-1.5">
                  Case Number
                </label>
                <input
                  type="text"
                  value={newCaseNumber}
                  onChange={(e) => setNewCaseNumber(e.target.value)}
                  placeholder="e.g. CRL/123/2026"
                  className="w-full h-11 rounded-lg border border-sutra-line bg-white px-3.5 text-[16px] text-sutra-ink outline-none focus:border-navy"
                />
              </div>
            </div>
            <div className="flex gap-3">
              <Button
                loading={creating}
                onClick={() => {
                  if (!newTitle.trim()) {
                    setFormError("Case title is required");
                    return;
                  }
                  setFormError("");
                  handleCreate();
                }}
              >
                {creating ? "Creating..." : "Create Case"}
              </Button>
              <button
                onClick={() => setShowNew(false)}
                className="inline-flex items-center justify-center rounded-lg border border-sutra-line bg-white px-5 h-11 text-[14px] sm:text-[15px] font-semibold text-sutra-ink-2 hover:bg-tint transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {!showNew && <>
        {/* Controls */}
        <div className="flex flex-col gap-2 mb-6">
          <label className="w-full flex items-center gap-2 sm:gap-3 bg-white border border-sutra-line rounded-xl px-3 sm:px-4 min-h-[48px] sm:min-h-[56px]">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="w-5 h-5 sm:w-[22px] sm:h-[22px] text-sutra-ink-3 flex-none">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search cases..."
              className="border-0 bg-transparent outline-none focus:outline-none focus-visible:outline-none focus-visible:ring-0 w-full font-[inherit] text-[16px] sm:text-[17px] text-sutra-ink placeholder:text-sutra-ink-3"
            />
          </label>
          <p className="text-left text-[12px] sm:text-[13px] text-sutra-ink-3">
            You have created <b className="text-sutra-ink font-semibold">{cases.length}</b> case{cases.length !== 1 ? "s" : ""} till now.
          </p>
        </div>

        {/* Cases list */}
        <div className="flex flex-col gap-3 sm:gap-4">
          {loading ? (
            <div className="space-y-3 sm:space-y-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="bg-white border border-sutra-line rounded-2xl p-4 sm:p-6">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="h-6 w-24 bg-sutra-line-2 rounded animate-pulse flex-none" />
                    <div className="h-6 w-20 bg-sutra-line-2 rounded-full animate-pulse flex-none" />
                  </div>
                  <div className="h-7 w-full max-w-[256px] bg-sutra-line-2 rounded animate-pulse mb-3" />
                  <div className="h-4 w-full max-w-[192px] bg-sutra-line-2 rounded animate-pulse" />
                </div>
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="bg-white border border-sutra-line rounded-2xl p-8 sm:p-12 text-center">
              <div className="w-14 sm:w-16 h-14 sm:h-16 rounded-2xl bg-tint text-navy grid place-items-center mx-auto mb-4 border border-tint-2">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="w-6 h-6 sm:w-7 sm:h-7">
                  <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
                  <path d="M14 3v5h5" />
                </svg>
              </div>
              <p className="text-[16px] sm:text-[17px] font-semibold text-sutra-ink mb-1">
                {search ? "No cases match your search" : "No cases yet"}
              </p>
              <p className="text-[14px] sm:text-[15px] text-sutra-ink-3">
                {search
                  ? "Try a different search term"
                  : "Click \"New\" to create your first case"}
              </p>
            </div>
          ) : (
            <>
              {/* Mobile card layout (<640px) to prevent horizontal clipping */}
              <div className="sm:hidden space-y-3">
                {filtered.map((c) => (
                  <div key={c.id} className="bg-white border border-sutra-line rounded-2xl p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12px] font-bold text-navy tracking-wider bg-tint border border-tint-2 py-0.5 px-2 rounded-md">
                        JC-{String(c.id).padStart(4, "0")}
                      </span>
                      <StatusBadge status={c.status} hasDocument={Boolean(c.pdf_filename)} documentsAnalyzed={c.documents_analyzed} />
                    </div>
                    <div className="min-w-0">
                      <Link href={`/cases/${c.id}`} className="font-semibold text-[14.5px] text-sutra-ink hover:text-navy block truncate no-underline">
                        {c.title}
                      </Link>
                      {c.case_number && (
                        <span className="text-[12px] text-sutra-ink-3 block truncate">Case No: {c.case_number}</span>
                      )}
                      {c.pdf_filename && (
                        <p className="text-[12px] text-sutra-ink-2 truncate mt-0.5">
                          {c.pdf_filename}{c.page_count ? ` · ${c.page_count}p` : ""}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-sutra-line-2">
                      <span className="text-[12px] text-sutra-ink-3">
                        {new Date(c.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                      </span>
                      <div className="inline-flex items-center gap-1.5">
                        <Link
                          href={`/cases/${c.id}`}
                          className="inline-flex items-center gap-1 bg-white text-navy border border-navy/40 rounded-lg text-[12.5px] font-semibold px-3 py-1.5 min-h-[36px] hover:bg-navy hover:text-white transition-colors no-underline"
                        >
                          Open
                        </Link>
                        <button
                          onClick={() => handleDelete(c.id)}
                          disabled={deletingId === c.id}
                          title="Delete case"
                          aria-label="Delete case"
                          className="w-9 h-9 inline-grid place-items-center border border-sutra-line rounded-lg bg-white text-sutra-ink-3 cursor-pointer hover:border-red-300 hover:text-red-600 hover:bg-red-50 transition-colors disabled:opacity-40"
                        >
                          {deletingId === c.id ? (
                            <Spinner className="w-3.5 h-3.5" />
                          ) : (
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" className="w-4 h-4">
                              <path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
                              <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                            </svg>
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="hidden sm:block bg-white border border-sutra-line rounded-2xl overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-sutra-line bg-slate-50/70 text-[11.5px] font-bold uppercase tracking-wider text-sutra-ink-3">
                      <th className="py-3 px-3 xl:px-4">ID</th>
                      <th className="py-3 px-3 xl:px-4">Case</th>
                      <th className="py-3 px-3 xl:px-4 hidden lg:table-cell">Document</th>
                      <th className="py-3 px-3 xl:px-4">Status</th>
                      <th className="py-3 px-3 xl:px-4">Date</th>
                      <th className="py-3 px-3 xl:px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-sutra-line-2">
                    {filtered.map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-3 xl:px-4 whitespace-nowrap">
                          <span className="text-[12px] font-bold text-navy tracking-wider bg-tint border border-tint-2 py-1 px-2 rounded-md">
                            JC-{String(c.id).padStart(4, "0")}
                          </span>
                        </td>
                        <td className="py-3 px-3 xl:px-4 max-w-[200px] xl:max-w-[260px]">
                          <Link href={`/cases/${c.id}`} className="font-semibold text-[14px] text-sutra-ink hover:text-navy truncate block no-underline">
                            {c.title}
                          </Link>
                          {c.case_number && (
                            <span className="text-[12px] text-sutra-ink-3 truncate block">
                              Case No: {c.case_number}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 xl:px-4 max-w-[180px] xl:max-w-[220px] hidden lg:table-cell">
                          {c.pdf_filename ? (
                            <div className="text-[13px] text-sutra-ink-2 truncate">
                              <span className="font-medium text-sutra-ink">{c.pdf_filename}</span>
                              {c.page_count ? <span className="text-sutra-ink-3"> · {c.page_count}p</span> : null}
                            </div>
                          ) : (
                            <span className="text-[12.5px] text-sutra-ink-3">—</span>
                          )}
                        </td>
                        <td className="py-3 px-3 xl:px-4 whitespace-nowrap">
                          <StatusBadge status={c.status} hasDocument={Boolean(c.pdf_filename)} documentsAnalyzed={c.documents_analyzed} />
                        </td>
                        <td className="py-3 px-3 xl:px-4 whitespace-nowrap text-[13px] text-sutra-ink-3">
                          {new Date(c.created_at).toLocaleDateString("en-IN", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}
                        </td>
                        <td className="py-3 px-3 xl:px-4 whitespace-nowrap text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <Link
                              href={`/cases/${c.id}`}
                              className="inline-flex items-center gap-1 bg-white text-navy border border-navy/40 rounded-lg text-[12.5px] font-semibold px-2.5 py-1.5 hover:bg-navy hover:text-white transition-colors no-underline"
                            >
                              Open
                              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="w-3.5 h-3.5">
                                <path d="M5 12h14M13 6l6 6-6 6" />
                              </svg>
                            </Link>
                            <button
                              onClick={() => handleDelete(c.id)}
                              disabled={deletingId === c.id}
                              title="Delete case"
                              className="w-8 h-8 inline-grid place-items-center border border-sutra-line rounded-lg bg-white text-sutra-ink-3 cursor-pointer hover:border-red-300 hover:text-red-600 hover:bg-red-50 transition-colors disabled:opacity-40"
                            >
                              {deletingId === c.id ? (
                                <Spinner className="w-3.5 h-3.5" />
                              ) : (
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" className="w-4 h-4">
                                  <path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
                                  <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                                </svg>
                              )}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
        </>}
      </main>
    </AppShell>
  );
}

function StatusBadge({ status, hasDocument, documentsAnalyzed }: { status: string; hasDocument: boolean; documentsAnalyzed?: boolean }) {
  const labels: Record<string, string> = {
    uploaded: hasDocument ? "Document uploaded" : "Awaiting documents",
    processing: "Analyzing",
    structured: "Analysis complete",
    failed: documentsAnalyzed ? "Document analysis complete" : "Analysis failed",
  };
  const isComplete = status === "structured";
  const isProcessing = status === "processing";
  const isDocumentComplete = status === "failed" && documentsAnalyzed;
  return (
    <span
      className={`inline-flex items-center gap-1.5 sm:gap-2.5 text-[12px] sm:text-[15px] font-semibold px-2.5 sm:px-4 py-1 sm:py-1.5 rounded-full ${
        isComplete
          ? "bg-green-bg text-green-ink"
          : isProcessing
            ? "bg-blue-50 text-blue-700"
          : status === "failed" && !isDocumentComplete
            ? "bg-red-50 text-red-700"
            : "bg-amber-bg text-amber-ink"
      }`}
    >
      {isProcessing && <Spinner className="w-3 h-3 sm:w-3.5 sm:h-3.5" />}
      {!isProcessing && (
        <span
          className={`w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full flex-none ${
            isComplete
              ? "bg-green-dot"
              : isProcessing
                ? "bg-blue-500"
              : status === "failed" && !isDocumentComplete
                ? "bg-red-500"
                  : "bg-amber-dot"
          }`}
        />
      )}
      {labels[status] || status}
    </span>
  );
}
