"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  BookOpen,
  FileText,
  Files,
  Info,
  LockKeyhole,
  Pencil,
  Plus,
  Scale,
  Search,
  StickyNote,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import Button from "@/components/ui/Button";
import { FilterSelect } from "@/components/admin/ui";
import { useNotify } from "@/components/ui/Notify";
import { ApiError, user, type PersonalLibraryDoc } from "@/lib/api";

const ITEM_TYPES = [
  { id: "note", label: "Personal note", filter: "Notes", icon: StickyNote },
  { id: "precedent", label: "Precedent", filter: "Precedents", icon: Scale },
  { id: "template", label: "Draft template", filter: "Templates", icon: Files },
  { id: "research", label: "Research excerpt", filter: "Research", icon: BookOpen },
  { id: "document", label: "Document", filter: "Documents", icon: FileText },
] as const;

type ItemType = (typeof ITEM_TYPES)[number]["id"];
type DraftMode = "note" | "upload";
type Draft = { title: string; content: string; type: ItemType } & (
  { mode: DraftMode; file: File | null } | { mode: "edit"; original: PersonalLibraryDoc; file: null }
);
type LibraryState = { status: "loading" | "error" } | { status: "ready"; items: PersonalLibraryDoc[] };

const PAGE_SIZE = 8;
const MAX_FILE_BYTES = 500 * 1024 * 1024;
const EMPTY_ITEMS: PersonalLibraryDoc[] = [];
const dateFormat = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" });
const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";
const buttonMotion = "motion-safe:transition-colors duration-150 enabled:cursor-pointer disabled:opacity-60";
const secondaryButton = `inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-sutra-line bg-sutra-card px-3.5 text-sm font-semibold text-sutra-ink-2 enabled:hover:border-navy/40 enabled:hover:text-navy ${focusRing} ${buttonMotion}`;
const field = `min-h-11 w-full rounded-lg border border-sutra-line bg-sutra-card px-3 text-sm text-sutra-ink placeholder:text-sutra-ink-3 disabled:bg-sutra-bg ${focusRing}`;
const libraryColumns = "@3xl/library:grid-cols-[clamp(13rem,24cqw,17rem)_minmax(0,1fr)]";

function itemType(type: string) {
  return ITEM_TYPES.find((item) => item.id === type) ?? ITEM_TYPES[4];
}

function itemButtonId(id: number) {
  return `library-item-${id}`;
}

function focusAfterRender(...ids: string[]) {
  requestAnimationFrame(() => {
    for (const id of ids) {
      const element = document.getElementById(id);
      if (element?.getClientRects().length) {
        element.focus();
        break;
      }
    }
  });
}

function matchesSearch(item: PersonalLibraryDoc, query: string) {
  return !query || [item.title, item.content].some((text) => text.toLowerCase().replace(/\s+/g, " ").includes(query));
}

function searchExcerpt(content: string, query: string) {
  if (!query) return null;
  const text = content.replace(/\s+/g, " ").trim();
  const match = text.toLowerCase().indexOf(query);
  if (match < 0) return null;
  const start = Math.max(0, match - 12);
  return `${start ? "…" : ""}${text.slice(start, start + 100).trim()}${text.length > start + 100 ? "…" : ""}`;
}

function editFields(draft: Extract<Draft, { mode: "edit" }>) {
  const title = draft.title.trim();
  return {
    ...(title !== draft.original.title && { title }),
    ...(draft.content !== draft.original.content && { content: draft.content }),
    ...(draft.type !== itemType(draft.original.doc_type).id && { doc_type: draft.type }),
  };
}

function LibraryActions({ onOpen, disabled }: { onOpen: (mode: DraftMode) => void; disabled?: boolean }) {
  return (
    <div className="flex flex-wrap gap-2.5">
      <Button id="library-write" disabled={disabled} onClick={() => onOpen("note")} className={`px-4! motion-reduce:transition-none ${focusRing}`}>
        <Plus aria-hidden="true" className="size-4" />
        Write a note
      </Button>
      <button id="library-upload" type="button" disabled={disabled} onClick={() => onOpen("upload")} className={secondaryButton}>
        <Upload aria-hidden="true" className="size-4" />
        Upload a file
      </button>
    </div>
  );
}

