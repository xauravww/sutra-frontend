"use client";

import React, { useEffect, useMemo, useState } from "react";
import { ArrowLeft, RefreshCw, Search, Trash2, X } from "lucide-react";
import { user as userApi, PersonalLibraryDoc } from "@/lib/api";

interface SyncedDocsProps {
  onBack?: () => void;
}

export default function SyncedDocs(_props: SyncedDocsProps) {
  const [docs, setDocs] = useState<PersonalLibraryDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [viewerDoc, setViewerDoc] = useState<PersonalLibraryDoc | null>(null);
  const [desktopNoticeDoc, setDesktopNoticeDoc] = useState<PersonalLibraryDoc | null>(null);
  const [removing, setRemoving] = useState(false);

  useEffect(() => {
    if (!desktopNoticeDoc && !viewerDoc) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (desktopNoticeDoc && !removing) setDesktopNoticeDoc(null);
        else if (viewerDoc) setViewerDoc(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [desktopNoticeDoc, viewerDoc, removing]);

  const handleRemoveFromSutra = async () => {
    if (!desktopNoticeDoc || removing) return;
    setRemoving(true);
    setError("");
    try {
      await userApi.deletePersonalLibraryDoc(desktopNoticeDoc.id);
      setDocs((prev) => prev.filter((d) => d.id !== desktopNoticeDoc.id));
      setDesktopNoticeDoc(null);
    } catch {
      setError("Could not remove the synced document. Please try again.");
    } finally {
      setRemoving(false);
    }
  };

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await userApi.listPersonalLibrary();
      const synced = (res.data || []).filter((d) => d.doc_type === "sync_file");
      setDocs(synced);
    } catch {
      setError("Could not load synced documents.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return docs;
    return docs.filter(
      (d) =>
        d.title.toLowerCase().includes(q) ||
        d.content.toLowerCase().includes(q)
    );
  }, [docs, search]);



  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-stone-200 bg-stone-50 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-stone-600">
          Note: Sutra does not store your original files. Only the extracted text is encrypted and saved for memory reference; your original files remain on your desktop.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {process.env.NEXT_PUBLIC_DESKTOP_SYNC_WIN_URL && (
            <a
              href={process.env.NEXT_PUBLIC_DESKTOP_SYNC_WIN_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] text-xs font-medium rounded-lg border border-stone-200 bg-white text-stone-700 hover:bg-stone-100"
            >
              <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M3 5.5L10.5 4.4V11.5H3V5.5ZM11.5 4.2L21 2.8V11.5H11.5V4.2ZM3 12.5H10.5V19.6L3 18.5V12.5ZM11.5 12.5H21V21.2L11.5 19.8V12.5Z" />
              </svg>
              Windows
            </a>
          )}
          {process.env.NEXT_PUBLIC_DESKTOP_SYNC_MAC_URL && (
            <a
              href={process.env.NEXT_PUBLIC_DESKTOP_SYNC_MAC_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] text-xs font-medium rounded-lg border border-stone-200 bg-white text-stone-700 hover:bg-stone-100"
            >
              <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.97 6.33c.64-.78 1.08-1.86.96-2.94-.93.04-2.06.62-2.72 1.4-.58.68-1.1 1.78-.96 2.84 1.04.08 2.08-.52 2.72-1.3z" />
              </svg>
              macOS
            </a>
          )}
          {process.env.NEXT_PUBLIC_DESKTOP_SYNC_LINUX_URL && (
            <a
              href={process.env.NEXT_PUBLIC_DESKTOP_SYNC_LINUX_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] text-xs font-medium rounded-lg border border-stone-200 bg-white text-stone-700 hover:bg-stone-100"
            >
              <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
              Linux (.AppImage)
            </a>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="rounded-xl border border-stone-200 bg-white p-4 space-y-3">
        <div className="flex items-center gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search synced documents by filename or content..."
              className="w-full rounded-lg border border-stone-200 bg-white pl-9 pr-9 py-2 min-h-[44px] text-sm outline-none focus:border-stone-400"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-md text-stone-400 hover:text-stone-600 hover:bg-stone-100"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] text-sm font-medium rounded-lg border border-stone-200 bg-white hover:bg-stone-50 text-stone-700 shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>

        <div className="text-xs text-stone-500">
          {filtered.length} {filtered.length === 1 ? "document" : "documents"}
        </div>

        {loading ? (
          <div className="py-10 text-center text-sm text-stone-500">
            Loading synced documents...
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-10 text-center text-sm text-stone-500">
            {docs.length === 0
              ? "No synced documents yet. Connect a folder in Sutra Desktop Sync to see your files here."
              : "No matching synced documents."}
          </div>
        ) : (
          <div className="divide-y divide-stone-100">
            {filtered.map((doc) => (
              <div
                key={doc.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4"
              >
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-stone-900 truncate">
                    {doc.title}
                  </div>
                  <div className="text-xs text-stone-500 mt-0.5 flex flex-wrap items-center gap-2">
                    <span>Synced file · {doc.created_at ? new Date(doc.created_at).toLocaleString() : ""}</span>
                    {doc.content.startsWith("[Synced Desktop File]") && (
                      <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 font-medium">
                        Text extraction failed — re-sync from desktop app
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setViewerDoc(doc)}
                    className="px-3.5 py-2 min-h-[44px] text-xs font-semibold rounded-lg border border-navy/30 text-navy hover:bg-stone-50"
                  >
                    Open
                  </button>
                  <button
                    type="button"
                    onClick={() => setDesktopNoticeDoc(doc)}
                    className="px-3 py-2 min-h-[44px] text-xs font-medium rounded-lg border border-stone-200 text-stone-600 hover:bg-stone-50"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {desktopNoticeDoc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => !removing && setDesktopNoticeDoc(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-6 shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-base font-semibold text-stone-900">
                Remove Synced Document
              </h2>
              <button
                type="button"
                onClick={() => !removing && setDesktopNoticeDoc(null)}
                aria-label="Close"
                className="p-1 rounded-lg text-stone-400 hover:text-stone-600 hover:bg-stone-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm text-stone-600 leading-relaxed">
              <span className="font-medium text-stone-900 break-all">{desktopNoticeDoc.title}</span> is synced from{" "}
              <span className="font-medium">Sutra Desktop Sync</span>. You can remove it from Sutra now (useful for orphaned or cloud-only entries). If the file still exists in your local sync folder, it will re-sync unless deleted locally too.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={removing}
                onClick={() => setDesktopNoticeDoc(null)}
                className="px-4 py-2 text-sm font-medium rounded-lg border border-stone-200 text-stone-700 hover:bg-stone-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={removing}
                onClick={() => void handleRemoveFromSutra()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-red-600 text-white hover:bg-red-700 disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {removing ? "Removing..." : "Remove from Sutra"}
              </button>
            </div>
          </div>
        </div>
      )}

      {viewerDoc && (
        <div className="fixed inset-0 z-50 bg-stone-50 flex flex-col">
          <div className="bg-white border-b border-stone-200 px-6 py-3 flex items-center justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              <button
                type="button"
                onClick={() => setViewerDoc(null)}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-navy hover:underline shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
                Back
              </button>
              <div className="h-4 w-px bg-stone-200 shrink-0" />
              <h2 className="text-sm font-semibold text-stone-900 truncate">
                {viewerDoc.title}
              </h2>
            </div>
            <span className="text-xs text-stone-400 shrink-0">
              Synced on {viewerDoc.created_at ? new Date(viewerDoc.created_at).toLocaleString() : ""}
            </span>
          </div>
          <div className="flex-1 overflow-y-auto p-6">
            <div className="mx-auto max-w-4xl rounded-xl border border-stone-200 bg-white p-8 shadow-sm text-sm text-stone-800 leading-relaxed space-y-2">
              {viewerDoc.content.split("\n").map((line, idx) => (
                <p key={idx} className="break-words">
                  {line || "\u00A0"}
                </p>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
