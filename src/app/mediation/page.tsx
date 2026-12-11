"use client";

import { useState, useEffect, useCallback, useRef, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import TopBar from "@/components/TopBar";
import AppSidebar from "@/components/AppSidebar";
import Link from "next/link";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import { mediation, type MediationSession } from "@/lib/api";
import { getSessionStage, type MaybeSession } from "@/lib/mediationStatus";

type QueuedSampleDocument = { file: File; party: "PARTY_A" | "PARTY_B" };

// AUTH-08: read the walkthrough flag from localStorage without breaking hydration.
const subscribeTour = () => () => {};
const readTourSeen = (): boolean => {
  if (typeof window === "undefined") return true;
  try { return window.localStorage.getItem("sutra:walkthrough-done") === "1"; } catch { return false; }
};

const ALLOWED_MEDIATION_ROLES = new Set(["legal_practitioner", "admin", "owner"]);

export default function MediationDirectoryPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [sessions, setSessions] = useState<MediationSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [showNew, setShowNew] = useState(false);
  const [showSampleData, setShowSampleData] = useState(false);
  const [expandedSampleCase, setExpandedSampleCase] = useState<1 | 2 | null>(null);
  const [selectedSampleCase, setSelectedSampleCase] = useState<1 | 2 | null>(null);
  const [showActInfo, setShowActInfo] = useState(false);
  const [tourDismissed, setTourDismissed] = useState(false);
  const tourSeen = useSyncExternalStore(subscribeTour, readTourSeen, () => true);
  const [newTitle, setNewTitle] = useState("");
  const [partyA, setPartyA] = useState("");
  const [partyB, setPartyB] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<{ id: number; title: string } | null>(null);
  const [toast, setToast] = useState<{ message: string; type: "error" | "success" } | null>(null);
  const [smartFillFiles, setSmartFillFiles] = useState<File[]>([]);
  const [sampleDocuments, setSampleDocuments] = useState<QueuedSampleDocument[]>([]);
  const [sampleLoading, setSampleLoading] = useState(false);
  const [smartFilling, setSmartFilling] = useState(false);
  const smartFillRef = useRef<HTMLInputElement>(null);

  const canAccess = !!user && ALLOWED_MEDIATION_ROLES.has(user.role);

  useEffect(() => {
    if (!authLoading && user && !canAccess) {
      router.replace(user.role === "judiciary" ? "/cases" : "/workspace");
    }
  }, [authLoading, user, canAccess, router]);

  const fetchSessions = useCallback(() => {
    if (!canAccess) return;
    mediation
      .list()
      .then((res) => setSessions(Array.isArray(res.data) ? res.data : []))
      .catch(() => setSessions([]))
      .finally(() => setLoading(false));
  }, [canAccess]);

  useEffect(() => {
    fetchSessions();
  }, [fetchSessions]);

  // Close Act Info or Delete confirmation on Escape
  useEffect(() => {
    if (!showActInfo && !confirmDelete) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (confirmDelete) setConfirmDelete(null);
        else if (showActInfo) setShowActInfo(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showActInfo, confirmDelete]);

  // AUTH-08: one-time guided walkthrough. Completed/dismissed once, it never returns.
  const dismissTour = useCallback(() => {
    try { window.localStorage.setItem("sutra:walkthrough-done", "1"); } catch {}
    setTourDismissed(true);
  }, []);
  const showTour = !tourSeen && !tourDismissed && sessions.length === 0;

  const handleSmartFill = async () => {
    if (!smartFillFiles.length) return;
    setSmartFilling(true);
    try {
      const res = await mediation.smartFill(smartFillFiles);
      const data = res.data;
      if (data.title) setNewTitle(data.title);
      if (data.party_a_name) setPartyA(data.party_a_name);
      if (data.party_b_name) setPartyB(data.party_b_name);
      setToast({ message: "Auto-filled from documents", type: "success" });
      setTimeout(() => setToast(null), 3000);
    } catch (err: unknown) {
      setToast({ message: err instanceof Error ? err.message : "Smart fill failed", type: "error" });
      setTimeout(() => setToast(null), 4000);
    } finally {
      setSmartFilling(false);
    }
  };

  const applySampleCaseFields = (sampleId: 1 | 2, sessionTitle: string, samplePartyA: string, samplePartyB: string) => {
    setSelectedSampleCase(sampleId);
    setNewTitle(sessionTitle);
    setPartyA(samplePartyA);
    setPartyB(samplePartyB);
  };

  const selectSampleCase = async (
    sampleId: 1 | 2,
    sessionTitle: string,
    samplePartyA: string,
    samplePartyB: string,
    partyAPdf: string,
    partyBPdf: string,
  ) => {
    applySampleCaseFields(sampleId, sessionTitle, samplePartyA, samplePartyB);
    setToast({ message: "Sample case fields filled", type: "success" });
    setTimeout(() => setToast(null), 2500);
    setSampleLoading(true);
    try {
      const documents = await Promise.all([
        { url: partyAPdf, party: "PARTY_A" as const },
        { url: partyBPdf, party: "PARTY_B" as const },
      ].map(async ({ url, party }) => {
        const response = await fetch(url);
        if (!response.ok) throw new Error("Unable to load sample documents");
        const blob = await response.blob();
        const filename = url.split("/").pop() || "sample-document.pdf";
        return { file: new File([blob], filename, { type: blob.type || "application/pdf" }), party };
      }));
      setSampleDocuments(documents);
    } catch (error: unknown) {
      setSampleDocuments([]);
      setToast({ message: error instanceof Error ? error.message : "Unable to load sample documents", type: "error" });
      setTimeout(() => setToast(null), 4000);
    } finally {
      setSampleLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!confirmDelete) return;
    const id = confirmDelete.id;
    setConfirmDelete(null);
    setDeletingId(id);
    try {
      await mediation.delete(id);
      setSessions((prev) => prev.filter((s) => s.id !== id));
      setToast({ message: "Session deleted successfully", type: "success" });
      setTimeout(() => setToast(null), 3000);
    } catch (err: unknown) {
      setToast({ message: err instanceof Error ? err.message : "Failed to delete session", type: "error" });
      setTimeout(() => setToast(null), 4000);
    } finally {
      setDeletingId(null);
    }
  };

  const filtered = sessions.filter((s) => {
    const q = search.toLowerCase();
    if (authLoading || !user || !canAccess) return null;

  return (
      !q ||
      s.title.toLowerCase().includes(q) ||
      s.party_a_name.toLowerCase().includes(q) ||
      s.party_b_name.toLowerCase().includes(q)
    );
  });

  const handleCreate = async () => {
    if (!newTitle.trim() || !partyA.trim() || !partyB.trim()) {
      setError("All fields are required");
      return;
    }
    setCreating(true);
    setError("");
    try {
      const res = await mediation.create({
        title: newTitle.trim(),
        party_a_name: partyA.trim(),
        party_b_name: partyB.trim(),
      });
      const newId = res.data?.id;
      // Upload smart fill documents to the new session
      if (newId && smartFillFiles.length > 0) {
        for (const file of smartFillFiles) {
          try {
            await mediation.uploadDocument(newId, file, "PARTY_A");
          } catch {}
        }
      }
      if (newId && sampleDocuments.length > 0) {
        for (const { file, party } of sampleDocuments) {
          try {
            await mediation.uploadDocument(newId, file, party);
          } catch {}
        }
      }
      setNewTitle("");
      setPartyA("");
      setPartyB("");
      setSmartFillFiles([]);
      setSampleDocuments([]);
      setSelectedSampleCase(null);
      setShowNew(false);
      fetchSessions();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to create session");
    } finally {
      setCreating(false);
    }
  };

  if (authLoading || !user || !canAccess) return null;

  return (
    <div className="h-dvh flex flex-col overflow-hidden">
      <TopBar />
      <div className="flex flex-1 min-h-0">
        <AppSidebar />
        <main id="main-content" tabIndex={-1} className="flex-1 min-w-0 overflow-y-auto">
          <div className="max-w-[1100px] mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-21">
        {/* Page header */}
        <div className="flex items-end justify-between gap-4 flex-wrap mb-6">
          <div>
            <p className="flex items-center gap-2 text-[14px] sm:text-[16px] text-sutra-ink-3">
              <span>Indian Mediation Act, 2023</span>
              <button
                type="button"
                onClick={() => setShowActInfo(true)}
                aria-label="About the Indian Mediation Act, 2023"
                title="About the Act"
                className="w-5 h-5 rounded-full border border-sutra-line-2 bg-white text-sutra-ink-3 grid place-items-center flex-none cursor-pointer transition-colors hover:text-navy hover:border-navy/40 hover:bg-tint"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="w-3.5 h-3.5"><circle cx="12" cy="12" r="10" /><path d="M12 16v-4" /><path d="M12 8h.01" /></svg>
              </button>
            </p>
          </div>
          <div className="flex items-center gap-2 flex-none">
            {showNew ? (
              <button
                onClick={() => { setShowNew(false); setShowSampleData(false); setExpandedSampleCase(null); setSelectedSampleCase(null); setSampleDocuments([]); }}
                className="inline-flex items-center gap-1.5 bg-white text-sutra-ink-2 border border-sutra-line rounded-xl text-[14px] sm:text-[16px] font-semibold px-3.5 sm:px-5 py-2.5 sm:py-3.5 min-h-[44px] sm:min-h-[52px] transition-colors hover:bg-tint hover:border-navy/30 cursor-pointer"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 sm:w-[18px] sm:h-[18px]"><path d="M15 18l-6-6 6-6" /></svg>
                <span>Back<span className="hidden sm:inline"> to Sessions</span></span>
              </button>
            ) : (
              <button
                onClick={() => setShowNew(true)}
                className="inline-flex items-center gap-2 bg-navy text-white border-0 rounded-xl text-[15px] sm:text-[17px] font-semibold px-4 sm:px-6 py-2.5 sm:py-3.5 min-h-[44px] sm:min-h-[52px] transition-colors hover:bg-navy-dark cursor-pointer"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="w-5 h-5 sm:w-[22px] sm:h-[22px]">
                  <path d="M12 5v14M5 12h14" />
                </svg>
                {/* Responsive label as one text node — see #1609 note in cases/page.tsx. */}
                <span>New<span className="hidden sm:inline"> Session</span></span>
              </button>
            )}
          </div>
        </div>

        {/* AUTH-08: one-time walkthrough (first-time practitioners, no sessions yet) */}
        {showTour && sessions.length === 0 && (
          <div className="bg-white border border-sutra-line border-t-[3px] border-t-navy rounded-2xl p-4 sm:p-6 mb-6">
            <div className="flex items-start justify-between gap-3 mb-3">
              <h2 className="text-[15px] sm:text-[17px] font-bold text-sutra-ink leading-snug">
                Welcome to Sutra Mediation: here&apos;s the quick path
              </h2>
              <button
                type="button"
                onClick={dismissTour}
                aria-label="Dismiss walkthrough"
                className="w-8 h-8 rounded-lg grid place-items-center text-sutra-ink-3 hover:bg-tint hover:text-navy transition-colors cursor-pointer flex-none"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="w-4 h-4"><path d="M18 6 6 18" /><path d="M6 6l12 12" /></svg>
              </button>
            </div>
            <ol className="flex flex-col sm:flex-row gap-3 sm:gap-4 mb-4">
              {[
                { n: "1", t: "Create a session", d: "Name the dispute and the two parties, or auto-fill from the sample cases below." },
                { n: "2", t: "Upload documents", d: "Add case files & evidence for Party A and Party B inside the session." },
                { n: "3", t: "Run analysis & settle", d: "The system compares both sides, then chat and draft settlement notes." },
              ].map((s) => (
                <li key={s.n} className="flex gap-2.5 sm:gap-3 flex-1 bg-[#FAFBFD] border border-sutra-line-2 rounded-xl p-3">
                  <span className="flex-none w-6 h-6 rounded-full bg-navy text-white grid place-items-center text-[12px] font-bold">{s.n}</span>
                  <span className="min-w-0">
                    <span className="block text-[13px] sm:text-[14px] font-semibold text-sutra-ink">{s.t}</span>
                    <span className="block text-[12px] text-sutra-ink-3 mt-0.5 leading-snug">{s.d}</span>
                  </span>
                </li>
              ))}
            </ol>
            <button
              type="button"
              onClick={dismissTour}
              className="inline-flex items-center justify-center gap-2 bg-navy text-white border-0 rounded-xl px-5 py-2.5 text-[13px] sm:text-[14px] font-semibold hover:bg-navy-dark transition-colors cursor-pointer"
            >
              Got it: let&apos;s start
            </button>
          </div>
        )}

        {/* New session form */}
        {showNew && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleCreate();
            }}
            className="bg-white border border-sutra-line rounded-2xl p-4 sm:p-6 mb-6"
          >
            <h3 className="text-[16px] sm:text-[17px] font-bold text-sutra-ink mb-1.5">Create New Session</h3>
            <p className="text-[12.5px] sm:text-[13px] text-sutra-ink-3 mb-4">
              Everything you enter here can be edited later from the session page, or expanded with more information at any time.
            </p>

            {/* Sample session presets & PDF bundles (collapsed by default) */}
            <div className="mb-4">
              <button
                type="button"
                onClick={() => setShowSampleData((open) => !open)}
                aria-expanded={showSampleData}
                className="inline-flex items-center gap-1.5 text-[13px] sm:text-[14px] font-semibold text-navy hover:underline cursor-pointer"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className={`w-4 h-4 transition-transform ${showSampleData ? "rotate-90" : ""}`}>
                  <path d="m9 18 6-6-6-6" />
                </svg>
                Confused? Need some sample data? Click here
              </button>

              {showSampleData && (
                <div className="mt-3 space-y-2" aria-label="Sample mediation cases">
                  {sampleLoading && <p className="text-[12px] text-sutra-ink-3">Loading sample documents</p>}
                  {!sampleLoading && sampleDocuments.length > 0 && <p className="text-[12px] text-green-700">2 sample documents are ready and will be uploaded with this session.</p>}
                  {[
                    {
                      id: 1 as const,
                      title: "Case 1: Construction Contract",
                      parties: "Shivalik Constructions (Party A) vs. Greenfield Developers (Party B)",
                      sessionTitle: "Construction Contract: Unpaid Certified Bills and Defective Works",
                      partyA: "M/s Shivalik Constructions Pvt. Ltd.",
                      partyB: "M/s Greenfield Developers Pvt. Ltd.",
                      partyAPdf: "/sample-documents/Mediation_Case1_PartyA_LegalNotice.pdf",
                      partyBPdf: "/sample-documents/Mediation_Case1_PartyB_ReplyNotice.pdf",
                    },
                    {
                      id: 2 as const,
                      title: "Case 2: Data Services Dispute",
                      parties: "Orion Analytics (Party A) vs. Vector Systems (Party B)",
                      sessionTitle: "Data Services Agreement: Unpaid Retainer and SLA Breach Counterclaim",
                      partyA: "M/s Orion Analytics Pvt. Ltd.",
                      partyB: "M/s Vector Systems Ltd.",
                      partyAPdf: "/sample-documents/Mediation_Case2_PartyA_LegalNotice.pdf",
                      partyBPdf: "/sample-documents/Mediation_Case2_PartyB_ReplyNotice.pdf",
                    },
                  ].map((sample) => (
                    <div
                      key={sample.id}
                      role="radio"
                      aria-checked={selectedSampleCase === sample.id}
                      tabIndex={0}
                      onClick={() => { void selectSampleCase(sample.id, sample.sessionTitle, sample.partyA, sample.partyB, sample.partyAPdf, sample.partyBPdf); }}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          void selectSampleCase(sample.id, sample.sessionTitle, sample.partyA, sample.partyB, sample.partyAPdf, sample.partyBPdf);
                        }
                      }}
                      className={`rounded-xl border bg-[#FAFBFD] overflow-hidden cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy/30 ${selectedSampleCase === sample.id ? "border-navy/50 bg-tint/30" : "border-sutra-line hover:border-navy/30"}`}
                    >
                      <div className="flex items-center gap-2 px-3.5 py-3">
                        <button
                          type="button"
                          onClick={(event) => { event.stopPropagation(); setExpandedSampleCase(expandedSampleCase === sample.id ? null : sample.id); }}
                          aria-label={`${expandedSampleCase === sample.id ? "Hide" : "Show"} details for ${sample.title}`}
                          className="w-7 h-7 rounded-md border border-sutra-line-2 bg-white text-sutra-ink-3 grid place-items-center hover:text-navy hover:border-navy/40 transition-colors cursor-pointer flex-none"
                        >
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="w-4 h-4"><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></svg>
                        </button>
                        <span className="min-w-0 flex-1 text-[13px] sm:text-[14px] font-semibold text-sutra-ink truncate">{sample.title}</span>
                        <button
                          type="button"
                          onClick={(event) => { event.stopPropagation(); void selectSampleCase(sample.id, sample.sessionTitle, sample.partyA, sample.partyB, sample.partyAPdf, sample.partyBPdf); }}
                          aria-label={`Use ${sample.title}`}
                          title={`Use ${sample.title}`}
                          className="w-7 h-7 rounded-full border-2 border-navy text-navy grid place-items-center hover:bg-navy hover:text-white transition-colors cursor-pointer flex-none"
                        >
                          {selectedSampleCase === sample.id && <span className="w-2 h-2 rounded-full bg-current" />}
                        </button>
                      </div>
                      {expandedSampleCase === sample.id && (
                        <div className="border-t border-sutra-line-2 px-3.5 py-3 text-[12px] text-sutra-ink-3">
                          <p>{sample.parties}</p>
                          <div className="flex flex-wrap gap-2 mt-2">
                            <a href={sample.partyAPdf} download className="text-navy font-semibold hover:underline cursor-pointer">Download Party A PDF</a>
                            <a href={sample.partyBPdf} download className="text-navy font-semibold hover:underline cursor-pointer">Download Party B PDF</a>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Smart Fill */}
            <div className="bg-[#FAFBFD] border border-sutra-line-2 rounded-xl p-4 mb-4">
              <div className="flex items-center justify-between gap-3 mb-2">
                <div className="flex items-center gap-2">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 text-navy">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                    <polyline points="14 2 14 8 20 8" />
                    <line x1="16" y1="13" x2="8" y2="13" />
                    <line x1="16" y1="17" x2="8" y2="17" />
                    <polyline points="10 9 9 9 8 9" />
                  </svg>
                  <span className="text-[13px] sm:text-[14px] font-semibold text-sutra-ink">Smart Fill from Documents</span>
                </div>
                {smartFillFiles.length > 0 && <span className="text-[12px] text-sutra-ink-3">{smartFillFiles.length} file{smartFillFiles.length !== 1 ? "s" : ""} selected</span>}
              </div>
              <p className="text-[12px] sm:text-[13px] text-sutra-ink-3 mb-3">Upload case documents and let the system extract party names and dispute details automatically.</p>
              <div className="flex items-center gap-2">
                <input ref={smartFillRef} type="file" multiple accept=".pdf,.doc,.docx,image/*" className="hidden" onChange={e => { if (e.target.files?.length) setSmartFillFiles(Array.from(e.target.files)); e.target.value = ""; }} />
                <button type="button" onClick={() => smartFillRef.current?.click()} className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-navy bg-white border border-sutra-line rounded-lg px-3 py-1.5 hover:bg-tint hover:border-navy/30 transition-colors">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="w-3.5 h-3.5"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="17 8 12 3 7 8" /><line x1="12" y1="3" x2="12" y2="15" /></svg>
                  Choose Files
                </button>
                {smartFillFiles.length > 0 && (
                  <button type="button" onClick={handleSmartFill} disabled={smartFilling} className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-white bg-navy border-0 rounded-lg px-3 py-1.5 hover:bg-navy-dark transition-colors disabled:opacity-50">
                    {smartFilling ? (<><svg className="w-3.5 h-3.5 animate-spin" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" strokeDasharray="32" strokeLinecap="round" className="opacity-25" /><circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" strokeDasharray="32" strokeDashoffset="24" strokeLinecap="round" /></svg>Analyzing</>) : (<>Auto-fill</>) }
                  </button>
                )}
                {smartFillFiles.length > 0 && <button type="button" onClick={() => setSmartFillFiles([])} className="text-[12px] text-sutra-ink-3 hover:text-red-600 transition-colors">Clear</button>}
              </div>
              {sampleDocuments.length > 0 && (
                <div className="mt-3 rounded-lg border border-green-200 bg-green-50 px-3 py-2.5" aria-live="polite">
                  <p className="text-[12px] font-semibold text-green-800">Sample documents ready to upload with this session</p>
                  <ul className="mt-1 space-y-0.5 text-[11px] text-green-700">
                    {sampleDocuments.map(({ file, party }) => <li key={file.name}>{party === "PARTY_A" ? "Party A" : "Party B"}: {file.name}</li>)}
                  </ul>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 mb-4">
              <Input
                label="Session Title"
                name="title"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g. Property Dispute - Sharma vs. Verma"
                required
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="Party A"
                  name="partyA"
                  value={partyA}
                  onChange={(e) => setPartyA(e.target.value)}
                  placeholder="Applicant / Complainant"
                  required
                />
                <Input
                  label="Party B"
                  name="partyB"
                  value={partyB}
                  onChange={(e) => setPartyB(e.target.value)}
                  placeholder="Respondent / Accused"
                  required
                />
              </div>
            </div>
            {error && <p className="text-[13px] text-red-700 mb-3">{error}</p>}
            <div className="flex gap-3">
              <Button type="submit" loading={creating} disabled={sampleLoading}>
                {creating ? "Creating" : "Create Session"}
              </Button>
              <button
                type="button"
                onClick={() => { setShowNew(false); setShowSampleData(false); setExpandedSampleCase(null); setSelectedSampleCase(null); setSampleDocuments([]); }}
                className="inline-flex items-center justify-center rounded-lg border border-sutra-line bg-white px-5 h-11 text-[14px] sm:text-[15px] font-semibold text-sutra-ink-2 hover:bg-tint transition-colors"
              >
                Cancel
              </button>
            </div>
          </form>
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
              placeholder="Search sessions"
              className="border-0 bg-transparent outline-none focus:outline-none focus-visible:outline-none focus-visible:ring-0 w-full font-[inherit] text-[15px] sm:text-[17px] text-sutra-ink placeholder:text-sutra-ink-3"
            />
          </label>
          <p className="text-left text-[12px] sm:text-[13px] text-sutra-ink-3">
            You have created <b className="text-sutra-ink font-semibold">{sessions.length}</b> session{sessions.length !== 1 ? "s" : ""} till now.
          </p>
        </div>

        {/* Sessions list */}
        <div className="flex flex-col gap-3 sm:gap-4">
          {loading ? (
            <div className="space-y-3 sm:space-y-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="bg-white border border-sutra-line rounded-2xl p-4 sm:p-6">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="h-6 w-24 bg-sutra-line-2 rounded animate-pulse" />
                    <div className="h-6 w-20 bg-sutra-line-2 rounded-full animate-pulse" />
                  </div>
                  <div className="h-7 w-64 bg-sutra-line-2 rounded animate-pulse mb-3" />
                  <div className="h-4 w-48 bg-sutra-line-2 rounded animate-pulse" />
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
              <p className="text-[16px] sm:text-[17px] font-semibold text-sutra-ink mb-1">No sessions found</p>
              <p className="text-[14px] sm:text-[15px] text-sutra-ink-3">
                {search ? "Try a different search term" : "No sessions yet. Click \"New Session\" to create your first one."}
              </p>
              {!search && (
                <button
                  type="button"
                  onClick={() => setShowNew(true)}
                  className="mt-3 inline-flex items-center gap-1.5 text-[13px] font-semibold text-navy hover:underline cursor-pointer"
                >
                  Confused? Need some sample data? Click here
                </button>
              )}
            </div>
          ) : (
            <>
              {/* Mobile card layout (<640px) */}
              <div className="sm:hidden space-y-3">
                {filtered.map((s) => (
                  <div key={s.id} className="bg-white border border-sutra-line rounded-2xl p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12px] font-bold text-navy bg-tint border border-tint-2 px-2 py-0.5 rounded-md">
                        MED-{String(s.id).padStart(4, "0")}
                      </span>
                      <StatusBadge session={s} />
                    </div>
                    <div className="min-w-0">
                      <Link href={`/mediation/${s.id}`} className="text-[14.5px] font-semibold text-sutra-ink hover:text-navy no-underline truncate block">
                        {s.title}
                      </Link>
                      <p className="text-[12.5px] text-sutra-ink-2 truncate mt-0.5">{s.party_a_name} vs {s.party_b_name}</p>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-sutra-line/70">
                      <span className="text-[12px] text-sutra-ink-3">
                        {s.documents?.length ?? 0} doc{(s.documents?.length ?? 0) === 1 ? "" : "s"} ·{" "}
                        {new Date(s.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                      </span>
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={() => setConfirmDelete({ id: s.id, title: s.title })}
                          disabled={deletingId === s.id}
                          type="button"
                          title="Delete session"
                          aria-label={`Delete session ${s.title}`}
                          className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-transparent text-sutra-ink-3 cursor-pointer transition-colors hover:text-red-600 hover:bg-red-50 disabled:opacity-40"
                        >
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" className="w-4 h-4">
                            <path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
                            <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                          </svg>
                        </button>
                        <Link
                          href={`/mediation/${s.id}`}
                          className="inline-flex items-center gap-1 bg-white text-navy border border-navy rounded-lg text-[13px] font-semibold px-3 py-1.5 transition-colors hover:bg-navy hover:text-white no-underline"
                        >
                          Open
                        </Link>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="hidden sm:block bg-white border border-sutra-line rounded-2xl overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-sutra-line bg-[#F9FAFC] text-[12px] font-bold text-sutra-ink-3 uppercase tracking-wider">
                      <th className="py-3 px-2.5 xl:px-3">ID</th>
                      <th className="py-3 px-2.5 xl:px-3">Session</th>
                      <th className="py-3 px-2.5 xl:px-3 hidden lg:table-cell">Parties</th>
                      <th className="py-3 px-2.5 xl:px-3 hidden xl:table-cell">Docs</th>
                      <th className="py-3 px-2.5 xl:px-3">Status</th>
                      <th className="py-3 px-2.5 xl:px-3">Date</th>
                      <th className="py-3 px-2.5 xl:px-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-sutra-line/70">
                    {filtered.map((s) => (
                      <tr key={s.id} className="hover:bg-[#F9FAFC] transition-colors">
                        <td className="py-3 px-2.5 xl:px-3 whitespace-nowrap">
                          <span className="text-[12px] font-bold text-navy bg-tint border border-tint-2 px-2 py-0.5 rounded-md">
                            MED-{String(s.id).padStart(4, "0")}
                          </span>
                        </td>
                        <td className="py-3 px-2.5 xl:px-3 max-w-[170px] xl:max-w-[230px]">
                          <Link
                            href={`/mediation/${s.id}`}
                            className="text-[14px] font-semibold text-sutra-ink hover:text-navy no-underline truncate block"
                            title={s.title}
                          >
                            {s.title}
                          </Link>
                        </td>
                        <td className="py-3 px-2.5 xl:px-3 max-w-[160px] xl:max-w-[210px] hidden lg:table-cell">
                          <span className="text-[13px] text-sutra-ink-2 truncate block" title={`${s.party_a_name} vs ${s.party_b_name}`}>
                            {s.party_a_name} vs {s.party_b_name}
                          </span>
                        </td>
                        <td className="py-3 px-2.5 xl:px-3 text-[13px] text-sutra-ink-2 whitespace-nowrap hidden xl:table-cell">
                          {s.documents?.length ?? 0}
                        </td>
                        <td className="py-3 px-2.5 xl:px-3 whitespace-nowrap">
                          <StatusBadge session={s} />
                        </td>
                        <td className="py-3 px-2.5 xl:px-3 text-[13px] text-sutra-ink-3 whitespace-nowrap">
                          {new Date(s.created_at).toLocaleDateString("en-IN", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}
                        </td>
                        <td className="py-3 px-2.5 xl:px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            onClick={() => setConfirmDelete({ id: s.id, title: s.title })}
                            disabled={deletingId === s.id}
                            type="button"
                            title="Delete session"
                            aria-label={`Delete session ${s.title}`}
                            className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-transparent text-sutra-ink-3 cursor-pointer transition-colors hover:text-red-600 hover:bg-red-50 disabled:opacity-40"
                          >
                            {deletingId === s.id ? (
                              <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" strokeDasharray="32" strokeLinecap="round" className="opacity-25" /><circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" strokeDasharray="32" strokeDashoffset="24" strokeLinecap="round" /></svg>
                            ) : (
                              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" className="w-4 h-4">
                                <path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
                                <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                              </svg>
                            )}
                          </button>
                          <Link
                            href={`/mediation/${s.id}`}
                            className="inline-flex items-center gap-1 bg-white text-navy border border-navy rounded-lg text-[13px] font-semibold px-3 py-1.5 transition-colors hover:bg-navy hover:text-white no-underline"
                          >
                            Open
                          </Link>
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
          </div>
        </main>
      </div>

      {/* Act Info Modal (PANEL-03) */}
      {showActInfo && (
        <div className="fixed inset-0 z-[60] bg-black/50 flex items-center justify-center p-4" onClick={() => setShowActInfo(false)} role="dialog" aria-modal="true" aria-labelledby="act-info-title">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-[440px] p-5 sm:p-6 animate-in" onClick={e => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-3 mb-3">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-full bg-tint text-navy grid place-items-center flex-none border border-tint-2">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="w-[18px] h-[18px]"><path d="M16 3l5 5-5 5" /><path d="M21 8H9" /><path d="M8 21l-5-5 5-5" /><path d="M3 16h12" /></svg>
                </span>
                <h3 id="act-info-title" className="text-[16px] sm:text-[17px] font-bold text-sutra-ink leading-tight">Indian Mediation Act, 2023</h3>
              </div>
              <button type="button" onClick={() => setShowActInfo(false)} aria-label="Close" className="w-8 h-8 rounded-lg grid place-items-center text-sutra-ink-3 hover:bg-tint hover:text-navy transition-colors cursor-pointer">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="w-4 h-4"><path d="M18 6 6 18" /><path d="M6 6l12 12" /></svg>
              </button>
            </div>
            <div className="space-y-3 text-[13.5px] sm:text-[14px] leading-relaxed text-sutra-ink-2">
              <p>
                The Mediation Act, 2023 establishes the legal framework for mediation in India, covering pre-litigation mediation, institutional mediation, and enforceability of mediated settlement agreements.
              </p>
              <p>
                Sutra runs structured mediation sessions under this framework: each session records the parties, the dispute, uploaded case documents, a comparative analysis, and any settlement agreement reached.
              </p>
              <p className="text-[12.5px] text-sutra-ink-3">
                This panel reflects the Act&apos;s emphasis on confidentiality and party autonomy: nothing you enter here is shared outside your workspace.
              </p>
            </div>
            <button type="button" onClick={() => setShowActInfo(false)} className="mt-5 w-full inline-flex items-center justify-center rounded-xl bg-navy text-white border-0 px-4 py-2.5 text-[14px] sm:text-[15px] font-semibold hover:bg-navy-dark transition-colors cursor-pointer">Got it</button>
          </div>
        </div>
      )}

      {/* Confirm Delete Modal */}
      {confirmDelete && (
        <div className="fixed inset-0 z-[60] bg-black/50 flex items-center justify-center p-4" onClick={() => setConfirmDelete(null)} role="dialog" aria-modal="true" aria-label="Delete Session">
          <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-[380px] p-5 sm:p-6 animate-in" onClick={e => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setConfirmDelete(null)}
              aria-label="Close dialog"
              className="absolute top-3.5 right-3.5 w-8 h-8 rounded-lg grid place-items-center text-sutra-ink-3 hover:bg-tint hover:text-navy transition-colors cursor-pointer"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="w-4 h-4"><path d="M18 6 6 18" /><path d="M6 6l12 12" /></svg>
            </button>
            <div className="w-12 h-12 rounded-full bg-red-50 border border-red-200 grid place-items-center mx-auto mb-4">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="w-5 h-5 text-red-600">
                <path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
                <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
              </svg>
            </div>
            <h3 className="text-[17px] sm:text-[18px] font-bold text-sutra-ink text-center mb-4">Delete Session</h3>
            <div className="text-left mb-5">
              <p className="text-[14px] sm:text-[15px] text-sutra-ink-3">Are you sure you want to delete?</p>
              <p className="mt-0.5 text-[15px] sm:text-[16px] font-bold text-sutra-ink truncate" title={confirmDelete.title}>
                {confirmDelete.title}
              </p>
              <p className="mt-2 text-[13px] text-sutra-ink-3">This action cannot be undone.</p>
            </div>
            <div className="flex gap-3">
              <button type="button" onClick={() => setConfirmDelete(null)} className="flex-1 inline-flex items-center justify-center rounded-xl border border-sutra-line bg-white px-4 py-2.5 text-[14px] sm:text-[15px] font-semibold text-sutra-ink-2 hover:bg-tint transition-colors cursor-pointer">
                Cancel
              </button>
              <button type="button" onClick={handleDelete} className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 text-white border-0 px-4 py-2.5 text-[14px] sm:text-[15px] font-semibold hover:bg-red-700 transition-colors cursor-pointer">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="w-4 h-4">
                  <path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
                  <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                </svg>
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[70] w-[calc(100vw-32px)] sm:w-auto max-w-[540px] px-2 animate-in">
          <div className={`flex items-start sm:items-center gap-2.5 px-4 sm:px-5 py-3 rounded-xl shadow-lg border ${toast.type === "error" ? "bg-red-50 border-red-200 text-red-700" : "bg-green-50 border-green-200 text-green-700"}`}>
            {toast.type === "error" ? (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="w-4 h-4 flex-none mt-0.5 sm:mt-0">
                <circle cx="12" cy="12" r="10" /><line x1="15" y1="9" x2="9" y2="15" /><line x1="9" y1="9" x2="15" y2="15" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="w-4 h-4 flex-none mt-0.5 sm:mt-0">
                <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" /><polyline points="22 4 12 14.01 9 11.01" />
              </svg>
            )}
            <span className="text-[13px] sm:text-[14px] font-semibold leading-snug break-words flex-1 min-w-0">{toast.message}</span>
          </div>
        </div>
      )}
    </div>
  );
}

function StatusBadge({ session }: { session: MaybeSession }) {
  const st = getSessionStage(session);
  const tone =
    st.tone === "green"
      ? "bg-green-bg text-green-ink"
      : st.tone === "slate"
        ? "bg-sutra-line-2 text-sutra-ink-2"
        : st.tone === "navy"
          ? "bg-tint text-navy"
          : "bg-amber-bg text-amber-ink";
  const dot =
    st.tone === "green"
      ? "bg-green-dot"
      : st.tone === "slate"
        ? "bg-sutra-ink-3"
        : st.tone === "navy"
          ? "bg-navy"
          : "bg-amber-dot";

  return (
    <span className={`inline-flex items-center gap-1.5 sm:gap-2.5 text-[12px] sm:text-[15px] font-semibold px-2.5 sm:px-4 py-1 sm:py-1.5 rounded-full ${tone}`}>
      <span className={`w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full flex-none ${dot}`} />
      {st.label}
    </span>
  );
}
