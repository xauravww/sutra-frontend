"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import AppShell from "@/components/AppShell";
import CustomPdfViewer from "@/components/CustomPdfViewer";
import { useAuth } from "@/lib/auth-context";
import { library } from "@/lib/library";
import { ApiError } from "@/lib/api";
import { useNotify } from "@/components/ui/Notify";
import { corpusService, CORPUS_SORT_OPTIONS, CORPUS_COURT_TYPE_LABELS, MONTH_LABELS, type CorpusDocument, type CorpusCourtType, type CorpusFacets, type CorpusListParams, type CorpusSortField } from "@/lib/corpus";
import { Spinner } from "@/components/ui/Button";
import { SearchInput, FilterSelect, EmptyState, ErrorState } from "@/components/admin/ui";

const PAGE_SIZE = 30;
const ALLOWED_ROLES = ["judiciary", "legal_practitioner", "admin", "owner"];

const BARE_ACT_CATEGORIES = [
  { value: "criminal", label: "Criminal Law & Police" },
  { value: "civil", label: "Civil, Property & Contracts" },
  { value: "family", label: "Family & Personal Law" },
  { value: "constitutional", label: "Election & Constitutional" },
  { value: "corporate", label: "Tax, Banking & Corporate" },
  { value: "ip_tech", label: "IP & Technology" },
  { value: "labour_env", label: "Labour, Environment & Energy" },
];

const BOOK_TYPES = [
  { value: "Book", label: "Book" },
  { value: "Commentary", label: "Commentary" },
  { value: "Reference Book", label: "Reference Book" },
  { value: "Textbook", label: "Textbook" },
];

const STATUTE_SORT_OPTIONS = [
  { value: "title:asc", label: "Title (A→Z ↑)" },
  { value: "title:desc", label: "Title (Z→A ↓)" },
  { value: "year:desc", label: "Act Year (Newest ↓)" },
  { value: "year:asc", label: "Act Year (Oldest ↑)" },
  { value: "updated_at:desc", label: "Recently Added (↓)" },
];

/**
 * Pull the case identifier out of a corpus citation like
 * `1013622_HBHC010235882023_1_2025-10-16_d39813d9d7c9` →
 * `{ code: "HBHC", caseNo: "0102358" }`.
 */
function decodeCaseId(citation: string): { code: string; caseNo: string } | null {
  const m = citation.match(/_([A-Za-z]+)(\d+)/);
  if (!m) return null;
  const digits = m[2];
  const caseNo = digits.length > 4 ? digits.slice(0, -4) : digits;
  return { code: m[1], caseNo };
}

function courtTypeLabel(t?: string | null): string {
  if (!t) return "";
  return CORPUS_COURT_TYPE_LABELS[t as CorpusCourtType] ?? t;
}

const fmtDecisionDate = (iso?: string | null): string =>
  iso ? new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "";

