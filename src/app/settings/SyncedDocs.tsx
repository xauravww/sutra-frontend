"use client";

import React, { useEffect, useMemo, useState } from "react";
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
      <div className="rounded-lg border border-stone-200 bg-stone-50 px-4 py-2.5 text-xs text-stone-600">
        Note: Sutra does not store your original files. Only the extracted text is encrypted and saved for memory reference; your original files remain on your desktop.
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="rounded-xl border border-stone-200 bg-white p-4 space-y-3">
        <div className="flex items-center gap-3">
          <div className="relative flex-1">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search synced documents by filename or content..."
              className="w-full rounded-lg border border-stone-200 bg-white px-3.5 py-2 text-sm outline-none focus:border-stone-400"
            />
          </div>
          <button
            type="button"
            onClick={() => void load()}
            className="px-3.5 py-2 text-sm font-medium rounded-lg border border-stone-200 bg-white hover:bg-stone-50 text-stone-700 shrink-0"
          >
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
                className="py-3 flex items-center justify-between gap-4"
              >
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-stone-900 truncate">
                    {doc.title}
                  </div>
                  <div className="text-xs text-stone-500 mt-0.5 flex items-center gap-2">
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
                    className="px-3.5 py-1.5 text-xs font-semibold rounded-lg border border-navy/30 text-navy hover:bg-stone-50"
                  >
                    Open
                  </button>
                  <button
                    type="button"
                    onClick={() => setDesktopNoticeDoc(doc)}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg border border-stone-200 text-stone-600 hover:bg-stone-50"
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
        >
          <div className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-6 shadow-xl space-y-4">
            <h2 className="text-base font-semibold text-stone-900">
              Delete from Desktop Sync Client
            </h2>
            <p className="text-sm text-stone-600 leading-relaxed">
              <span className="font-medium text-stone-900 break-all">{desktopNoticeDoc.title}</span> is managed by{" "}
              <span className="font-medium">Sutra Desktop Sync</span>. To avoid sync issues, please delete it from your desktop sync folder or the Sutra Desktop Sync app.
            </p>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setDesktopNoticeDoc(null)}
                className="px-4 py-2 text-sm font-medium rounded-lg bg-navy text-white hover:opacity-90"
              >
                Got it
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
                ← Back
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