export default function PersonalLibrary({ onBack }: { onBack: () => void }) {
  const { toast } = useNotify();
  const [library, setLibrary] = useState<LibraryState>({ status: "loading" });
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<ItemType | "all">("all");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [readerOpen, setReaderOpen] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [draftError, setDraftError] = useState("");
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const loadMoreRef = useRef<HTMLButtonElement | null>(null);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState("");

  useEffect(() => {
    let active = true;
    user.listPersonalLibrary()
      .then(({ data }) => {
        if (active) setLibrary({ status: "ready", items: data ?? [] });
      })
      .catch(() => {
        if (active) setLibrary({ status: "error" });
      });
    return () => { active = false; };
  }, [loadAttempt]);

  useEffect(() => {
    document.getElementById("personal-library-title")?.focus();
  }, []);

  const items = library.status === "ready" ? library.items : EMPTY_ITEMS;
  const query = search.trim().toLowerCase().replace(/\s+/g, " ");
  const matchingItems = useMemo(() => items.filter((item) => (
    (filter === "all" || itemType(item.doc_type).id === filter) && matchesSearch(item, query)
  )), [items, filter, query]);
  const counts = useMemo(() => {
    const totals: Partial<Record<ItemType, number>> = {};
    for (const item of items) {
      const type = itemType(item.doc_type).id;
      totals[type] = (totals[type] ?? 0) + 1;
    }
    return totals;
  }, [items]);
  const filters = [
    { id: "all" as const, filter: "All items" },
    ...ITEM_TYPES.filter(({ id }) => counts[id] || id === filter),
  ];
  const selected = matchingItems.find((item) => item.id === selectedId) ?? matchingItems[0];
  const selectedType = selected ? itemType(selected.doc_type) : null;
  const savedDate = selected?.created_at ?? selected?.updated_at;
  const formattedDate = savedDate && !Number.isNaN(Date.parse(savedDate)) ? dateFormat.format(new Date(savedDate)) : null;
  const busy = saving || removing;
  const showCompactReader = readerOpen && !draft;
  const hasDraftChanges = draft?.mode === "edit"
    ? Object.keys(editFields(draft)).length > 0
    : Boolean(draft && (draft.title.trim() || draft.content.trim() || draft.file || draft.type !== (draft.mode === "upload" ? "document" : "note")));
  const canSaveDraft = draft && (draft.mode === "upload"
    ? Boolean(draft.file)
    : Boolean(draft.title.trim() && draft.content.trim() && (draft.mode === "note" || hasDraftChanges)));

  function resetSelection() {
    setVisibleCount(PAGE_SIZE);
    setSelectedId(null);
    setReaderOpen(false);
    setConfirmRemove(false);
    setRemoveError("");
  }

  function updateSearch(next: string) {
    setSearch(next);
    resetSelection();
  }

  function clearFilters() {
    updateSearch("");
    setFilter("all");
    focusAfterRender("library-search");
  }

  function updateFilter(next: ItemType | "all") {
    setFilter(next);
    resetSelection();
  }

  function showDraft(next: Draft) {
    setDraft(next);
    setDraftError("");
    setConfirmRemove(false);
    setRemoveError("");
    focusAfterRender(next.mode === "upload" ? "library-draft-heading" : "library-draft-title");
  }

  function openDraft(mode: DraftMode) {
    showDraft({ mode, title: "", content: "", type: mode === "note" ? "note" : "document", file: null });
  }

  function editSelectedItem() {
    if (!selected || busy) return;
    setSelectedId(selected.id);
    setReaderOpen(true);
    showDraft({
      mode: "edit",
      original: selected,
      title: selected.title,
      content: selected.content,
      type: itemType(selected.doc_type).id,
      file: null,
    });
  }

  function canLeaveDraft() {
    if (busy) return false;
    return !hasDraftChanges || window.confirm(draft?.mode === "edit" ? "Discard your changes?" : "Discard this unsaved item?");
  }

  async function saveDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || !canSaveDraft || busy) return;

    setSaving(true);
    setDraftError("");
    try {
      const title = draft.title.trim();
      const response = draft.mode === "edit"
        ? await user.updatePersonalLibraryDoc(draft.original.id, editFields(draft))
        : draft.file
          ? await user.uploadPersonalLibraryDoc(draft.file, title || undefined, draft.type)
          : await user.createPersonalLibraryDoc({ title, content: draft.content.trim(), doc_type: draft.type });
      const saved = response.data;
      if (!saved) throw new Error("Library returned no saved item");
      setLibrary((prev) => prev.status === "ready"
        ? { status: "ready", items: [saved, ...prev.items.filter((item) => item.id !== saved.id)] }
        : prev);
      setDraft(null);
      if (draft.mode === "edit") {
        if (!matchesSearch(saved, query)) setSearch("");
        if (filter !== "all") setFilter(itemType(saved.doc_type).id);
        toast("Changes saved", "success");
        focusAfterRender("library-reading-pane");
      } else {
        updateSearch("");
        setFilter("all");
        toast(draft.file ? "File added to your library" : "Note saved to your library", "success");
        focusAfterRender(itemButtonId(saved.id));
      }
      setSelectedId(saved.id);
    } catch (err) {
      if (err instanceof ApiError && err.status === 400) setDraftError(err.message);
      else if (err instanceof ApiError && err.status === 404 && draft.mode === "edit") setDraftError("This item is no longer in your library.");
      else if (err instanceof ApiError && err.status === 413 && draft.mode !== "upload") setDraftError("This text is too large to save. Shorten it and try again.");
      else setDraftError(draft.mode === "upload"
        ? "Could not add the file. Try uploading it again."
        : draft.mode === "edit" ? "Could not save your changes. Try again." : "Could not save your note. Try again.");
    } finally {
      setSaving(false);
    }
  }

  async function removeItem() {
    if (!selected || busy) return;
    const id = selected.id;
    const index = matchingItems.findIndex((item) => item.id === id);
    const next = matchingItems[index + 1] ?? matchingItems[index - 1];
    setRemoving(true);
    setRemoveError("");
    try {
      await user.deletePersonalLibraryDoc(id);
      setLibrary((prev) => prev.status === "ready"
        ? { status: "ready", items: prev.items.filter((item) => item.id !== id) }
        : prev);
      setSelectedId(next?.id ?? null);
      setReaderOpen(false);
      setConfirmRemove(false);
      toast("Item removed from your library", "success");
      focusAfterRender(next ? itemButtonId(next.id) : "library-search", "library-write");
    } catch {
      setRemoveError("Could not remove this item. Try again.");
    } finally {
      setRemoving(false);
    }
  }

  useEffect(() => {
    const el = loadMoreRef.current;
    if (!el || matchingItems.length <= visibleCount) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((count) => count + PAGE_SIZE);
        }
      },
      { rootMargin: "120px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [matchingItems.length, visibleCount]);

  return (
    <div className="@container/library">
      <header className={showCompactReader ? "@3xl/library:mb-5" : "mb-5"}>
        <button
          type="button"
          disabled={busy}
          onClick={() => { if (canLeaveDraft()) onBack(); }}
          className={`mb-2 ${showCompactReader ? "hidden @3xl/library:inline-flex" : "inline-flex"} min-h-11 items-center gap-2 rounded text-sm font-semibold text-navy enabled:hover:underline @3xl/library:min-h-9 ${focusRing} ${buttonMotion}`}
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          Back to Settings
        </button>
        <div className="flex flex-col items-start gap-4 @3xl/library:flex-row @3xl/library:items-end @3xl/library:justify-between">
          <div className="min-w-0 relative">
            <div className={`flex items-center gap-2 ${showCompactReader ? "sr-only @3xl/library:not-sr-only" : ""}`}>
              <h1 id="personal-library-title" tabIndex={-1} className="text-[1.875rem] leading-tight font-bold tracking-tight text-balance outline-none">
                Personal Encrypted Library
              </h1>
              <button
                type="button"
                aria-label="About Personal Encrypted Library"
                aria-expanded={showInfo}
                onClick={() => setShowInfo((v) => !v)}
                className={`grid size-7 shrink-0 place-items-center rounded-full text-sutra-ink-3 hover:bg-tint hover:text-navy ${focusRing}`}
                title="Save notes and documents that Sutra can draw on in future chats. Contents are encrypted when stored."
              >
                <Info aria-hidden="true" className="size-4" />
              </button>
            </div>
            {showInfo && (
              <div className="mt-2 max-w-md rounded-lg border border-sutra-line bg-white p-3.5 text-xs shadow-sm space-y-2">
                <p className="text-sutra-ink-2">
                  Save notes and documents that Sutra can draw on in future chats.
                </p>
                <p className="flex items-center gap-1.5 font-medium text-sutra-ink-3">
                  <LockKeyhole aria-hidden="true" className="size-3.5 shrink-0" />
                  Contents are encrypted when stored
                </p>
              </div>
            )}
          </div>
          {!draft && items.length > 0 && (
            <div className={`shrink-0 ${showCompactReader ? "hidden @3xl/library:block" : ""}`}>
              <LibraryActions onOpen={openDraft} disabled={removing} />
            </div>
          )}
        </div>
      </header>

      {library.status === "loading" ? (
        <section aria-label="Loading your library" aria-busy="true" className="rounded-xl border border-sutra-line bg-sutra-card p-4 sm:p-5">
          <span role="status" className="sr-only">Loading your library</span>
          <div aria-hidden="true" className="space-y-5 motion-safe:animate-pulse">
            <div className="h-11 max-w-sm rounded-lg bg-sutra-bg" />
            <div className={`grid gap-4 ${libraryColumns}`}>
              <div className="space-y-1.5">
                {[0, 1, 2, 3, 4].map((n) => <div key={n} className="h-9 rounded-md bg-sutra-bg" />)}
              </div>
              <div className="hidden rounded-lg bg-sutra-bg @3xl/library:block" />
            </div>
          </div>
        </section>
      ) : library.status === "error" ? (
        <section aria-labelledby="library-load-error" className="rounded-xl border border-sutra-line bg-sutra-card p-5 sm:p-8">
          <h2 id="library-load-error" className="text-lg font-semibold">Could not load your library</h2>
          <p role="alert" className="mt-1 text-sm text-sutra-ink-2">Try again to see your saved notes and documents.</p>
          <button
            type="button"
            className={`mt-4 ${secondaryButton}`}
            onClick={() => {
              setLibrary({ status: "loading" });
              setLoadAttempt((attempt) => attempt + 1);
              focusAfterRender("personal-library-title");
            }}
          >
            Try again
          </button>
        </section>
      ) : draft ? (
        <section aria-labelledby="library-draft-heading" className="mx-auto max-w-3xl rounded-xl border border-sutra-line bg-sutra-card p-4 sm:p-6">
          <h2 id="library-draft-heading" tabIndex={-1} className={`text-xl font-semibold outline-none ${draft.mode === "edit" ? "mb-4" : ""}`}>
            {draft.mode === "edit" ? "Edit saved item" : draft.mode === "note" ? "Write a note" : "Upload a file"}
          </h2>
          {draft.mode !== "edit" && (
            <p className="mt-1 mb-5 max-w-[65ch] text-sm text-sutra-ink-2">
              {draft.mode === "note"
                ? "Save a case summary, a useful clause, or anything you want to refer to in a future chat."
                : "Sutra saves the extracted text so it can refer to it in future chats."}
            </p>
          )}
          <form onSubmit={saveDraft} aria-busy={saving} className="space-y-4">
            {draft.mode === "upload" && (
              <div>
                <input
                  id="library-draft-file"
                  type="file"
                  accept=".pdf,.txt,.md"
                  required
                  disabled={saving}
                  aria-labelledby="library-file-label"
                  aria-describedby="library-file-formats"
                  onChange={(event) => {
                    const file = event.target.files?.[0] ?? null;
                    const error = file && (!/\.(pdf|txt|md)$/i.test(file.name)
                      ? "Choose a PDF, TXT, or Markdown file."
                      : file.size > MAX_FILE_BYTES ? "Choose a file no larger than 500 MB." : "");
                    if (error) event.target.value = "";
                    setDraft({ ...draft, file: error ? null : file });
                    setDraftError(error || "");
                  }}
                  className="peer sr-only"
                />
                <label
                  htmlFor="library-draft-file"
                  className="flex min-h-20 items-center gap-3 rounded-lg border border-dashed border-navy/45 bg-tint/60 p-3.5 text-sm text-sutra-ink-2 peer-enabled:cursor-pointer peer-enabled:hover:bg-tint peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-focus"
                >
                  <Upload aria-hidden="true" className="size-5 shrink-0 text-navy" />
                  <span className="min-w-0">
                    <span id="library-file-label" className="block font-semibold text-navy">{draft.file ? "Change file" : "Choose a file"}</span>
                    {draft.file && <span className="block wrap-anywhere" dir="auto">{draft.file.name}</span>}
                    <span id="library-file-formats" className="block text-xs text-sutra-ink-3">PDF, TXT, or Markdown, up to 500 MB</span>
                  </span>
                </label>
              </div>
            )}
            <div className="grid gap-4 @xl/library:grid-cols-[minmax(0,1fr)_minmax(0,12rem)]">
              <div className="space-y-1.5">
                <label htmlFor="library-draft-title" className="block text-sm font-semibold">
                  Title {draft.mode === "upload" && <span className="font-normal text-sutra-ink-3">(optional)</span>}
                </label>
                <input
                  id="library-draft-title"
                  value={draft.title}
                  onChange={(event) => setDraft({ ...draft, title: event.target.value })}
                  placeholder={draft.mode === "upload" ? "Uses the file name by default" : "e.g. Bail hearing checklist"}
                  maxLength={255}
                  required={draft.mode !== "upload"}
                  disabled={saving}
                  dir="auto"
                  className={field}
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="library-draft-type" className="block text-sm font-semibold">Type</label>
                <select
                  id="library-draft-type"
                  value={draft.type}
                  onChange={(event) => setDraft({ ...draft, type: itemType(event.target.value).id })}
                  disabled={saving}
                  className={`${field} pr-8`}
                >
                  {ITEM_TYPES.filter(({ id }) => draft.mode !== "note" || id !== "document").map(({ id, label }) => (
                    <option key={id} value={id}>{label}</option>
                  ))}
                </select>
              </div>
            </div>
            {draft.mode !== "upload" && (
              <div className="space-y-1.5">
                <label htmlFor="library-draft-note" className="block text-sm font-semibold">
                  {draft.mode === "edit" ? "Saved text" : "Note"}
                </label>
                <textarea
                  id="library-draft-note"
                  value={draft.content}
                  onChange={(event) => setDraft({ ...draft, content: event.target.value })}
                  rows={7}
                  required
                  disabled={saving}
                  dir="auto"
                  className={`${field} block resize-y py-2.5 leading-relaxed`}
                />
              </div>
            )}
            {draftError && <p role="alert" className="text-sm font-medium text-red-700">{draftError}</p>}
            <div className="flex flex-wrap gap-2.5">
              <Button
                type="submit"
                disabled={saving || !canSaveDraft}
                className={`px-4! motion-reduce:transition-none ${focusRing}`}
              >
                {draft.mode === "edit"
                  ? (saving ? "Saving changes" : "Save changes")
                  : draft.mode === "upload" ? (saving ? "Adding file" : "Add file to library") : (saving ? "Saving note" : "Save note")}
              </Button>
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  if (!canLeaveDraft()) return;
                  setDraft(null);
                  focusAfterRender(draft.mode === "edit" ? "library-edit" : draft.mode === "note" ? "library-write" : "library-upload");
                }}
                className={secondaryButton}
              >
                Cancel
              </button>
            </div>
            {saving && (
              <p role="status" className="text-sm text-sutra-ink-3">
                {draft.file ? "Extracting and encrypting the text" : draft.mode === "edit" ? "Saving your changes" : "Encrypting your note"}
              </p>
            )}
          </form>
        </section>
      ) : items.length === 0 ? (
        <section aria-labelledby="library-empty-heading" className="flex flex-col items-start gap-4 rounded-xl border border-sutra-line bg-sutra-card p-5 sm:flex-row sm:gap-5 sm:p-8">
          <span className="grid size-12 shrink-0 place-items-center rounded-lg bg-tint text-navy">
            <BookOpen aria-hidden="true" className="size-6" />
          </span>
          <div className="min-w-0">
            <h2 id="library-empty-heading" className="text-xl font-semibold">Your library is empty</h2>
            <p className="mt-1 mb-4 max-w-[54ch] text-sm text-sutra-ink-2">
              Start with something you often refer to, like a case summary, a favorite clause, or a research note.
            </p>
            <LibraryActions onOpen={openDraft} />
          </div>
        </section>
      ) : (
        <section aria-label="Browse saved items" className="rounded-xl border border-sutra-line bg-sutra-card">
          <div className={`space-y-3 border-b border-sutra-line p-3.5 sm:px-5 sm:py-4 ${readerOpen ? "hidden @3xl/library:block" : ""}`}>
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-3">
              <div role="search" className="flex min-h-11 w-full items-center rounded-lg border border-sutra-line bg-sutra-card text-sutra-ink-3 focus-within:border-focus @2xl/library:max-w-sm">
                <Search aria-hidden="true" className="ml-3 size-4 shrink-0" />
                <input
                  id="library-search"
                  type="text"
                  inputMode="search"
                  value={search}
                  onChange={(event) => updateSearch(event.target.value)}
                  disabled={removing}
                  placeholder="Search titles and text"
                  aria-label="Search library"
                  className="min-h-11 min-w-0 flex-1 rounded-md px-2.5 text-sm text-sutra-ink outline-none placeholder:text-sutra-ink-3"
                />
                {search && (
                  <button type="button" aria-label="Clear search" disabled={removing} onClick={() => { updateSearch(""); focusAfterRender("library-search"); }} className={`grid size-11 shrink-0 place-items-center rounded-md hover:bg-tint hover:text-navy ${focusRing}`}>
                    <X aria-hidden="true" className="size-4" />
                  </button>
                )}
              </div>
              <FilterSelect
                aria-label="Filter by item type"
                value={filter === "all" ? "" : filter}
                disabled={removing}
                onChange={(val) => updateFilter(!val || val === "all" ? "all" : itemType(val).id)}
                options={filters
                  .filter((f): f is Exclude<(typeof filters)[number], { id: "all" }> => f.id !== "all")
                  .map(({ id, filter: label }) => ({
                    value: id,
                    label: `${label} (${counts[id] ?? 0})`,
                  }))}
                allLabel="All items"
                className="w-44 shrink-0"
              />
              <p role="status" className="shrink-0 text-[0.8125rem] text-sutra-ink-3 @lg/library:text-sm">
                {query || filter !== "all"
                  ? `${matchingItems.length} ${matchingItems.length === 1 ? "match" : "matches"}`
                  : `${items.length} saved ${items.length === 1 ? "item" : "items"}`}
              </p>
            </div>
          </div>

          {!selected || !selectedType ? (
            <div className="px-5 py-10 text-center">
              <Search aria-hidden="true" className="mx-auto mb-3 size-5 text-navy" />
              <h2 className="text-base font-semibold">No matching items</h2>
              <p className="mt-1 mb-4 text-sm text-sutra-ink-2">Try a different search or clear your filters.</p>
              <button type="button" onClick={clearFilters} className={secondaryButton}>Clear filters</button>
            </div>
          ) : (
            <div className={`@3xl/library:grid @3xl/library:h-[clamp(20rem,calc(100dvh-27rem),52rem)] ${libraryColumns}`}>
              <div className={`min-w-0 rounded-b-xl bg-sutra-bg/60 px-2 py-2.5 @3xl/library:overflow-y-auto @3xl/library:overscroll-contain @3xl/library:rounded-br-none @3xl/library:border-r @3xl/library:border-sutra-line ${readerOpen ? "hidden @3xl/library:block" : ""}`}>
                <h2 className="px-2.5 pb-1.5 text-xs font-semibold text-sutra-ink-3">{query ? "Search results" : "Saved items"}</h2>
                <ol role="list" className="space-y-px">
                  {matchingItems.slice(0, visibleCount).map((item) => {
                    const { icon: Icon } = itemType(item.doc_type);
                    const current = item.id === selected.id;
                    const titleId = `${itemButtonId(item.id)}-title`;
                    const excerpt = searchExcerpt(item.content, query);
                    return (
                      <li key={item.id}>
                        <button
                          id={itemButtonId(item.id)}
                          type="button"
                          aria-labelledby={titleId}
                          aria-describedby={excerpt ? `${titleId}-match` : undefined}
                          aria-controls="library-reading-pane"
                          aria-current={current ? "true" : undefined}
                          title={item.title || undefined}
                          disabled={removing}
                          onClick={() => {
                            setSelectedId(item.id);
                            setReaderOpen(true);
                            setConfirmRemove(false);
                            setRemoveError("");
                            focusAfterRender("library-reading-pane");
                          }}
                          className={`flex min-h-11 w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-sm leading-snug focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-focus @3xl/library:pointer-fine:min-h-9 ${buttonMotion} ${
                            current ? "bg-tint-2 font-semibold text-navy" : "text-sutra-ink-2 enabled:hover:bg-sutra-card enabled:hover:text-navy"
                          }`}
                        >
                          <Icon aria-hidden="true" className="size-4 shrink-0 text-navy" />
                          <span className="min-w-0 flex-1">
                            <span id={titleId} dir="auto" className="block truncate">{item.title || "Untitled item"}</span>
                            {excerpt && (
                              <span id={`${titleId}-match`} dir="auto" className="block truncate text-xs font-normal text-sutra-ink-3">{excerpt}</span>
                            )}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ol>
                {matchingItems.length > visibleCount && (
                  <button
                    ref={loadMoreRef}
                    type="button"
                    disabled={removing}
                    onClick={() => {
                      const next = matchingItems[visibleCount];
                      setVisibleCount((count) => count + PAGE_SIZE);
                      focusAfterRender(itemButtonId(next.id));
                    }}
                    className={`mt-1 inline-flex min-h-11 w-full items-center rounded-md px-2.5 text-sm font-semibold text-navy enabled:hover:bg-sutra-card @3xl/library:pointer-fine:min-h-9 ${focusRing} ${buttonMotion}`}
                  >
                    Show more items
                  </button>
                )}
              </div>

              <article
                key={selected.id}
                id="library-reading-pane"
                aria-labelledby="library-item-title"
                tabIndex={0}
                className={`${readerOpen ? "block" : "hidden @3xl/library:block"} min-w-0 rounded-b-xl px-4 pt-2 pb-6 outline-focus focus-visible:outline-2 focus-visible:-outline-offset-2 sm:px-6 @3xl/library:overflow-y-auto @3xl/library:overscroll-contain @3xl/library:rounded-bl-none @3xl/library:px-7 @3xl/library:pt-4`}
              >
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-2">
                  <button
                    type="button"
                    aria-label="Back to saved items"
                    disabled={removing}
                    onClick={() => {
                      setReaderOpen(false);
                      setConfirmRemove(false);
                      setRemoveError("");
                      focusAfterRender(itemButtonId(selected.id));
                    }}
                    className={`inline-flex min-h-11 items-center gap-1.5 justify-self-start rounded text-left text-sm font-semibold text-navy enabled:hover:underline @3xl/library:hidden ${focusRing}`}
                  >
                    <ArrowLeft aria-hidden="true" className="size-4 shrink-0" />
                    Saved items
                  </button>
                  <div className="col-span-2 row-start-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-sutra-ink-3 @3xl/library:col-span-1 @3xl/library:row-start-1">
                    <span className="inline-flex items-center gap-1.5 rounded-md bg-tint px-2 py-1 font-semibold text-navy">
                      <selectedType.icon aria-hidden="true" className="size-3.5" />
                      {selectedType.label}
                    </span>
                    {formattedDate && <time dateTime={savedDate}>Saved {formattedDate}</time>}
                  </div>
                  <div className="col-start-2 row-start-1 flex items-center gap-0.5">
                    <button
                      id="library-edit"
                      type="button"
                      disabled={removing}
                      onClick={editSelectedItem}
                      className={`inline-flex min-h-11 items-center gap-1.5 rounded-md px-2 text-[0.8125rem] font-semibold text-navy enabled:hover:bg-tint ${focusRing} ${buttonMotion}`}
                    >
                      <Pencil aria-hidden="true" className="size-4" />
                      Edit
                    </button>
                    <button
                      id="library-remove-trigger"
                      type="button"
                      title="Remove item"
                      aria-expanded={confirmRemove}
                      aria-controls="library-remove-confirmation"
                      disabled={removing}
                      onClick={() => {
                        setConfirmRemove(!confirmRemove);
                        setRemoveError("");
                        if (!confirmRemove) focusAfterRender("library-keep-item");
                      }}
                      className={`inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-md px-2 text-[0.8125rem] font-medium text-sutra-ink-3 enabled:hover:bg-red-50 enabled:hover:text-red-700 ${focusRing} ${buttonMotion}`}
                    >
                      <Trash2 aria-hidden="true" className="size-4" />
                      <span className="sr-only @lg/library:not-sr-only">Remove</span>
                    </button>
                  </div>
                </div>
                <h2 id="library-item-title" dir="auto" className="mt-2 mb-4 font-newsreader text-[2rem] leading-tight font-semibold wrap-anywhere @3xl/library:hidden">
                  {selected.title || "Untitled item"}
                </h2>
                <div id="library-remove-confirmation" hidden={!confirmRemove} className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm">
                  <p className="font-semibold">Remove this item?</p>
                  <p className="mt-1 text-sutra-ink-2">Sutra will no longer draw on it in future chats.</p>
                  {removeError && <p role="alert" className="mt-2 font-medium text-red-700">{removeError}</p>}
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      id="library-keep-item"
                      type="button"
                      className={secondaryButton}
                      disabled={removing}
                      onClick={() => {
                        setConfirmRemove(false);
                        setRemoveError("");
                        focusAfterRender("library-remove-trigger");
                      }}
                    >
                      Keep item
                    </button>
                    <button type="button" disabled={removing} onClick={removeItem} className={`min-h-11 rounded-lg bg-red-700 px-3.5 font-semibold text-white enabled:hover:bg-red-800 ${focusRing} ${buttonMotion}`}>
                      {removing ? "Removing" : "Remove item"}
                    </button>
                  </div>
                </div>
                <div className="border-t border-sutra-line pt-4">
                  <p dir="auto" className="max-w-[72ch] text-[0.9375rem] leading-relaxed whitespace-pre-wrap wrap-anywhere text-sutra-ink-2">
                    {selected.content}
                  </p>
                </div>
              </article>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