export default function LibraryPage() {
  const router = useRouter();
  const { user } = useAuth();

  const [items, setItems] = useState<CorpusDocument[]>([]);
  const [total, setTotal] = useState(0);
  const [initialLoading, setInitialLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState("");

  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [loadedSearch, setLoadedSearch] = useState("");
  const [docKind, setDocKind] = useState<"all" | "bare_act" | "book" | "judgment">("all");
  const [bareActCategory, setBareActCategory] = useState("");
  const [kindCounts, setKindCounts] = useState<{ all: number; bare_act: number; book: number; judgment: number } | null>(null);
  const [facets, setFacets] = useState<CorpusFacets | null>(null);
  const [courtType, setCourtType] = useState("");
  const [court, setCourt] = useState("");
  const [caseType, setCaseType] = useState("");
  const [stateFilter, setStateFilter] = useState("");
  const [judge, setJudge] = useState("");
  const [year, setYear] = useState("");
  const [benchType, setBenchType] = useState("");
  const [bench, setBench] = useState("");
  const [month, setMonth] = useState("");
  const [sortBy, setSortBy] = useState<CorpusSortField>("updated_at");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  const [opening, setOpening] = useState<number | null>(null);
  const [viewingPdf, setViewingPdf] = useState<{ title: string; url: string } | null>(null);
  const [quota, setQuota] = useState<{ used: number; limit: number; remaining: number } | null>(null);
  const { toast } = useNotify();

  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const busyRef = useRef(false);
  const requestIdRef = useRef(0);

  const canAccess = !!user && ALLOWED_ROLES.includes(user.role);

  useEffect(() => {
    if (user && !canAccess) {
      router.replace(user.role === "owner" || user.role === "admin" ? "/admin" : "/workspace");
    }
  }, [user, canAccess, router]);

  // Today's download quota + tab counts.
  useEffect(() => {
    if (!canAccess) return;
    let cancelled = false;
    library.quota().then((q) => { if (!cancelled) setQuota(q); }).catch(() => {});
    library.counts().then((c) => { if (!cancelled) setKindCounts(c); }).catch(() => {});
    return () => { cancelled = true; };
  }, [canAccess]);

  // Filter/sort vocabulary from the published corpus itself.
  useEffect(() => {
    if (!canAccess) return;
    let cancelled = false;
    corpusService.getFacets().then((f) => { if (!cancelled) setFacets(f); }).catch(() => { if (!cancelled) setFacets(null); });
    return () => { cancelled = true; };
  }, [canAccess]);

  const runQuery = useCallback(async (opts: { offset: number; append: boolean }) => {
    if (opts.append && busyRef.current) return;
    const reqId = ++requestIdRef.current;
    busyRef.current = true;
    const params: Partial<CorpusListParams> = {
      search: appliedSearch || undefined,
      doc_kind: docKind !== "all" ? docKind : undefined,
      category: docKind === "bare_act" && bareActCategory ? bareActCategory : undefined,
      court: court || undefined,
      court_type: courtType || undefined,
      case_type: caseType || undefined,
      state: stateFilter || undefined,
      judge: judge || undefined,
      year: year ? Number(year) : undefined,
      bench: bench || undefined,
      bench_type: benchType || undefined,
      month: month ? Number(month) : undefined,
      sort_by: sortBy,
      sort_dir: sortDir,
      limit: PAGE_SIZE,
      offset: opts.offset,
    };
    try {
      const res = await library.listDocuments(params);
      if (reqId !== requestIdRef.current) return;
      setTotal(res.total);
      setLoadedSearch(appliedSearch);
      setItems((prev) => (opts.append ? [...prev, ...res.items] : res.items));
      setLoadError("");
    } catch (e) {
      if (reqId !== requestIdRef.current) return;
      setLoadError(e instanceof Error ? e.message : "Failed to load documents");
      if (!opts.append) setItems([]);
    } finally {
      if (reqId === requestIdRef.current) {
        busyRef.current = false;
        setInitialLoading(false);
        setLoadingMore(false);
      }
    }
    }, [appliedSearch, docKind, bareActCategory, court, courtType, caseType, stateFilter, judge, year, benchType, bench, month, sortBy, sortDir]);

  // First page — re-runs whenever the toolbar state changes (resets the list).
  useEffect(() => {
    if (!canAccess) return;
    setInitialLoading(true);
    setItems([]);
    setTotal(0);
    runQuery({ offset: 0, append: false });
  }, [runQuery, canAccess]);

  // Debounce the search box.
  useEffect(() => {
    const t = setTimeout(() => setAppliedSearch(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  // Infinite scroll.
  useEffect(() => {
    if (!canAccess || initialLoading) return;
    if (items.length >= total) return;
    const sentinel = sentinelRef.current;
    if (!sentinel) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && !busyRef.current && items.length < total) {
          setLoadingMore(true);
          runQuery({ offset: items.length, append: true });
        }
      },
      { rootMargin: "400px 0px" }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [canAccess, initialLoading, items.length, total, runQuery]);

  const openDocument = useCallback(async (doc: CorpusDocument) => {
    if (opening) return;
    if (!doc.pdf_url) {
      toast("This document has no PDF attached.", "info");
      return;
    }
    setOpening(doc.id);
    try {
      const { url, quota } = await library.sign(doc.pdf_url);
      setQuota(quota);
      setViewingPdf({ title: doc.title, url });
    } catch (e) {
      if (e instanceof ApiError && e.status === 429) {
        toast(e.message, "error");
        library.quota().then(setQuota).catch(() => {});
      } else {
        toast(e instanceof Error ? e.message : "Failed to open document.", "error");
      }
    } finally {
      setOpening(null);
    }
  }, [opening, toast]);

  const toOptions = (values: string[] | undefined) =>
    (values ?? []).map((v) => ({
      value: v,
      label: v.includes("_")
        ? v.split("_").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ")
        : v,
    }));

  const years: string[] = [];
  if (facets?.year_min != null && facets.year_max != null && facets.year_max > facets.year_min) {
    for (let y = facets.year_max; y >= facets.year_min; y -= 1) years.push(String(y));
  }

  const filterCount = [
    bareActCategory,
    courtType,
    court,
    caseType,
    stateFilter,
    judge,
    year,
    benchType,
    bench,
    month,
  ].filter(Boolean).length;

  const clearFilters = () => {
    setBareActCategory("");
    setCourtType("");
    setCourt("");
    setCaseType("");
    setStateFilter("");
    setJudge("");
    setYear("");
    setBenchType("");
    setBench("");
    setMonth("");
  };

  const pickSort = (value: string) => {
    const option = CORPUS_SORT_OPTIONS.find((o) => o.value === value);
    setSortBy((option?.value as CorpusSortField) ?? "updated_at");
    setSortDir(option?.defaultDir ?? "desc");
  };

  if (!user) {
    return (
      <div className="min-h-dvh bg-sutra-bg grid place-items-center">
        <Spinner className="w-6 h-6 text-navy" />
      </div>
    );
  }

  if (!canAccess) {
    return <div className="min-h-dvh bg-sutra-bg" />;
  }

  return (
    <AppShell>
      <main className="max-w-[940px] mx-auto px-4 sm:px-6 py-2 sm:py-4">
        {viewingPdf ? (
          <div className="flex flex-col h-[calc(100dvh-110px)]">
            <div className="flex items-center justify-between gap-3 mb-3">
              <button
                type="button"
                onClick={() => setViewingPdf(null)}
                className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-navy hover:underline cursor-pointer"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
                  <path d="M15 18l-6-6 6-6" />
                </svg>
                Back to Library
              </button>
              <span className="text-[13.5px] font-semibold text-sutra-ink truncate flex-1 text-center">
                {viewingPdf.title}
              </span>
              <a
                href={viewingPdf.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[12.5px] font-semibold text-sutra-ink-2 hover:text-navy no-underline flex-none"
              >
                Open in new tab ↗
              </a>
            </div>
            <div className="flex-1 min-h-0 rounded-2xl border border-sutra-line overflow-hidden bg-white">
              <CustomPdfViewer url={viewingPdf.url} title={viewingPdf.title} />
            </div>
          </div>
        ) : (
          <>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-[22px] sm:text-[26px] font-bold tracking-tight text-sutra-ink leading-tight">Libraries</h1>
            <p className="text-[13px] text-sutra-ink-3 mt-0.5">
              Case-law corpus documents: search, filter and sort, then open the document.
            </p>
          </div>
          {quota && (
            <div
              className="inline-flex items-center gap-1.5 rounded-full border border-sutra-line bg-white px-3 py-1 text-[12px] text-sutra-ink-2"
              title="Each generated download link stays valid for 1 hour from creation. Reusing a saved link within that window does not consume extra daily quota."
            >
              <span>Downloads left today: <b className="text-navy">{quota.remaining}</b> / {quota.limit}</span>
              <span className="text-sutra-ink-3 cursor-help" aria-label="Download link info">ⓘ</span>
            </div>
          )}
        </div>

        <section className="bg-white border border-sutra-line rounded-2xl p-4 sm:p-5">
          <div className="flex flex-wrap items-center gap-1.5 mb-3" role="tablist" aria-label="Document category">
            {(
              [
                { value: "all", label: "All", count: kindCounts?.all },
                { value: "bare_act", label: "Bare Acts", count: kindCounts?.bare_act },
                { value: "book", label: "Books & Reference", count: kindCounts?.book },
                { value: "judgment", label: "Court Judgments", count: kindCounts?.judgment },
              ] as const
            ).map((tab) => {
              const active = docKind === tab.value;
              return (
                <button
                  key={tab.value}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setDocKind(tab.value);
                    setBareActCategory("");
                    setCaseType("");
                    setYear("");
                    setMonth("");
                    if (tab.value === "bare_act" || tab.value === "book") {
                      setCourtType("");
                      setCourt("");
                      setStateFilter("");
                      setJudge("");
                      setBenchType("");
                      setBench("");
                      setSortBy("title");
                      setSortDir("asc");
                    } else {
                      setSortBy("updated_at");
                      setSortDir("desc");
                    }
                  }}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[13px] font-semibold border transition-colors cursor-pointer ${
                    active
                      ? "bg-navy text-white border-navy"
                      : "bg-sutra-bg/60 text-sutra-ink-2 border-sutra-line hover:text-navy hover:border-navy/40"
                  }`}
                >
                  <span>{tab.label}</span>
                  {typeof tab.count === "number" && (
                    <span className={`text-[11px] font-medium ${active ? "text-white/80" : "text-sutra-ink-3"}`}>
                      ({tab.count.toLocaleString("en-IN")})
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <div className="mb-3">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder={
                docKind === "bare_act"
                  ? "Search Bare Acts (e.g. IPC, BNSS, Hindu Marriage Act)..."
                  : docKind === "book"
                  ? "Search Books & Commentaries (e.g. Constitution of India)..."
                  : "Search citation, title or parties..."
              }
              className="w-full"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2.5 mb-4">
            <FilterSelect
              value={`${sortBy}:${sortDir}`}
              onChange={(v) => {
                if (!v) return;
                const [by, dir] = v.split(":");
                pickSort(by);
                setSortDir(dir === "asc" ? "asc" : "desc");
              }}
              options={
                docKind === "bare_act" || docKind === "book"
                  ? STATUTE_SORT_OPTIONS
                  : CORPUS_SORT_OPTIONS.flatMap((o) => [
                      { value: `${o.value}:desc`, label: `${o.label} (Z→A ↓)` },
                      { value: `${o.value}:asc`, label: `${o.label} (A→Z ↑)` },
                    ])
              }
            />
            {docKind === "bare_act" && (
              <FilterSelect
                value={bareActCategory}
                onChange={setBareActCategory}
                options={BARE_ACT_CATEGORIES}
                allLabel="All Subjects"
              />
            )}
            {docKind === "book" && (
              <FilterSelect
                value={caseType}
                onChange={setCaseType}
                options={BOOK_TYPES}
                allLabel="All Book Types"
              />
            )}
            {docKind === "judgment" && (facets?.court_types?.length ?? 0) > 0 && (
              <FilterSelect value={courtType} onChange={setCourtType} options={toOptions(facets?.court_types)} allLabel="Court Level" />
            )}
            {docKind === "judgment" && (facets?.courts?.length ?? 0) > 0 && (
              <FilterSelect value={court} onChange={setCourt} options={toOptions(facets?.courts)} allLabel="Specific Court" />
            )}
            {(docKind === "all" || docKind === "judgment") && (facets?.case_types?.length ?? 0) > 0 && (
              <FilterSelect
                value={caseType}
                onChange={setCaseType}
                options={toOptions(
                  docKind === "judgment"
                    ? (facets?.case_types ?? []).filter(
                        (ct) => !["Bare Act", "Book", "Commentary", "Reference Book", "Textbook"].includes(ct)
                      )
                    : facets?.case_types
                )}
                allLabel="Case Type"
              />
            )}
            {docKind === "judgment" && (facets?.states?.length ?? 0) > 0 && (
              <FilterSelect value={stateFilter} onChange={setStateFilter} options={toOptions(facets?.states)} allLabel="State" />
            )}
            {docKind === "judgment" && (facets?.judges?.length ?? 0) > 0 && (
              <FilterSelect value={judge} onChange={setJudge} options={toOptions(facets?.judges)} allLabel="Judge" />
            )}
            {years.length > 0 && (
              <FilterSelect value={year} onChange={setYear} options={years.map((y) => ({ value: y, label: y }))} allLabel="Year" />
            )}
            {docKind === "judgment" && year && (
              <FilterSelect value={month} onChange={setMonth} options={MONTH_LABELS.map((label, i) => ({ value: String(i + 1), label }))} allLabel="Month" />
            )}
            {docKind === "judgment" && (facets?.bench_types?.length ?? 0) > 0 && (
              <FilterSelect value={benchType} onChange={setBenchType} options={toOptions(facets?.bench_types)} allLabel="Bench Size" />
            )}
            {docKind === "judgment" && (facets?.benches?.length ?? 0) > 0 && (
              <FilterSelect value={bench} onChange={setBench} options={toOptions(facets?.benches)} allLabel="All benches" />
            )}
            {filterCount > 0 && (
              <button
                onClick={clearFilters}
                className="h-[42px] px-3 rounded-xl border border-sutra-line bg-white text-sutra-ink-2 text-[13px] font-semibold hover:border-navy/40 hover:text-navy transition-colors"
              >
                Clear {filterCount} filter{filterCount === 1 ? "" : "s"}
              </button>
            )}
          </div>

          {initialLoading ? (
            <div className="py-10 grid place-items-center"><Spinner className="w-6 h-6 text-navy" /></div>
          ) : loadError && items.length === 0 ? (
            <ErrorState title="Couldn't load documents" message={loadError} />
          ) : items.length === 0 ? (
            <EmptyState
              title="We're updating our knowledge base"
              description="This topic isn't in our published library yet. We're actively adding new precedents and resources, try adjusting your search or check back soon."
            />
          ) : (
            <>
              <p className="text-[12px] text-sutra-ink-3 mb-3">
                {total.toLocaleString("en-IN")} document{total === 1 ? "" : "s"}
                {loadedSearch ? ` matching “${loadedSearch}”` : ""}
                {filterCount > 0 ? ` · ${filterCount} filter${filterCount === 1 ? "" : "s"}` : ""}
              </p>
              <div className="divide-y divide-sutra-line-2">
                {items.map((doc) => {
                  const dec = decodeCaseId(doc.citation);
                  const primary = doc.court || (dec ? `Case ${dec.caseNo}` : doc.title);
                  const meta = [
                    dec?.caseNo ? `Case No. ${dec.caseNo}` : "",
                    doc.court_type ? courtTypeLabel(doc.court_type) : "",
                    doc.year ? String(doc.year) : "",
                    fmtDecisionDate(doc.decision_date),
                    doc.state ? doc.state.replace(/_/g, " ") : "",
                  ].filter(Boolean).join(" · ");
                  return (
                    <div key={doc.id} className="py-3">
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-[14px] font-semibold text-sutra-ink truncate">{primary}</p>
                          <p className="text-[12px] text-sutra-ink-3 mt-0.5 truncate">{meta || "Case-law document"}</p>
                          {(doc.parties || doc.judges || doc.outcome) && (
                            <p className="text-[12.5px] text-sutra-ink-2 mt-0.5 line-clamp-2">
                              {[doc.parties, doc.judges].filter(Boolean).join(" — ")}
                              {doc.outcome ? ` · ${doc.outcome}` : ""}
                            </p>
                          )}
                          <p className="font-mono text-[11px] text-sutra-ink-3 mt-0.5 truncate">{doc.citation}</p>
                        </div>
                        <button
                          onClick={() => openDocument(doc)}
                          disabled={opening === doc.id}
                          className="h-8 px-3 rounded-lg border border-navy bg-white text-navy text-[12px] font-bold inline-flex items-center hover:bg-navy hover:text-white transition-colors disabled:opacity-60 flex-none"
                        >
                          {opening === doc.id ? "Opening…" : "Open"}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div ref={sentinelRef} className="pt-4">
                {loadingMore && (
                  <div className="py-3 grid place-items-center"><Spinner className="w-5 h-5 text-navy" /></div>
                )}
                {!loadingMore && items.length >= total && total > 0 && (
                  <p className="text-center text-[12px] text-sutra-ink-3 py-2">End of results.</p>
                )}
              </div>
            </>
          )}
        </section>
          </>
        )}
      </main>
    </AppShell>
  );
}
