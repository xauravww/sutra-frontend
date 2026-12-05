"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { user, type PersonalLibraryDoc, type UserMemoryItem } from "@/lib/api";
import Button from "@/components/ui/Button";
import AppSidebar from "@/components/AppSidebar";
import TopBar from "@/components/TopBar";

const IS_PROD = process.env.NODE_ENV === "production";

export default function SettingsPage() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<"menu" | "case-memory" | "personal-library" | "my-memory">("menu");
  const [loading, setLoading] = useState(true);
  const [memoryEnabled, setMemoryEnabled] = useState(false);
  const [selectedCaseTypes, setSelectedCaseTypes] = useState<string[]>([]);
  const [selectedCourtTypes, setSelectedCourtTypes] = useState<string[]>([]);
  const [selectedCourts, setSelectedCourts] = useState<string[]>([]);
  const [availableCaseTypes, setAvailableCaseTypes] = useState<string[]>([]);
  const [availableCourtTypes, setAvailableCourtTypes] = useState<string[]>([]);
  const [availableCourts, setAvailableCourts] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; msg: string } | null>(null);

  // Personal Encrypted Library
  const [personalDocs, setPersonalDocs] = useState<PersonalLibraryDoc[]>([]);
  const [newDocTitle, setNewDocTitle] = useState("");
  const [newDocContent, setNewDocContent] = useState("");
  const [newDocType, setNewDocType] = useState("note");
  const [docSearch, setDocSearch] = useState("");
  const [expandedDocIds, setExpandedDocIds] = useState<Set<number>>(new Set());
  const [savedCaseMemorySnapshot, setSavedCaseMemorySnapshot] = useState<string>("");
  const [visibleDocsCount, setVisibleDocsCount] = useState(10);
  const [addingDoc, setAddingDoc] = useState(false);
  const [uploadingDoc, setUploadingDoc] = useState(false);

  // My Memory
  const [memories, setMemories] = useState<UserMemoryItem[]>([]);
  const [newMemoryText, setNewMemoryText] = useState("");
  const [newMemoryCategory, setNewMemoryCategory] = useState("preference");
  const [memorySearch, setMemorySearch] = useState("");
  const [editingMemoryId, setEditingMemoryId] = useState<number | null>(null);
  const [editingMemoryText, setEditingMemoryText] = useState("");
  const [visibleMemoriesCount, setVisibleMemoriesCount] = useState(10);
  const [addingMemory, setAddingMemory] = useState(false);
  const docsSentinelRef = useRef<HTMLDivElement | null>(null);
  const memoriesSentinelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = docsSentinelRef.current;
    if (!el) return;
    const obs = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting) {
        setVisibleDocsCount((c) => c + 10);
      }
    });
    obs.observe(el);
    return () => obs.disconnect();
  }, [activeSection, personalDocs.length, docSearch]);

  useEffect(() => {
    const el = memoriesSentinelRef.current;
    if (!el) return;
    const obs = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting) {
        setVisibleMemoriesCount((c) => c + 10);
      }
    });
    obs.observe(el);
    return () => obs.disconnect();
  }, [activeSection, memories.length, memorySearch]);

  const fetchPreferences = useCallback(async () => {
    try {
      const res = await user.getCaseMemoryPreference();
      if (res.data) {
        setMemoryEnabled(res.data.preference.enabled);
        setSelectedCaseTypes(res.data.preference.case_types);
        setSelectedCourtTypes(res.data.preference.court_types);
        setSelectedCourts(res.data.preference.courts);
        setAvailableCaseTypes(res.data.available.case_types);
        setAvailableCourtTypes(res.data.available.court_types);
        setAvailableCourts(res.data.available.courts);
        setSavedCaseMemorySnapshot(
          JSON.stringify({
            enabled: res.data.preference.enabled,
            case_types: [...res.data.preference.case_types].sort(),
            court_types: [...res.data.preference.court_types].sort(),
            courts: [...res.data.preference.courts].sort(),
          })
        );
      }
    } catch {
      setFeedback({ type: "error", msg: "Failed to load case memory preferences" });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    user
      .getCaseMemoryPreference()
      .then((res) => {
        if (res.data) {
          setMemoryEnabled(res.data.preference.enabled);
          setSelectedCaseTypes(res.data.preference.case_types);
          setSelectedCourtTypes(res.data.preference.court_types);
          setSelectedCourts(res.data.preference.courts);
          setSavedCaseMemorySnapshot(
            JSON.stringify({
              enabled: res.data.preference.enabled,
              case_types: [...res.data.preference.case_types].sort(),
              court_types: [...res.data.preference.court_types].sort(),
              courts: [...res.data.preference.courts].sort(),
            })
          );
          setAvailableCaseTypes(res.data.available.case_types);
          setAvailableCourtTypes(res.data.available.court_types);
          setAvailableCourts(res.data.available.courts);
        }
      })
      .catch(() => {
        setFeedback({ type: "error", msg: "Failed to load case memory preferences" });
      })
      .finally(() => {
        setLoading(false);
      });
    user.listPersonalLibrary().then((r) => setPersonalDocs(r.data ?? [])).catch(() => {});
    user.listMemories().then((r) => setMemories(r.data ?? [])).catch(() => {});
  }, []);

  const handleAddDoc = async () => {
    if (!newDocTitle.trim() || !newDocContent.trim()) return;
    setAddingDoc(true);
    try {
      const res = await user.createPersonalLibraryDoc({
        title: newDocTitle.trim(),
        content: newDocContent.trim(),
        doc_type: newDocType,
      });
      if (res.data) setPersonalDocs((prev) => [res.data, ...prev]);
      setNewDocTitle("");
      setNewDocContent("");
    } finally {
      setAddingDoc(false);
    }
  };

  const handleUploadDoc = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingDoc(true);
    setFeedback(null);
    try {
      const res = await user.uploadPersonalLibraryDoc(file, newDocTitle.trim() || undefined, newDocType);
      if (res.data) setPersonalDocs((prev) => [res.data, ...prev]);
      setNewDocTitle("");
      setFeedback({ type: "success", msg: `Uploaded "${file.name}" to your personal library.` });
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        msg: err instanceof Error ? err.message : "Failed to upload document. Check file type or size.",
      });
    } finally {
      setUploadingDoc(false);
      e.target.value = "";
    }
  };

  const handleAddMemory = async () => {
    if (!newMemoryText.trim()) return;
    setAddingMemory(true);
    try {
      const res = await user.createMemory({
        content: newMemoryText.trim(),
        category: newMemoryCategory,
      });
      if (res.data) setMemories((prev) => [res.data, ...prev]);
      setNewMemoryText("");
    } finally {
      setAddingMemory(false);
    }
  };

  const toggleItem = (list: string[], setList: (v: string[]) => void, item: string) => {
    setList(list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);
  };

  const handleSave = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      await user.updateCaseMemoryPreference({
        enabled: memoryEnabled,
        case_types: selectedCaseTypes,
        court_types: selectedCourtTypes,
        courts: selectedCourts,
      });
      setSavedCaseMemorySnapshot(
        JSON.stringify({
          enabled: memoryEnabled,
          case_types: [...selectedCaseTypes].sort(),
          court_types: [...selectedCourtTypes].sort(),
          courts: [...selectedCourts].sort(),
        })
      );
      setFeedback({ type: "success", msg: "Case memory preferences saved successfully" });
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        msg: err instanceof Error ? err.message : "Failed to save case memory preferences",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="h-screen flex flex-col bg-sutra-bg text-sutra-ink overflow-hidden">
      <TopBar onMobileSidebarToggle={() => setSidebarOpen((v) => !v)} />
      <div className="flex flex-1 min-h-0">
        <AppSidebar mobileOpen={sidebarOpen} onMobileClose={() => setSidebarOpen(false)} />
        <main className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="max-w-3xl mx-auto">
            <div className="mb-6">
              {activeSection !== "menu" && (
                <button
                  type="button"
                  onClick={() => {
                    const currentSnapshot = JSON.stringify({
                      enabled: memoryEnabled,
                      case_types: [...selectedCaseTypes].sort(),
                      court_types: [...selectedCourtTypes].sort(),
                      courts: [...selectedCourts].sort(),
                    });
                    const hasUnsavedCaseMemory =
                      activeSection === "case-memory" &&
                      savedCaseMemorySnapshot !== "" &&
                      currentSnapshot !== savedCaseMemorySnapshot;
                    const hasUnsavedPersonal =
                      activeSection === "personal-library" &&
                      (newDocTitle.trim() !== "" || newDocContent.trim() !== "");
                    const hasUnsavedMemory =
                      activeSection === "my-memory" &&
                      (newMemoryText.trim() !== "" || editingMemoryId !== null);

                    if (
                      (hasUnsavedCaseMemory || hasUnsavedPersonal || hasUnsavedMemory) &&
                      !window.confirm("You have unsaved changes. Discard them and go back?")
                    ) {
                      return;
                    }
                    setFeedback(null);
                    setActiveSection("menu");
                  }}
                  className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-navy hover:underline mb-3"
                >
                  ← Back to Settings
                </button>
              )}
              <h1 className="text-[28px] font-bold tracking-tight mb-1">
                {activeSection === "menu"
                  ? "Settings"
                  : activeSection === "case-memory"
                    ? "Case Memory Preferences"
                    : activeSection === "personal-library"
                      ? "Personal Encrypted Library"
                      : "My Memory"}
              </h1>
              <p className="text-[14px] text-sutra-ink-2">
                {activeSection === "menu"
                  ? "Manage your case memory preferences, personal encrypted library, and what Sutra remembers."
                  : activeSection === "case-memory"
                    ? "Choose case types, court levels, or courts from the Library."
                    : activeSection === "personal-library"
                      ? "Build your own encrypted memory base for AI chat."
                      : "View, pin, or remove what Sutra remembers about your preferences."}
              </p>
            </div>

            {activeSection === "menu" && (
              <div className="border border-stone-200 rounded-xl bg-white divide-y divide-stone-100 overflow-hidden">
                {[
                  {
                    id: "case-memory" as const,
                    title: "Case Memory Preferences",
                    desc: "Scope AI chat to specific Library case types, court levels, and courts.",
                    badge: memoryEnabled ? "Enabled" : "Disabled",
                    comingSoon: false,
                  },
                  {
                    id: "personal-library" as const,
                    title: "Build Own Memory Base (Personal Encrypted Library)",
                    desc: "Store private notes, precedents, and excerpts encrypted with your personal key.",
                    badge: IS_PROD ? "Coming Soon" : `${personalDocs.length} items`,
                    comingSoon: IS_PROD,
                  },
                  {
                    id: "my-memory" as const,
                    title: "My Memory (What Sutra Remembers)",
                    desc: "See what Sutra has learned about your preferences, pin or delete items.",
                    badge: IS_PROD ? "Coming Soon" : `${memories.length} memories`,
                    comingSoon: IS_PROD,
                  },
                ].map((row) => (
                  <button
                    key={row.id}
                    type="button"
                    disabled={row.comingSoon}
                    onClick={() => {
                      if (!row.comingSoon) setActiveSection(row.id);
                    }}
                    className={`w-full text-left px-5 py-4 transition-colors flex items-center justify-between gap-4 ${
                      row.comingSoon
                        ? "opacity-60 cursor-not-allowed bg-stone-50/60"
                        : "hover:bg-stone-50"
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-[15px] font-semibold text-stone-900">{row.title}</p>
                      <p className="text-[13px] text-stone-500 mt-0.5">{row.desc}</p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-[12px] px-2.5 py-0.5 rounded-full bg-stone-100 text-stone-700 font-medium">
                        {row.badge}
                      </span>
                      <span className="text-stone-400 text-[16px]">→</span>
                    </div>
                  </button>
                ))}
              </div>
            )}

            {activeSection === "case-memory" && (loading ? (
              <div className="border border-stone-200 rounded-xl p-6 bg-white animate-pulse space-y-4">
                <div className="h-5 w-48 bg-stone-200 rounded" />
                <div className="h-4 w-72 bg-stone-100 rounded" />
                <div className="h-32 bg-stone-100 rounded" />
              </div>
            ) : (
              <section className="border border-stone-200 rounded-xl p-6 bg-white">
                <div className="flex items-start justify-between gap-4 mb-5">
                  <div>
                    <h2 className="text-[16px] font-semibold text-stone-900">
                      Case Memory Preferences
                    </h2>
                    <p className="text-[13px] text-stone-500 mt-0.5">
                      Choose case types, court levels, or courts from the Library. When enabled, your AI chats will scope case-law context to your selections.
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <span className="text-[13px] font-medium text-stone-700">
                      {memoryEnabled ? "Enabled" : "Disabled"}
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={memoryEnabled}
                      aria-label="Toggle Case Memory Preferences"
                      onClick={() => setMemoryEnabled((v) => !v)}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-navy focus:ring-offset-2 ${
                        memoryEnabled ? "bg-navy" : "bg-stone-300"
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                          memoryEnabled ? "translate-x-5" : "translate-x-0"
                        }`}
                      />
                    </button>
                  </div>
                </div>

                <div
                  className={`space-y-5 transition-all duration-200 ${
                    memoryEnabled
                      ? "opacity-100"
                      : "opacity-45 blur-[1px] pointer-events-none select-none"
                  }`}
                >
                  {availableCaseTypes.length > 0 && (
                    <div>
                      <h3 className="text-[12px] font-semibold uppercase tracking-wider text-stone-500 mb-2">
                        Case Types ({selectedCaseTypes.length} selected)
                      </h3>
                      <div className="flex flex-wrap gap-2">
                        {availableCaseTypes.map((ct) => {
                          const active = selectedCaseTypes.includes(ct);
                          return (
                            <button
                              key={ct}
                              type="button"
                              onClick={() => toggleItem(selectedCaseTypes, setSelectedCaseTypes, ct)}
                              className={`px-3 py-1.5 rounded-lg text-[13px] border transition-colors ${
                                active
                                  ? "bg-navy text-white border-navy font-medium"
                                  : "bg-white text-stone-700 border-stone-200 hover:bg-stone-50"
                              }`}
                            >
                              {ct}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {availableCourtTypes.length > 0 && (
                    <div>
                      <h3 className="text-[12px] font-semibold uppercase tracking-wider text-stone-500 mb-2">
                        Court Levels ({selectedCourtTypes.length} selected)
                      </h3>
                      <div className="flex flex-wrap gap-2">
                        {availableCourtTypes.map((ct) => {
                          const active = selectedCourtTypes.includes(ct);
                          return (
                            <button
                              key={ct}
                              type="button"
                              onClick={() => toggleItem(selectedCourtTypes, setSelectedCourtTypes, ct)}
                              className={`px-3 py-1.5 rounded-lg text-[13px] border transition-colors ${
                                active
                                  ? "bg-navy text-white border-navy font-medium"
                                  : "bg-white text-stone-700 border-stone-200 hover:bg-stone-50"
                              }`}
                            >
                              {ct}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {availableCourts.length > 0 && (
                    <div>
                      <h3 className="text-[12px] font-semibold uppercase tracking-wider text-stone-500 mb-2">
                        Specific Courts ({selectedCourts.length} selected)
                      </h3>
                      <div className="max-h-48 overflow-y-auto border border-stone-200 rounded-lg divide-y divide-stone-100">
                        {availableCourts.map((c) => (
                          <label
                            key={c}
                            className="flex items-center gap-3 px-3 py-2 hover:bg-stone-50 cursor-pointer text-[13px]"
                          >
                            <input
                              type="checkbox"
                              checked={selectedCourts.includes(c)}
                              onChange={() => toggleItem(selectedCourts, setSelectedCourts, c)}
                              className="h-4 w-4 rounded border-stone-300 text-stone-900 focus:ring-stone-900"
                            />
                            <span className="font-medium text-stone-800 truncate flex-1">
                              {c}
                            </span>
                          </label>
                        ))}
                      </div>
                    </div>
                  )}

                  {availableCaseTypes.length === 0 && availableCourtTypes.length === 0 && availableCourts.length === 0 && (
                    <p className="text-[13px] text-stone-500">
                      No published library case types or courts found yet.
                    </p>
                  )}
                </div>

                {feedback && (
                  <p
                    className={`text-[13px] mt-4 ${
                      feedback.type === "success" ? "text-green-700" : "text-red-700"
                    }`}
                  >
                    {feedback.msg}
                  </p>
                )}

                <div className="flex justify-end mt-5">
                  <Button loading={saving} onClick={handleSave}>
                    {saving ? "Saving..." : "Save Case Memory"}
                  </Button>
                </div>
              </section>
            ))}

            {/* Personal Encrypted Library */}
            {activeSection === "personal-library" && (
            <section className="border border-stone-200 rounded-xl p-6 bg-white">
              <h2 className="text-[16px] font-semibold text-stone-900">
                Personal Encrypted Library
              </h2>
              <p className="text-[13px] text-stone-500 mt-0.5 mb-4">
                Store private notes, precedents, or research encrypted with your personal key. Sutra mixes these into your AI chat context automatically.
              </p>
              <div className="space-y-2.5 mb-5">
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="text"
                    value={newDocTitle}
                    onChange={(e) => setNewDocTitle(e.target.value)}
                    placeholder="Note or document title..."
                    className="flex-1 border border-stone-200 rounded-lg px-3 py-2 text-[13px] outline-none focus:border-navy"
                  />
                  <select
                    value={newDocType}
                    onChange={(e) => setNewDocType(e.target.value)}
                    className="border border-stone-200 rounded-lg px-3 py-2 text-[13px] bg-white outline-none focus:border-navy"
                  >
                    <option value="note">Personal Note</option>
                    <option value="precedent">Precedent</option>
                    <option value="template">Draft Template</option>
                    <option value="research">Research Excerpt</option>
                  </select>
                </div>
                <textarea
                  rows={3}
                  value={newDocContent}
                  onChange={(e) => setNewDocContent(e.target.value)}
                  placeholder="Private legal notes, excerpts, or arguments..."
                  className="w-full border border-stone-200 rounded-lg px-3 py-2 text-[13px] outline-none focus:border-navy"
                />
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-stone-200 bg-stone-50 hover:bg-stone-100 cursor-pointer text-[13px] font-medium text-stone-700">
                    <input
                      type="file"
                      accept=".pdf,.txt,.md"
                      onChange={handleUploadDoc}
                      disabled={uploadingDoc}
                      className="hidden"
                    />
                    <span>{uploadingDoc ? "Extracting & Encrypting..." : "Upload PDF / TXT / MD"}</span>
                  </label>
                  <Button loading={addingDoc} onClick={handleAddDoc}>
                    {addingDoc ? "Encrypting..." : "Add Note"}
                  </Button>
                </div>
              </div>
              {personalDocs.length > 0 && (
                <div className="space-y-2.5">
                  {feedback && (
                    <div
                      className={`text-[13px] font-medium px-3 py-2 rounded-lg border ${
                        feedback.type === "success"
                          ? "bg-green-50 border-green-200 text-green-700"
                          : "bg-red-50 border-red-200 text-red-700"
                      }`}
                    >
                      {feedback.msg}
                    </div>
                  )}
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={docSearch}
                      onChange={(e) => setDocSearch(e.target.value)}
                      placeholder="Search your personal library..."
                      className="flex-1 border border-stone-200 rounded-lg px-3 py-2 text-[13px] outline-none focus:border-navy"
                    />
                    {personalDocs.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          if (expandedDocIds.size >= personalDocs.length) {
                            setExpandedDocIds(new Set());
                          } else {
                            setExpandedDocIds(new Set(personalDocs.map((d) => d.id)));
                          }
                        }}
                        className="shrink-0 px-3 py-2 rounded-lg border border-stone-200 bg-white text-[12px] font-semibold text-navy hover:bg-stone-50 transition-colors"
                      >
                        {expandedDocIds.size >= personalDocs.length ? "Collapse All" : "Expand All"}
                      </button>
                    )}
                  </div>
                  <div className="divide-y divide-stone-100 border border-stone-200 rounded-lg">
                    {personalDocs
                      .filter((d) => {
                        const q = docSearch.trim().toLowerCase();
                        return !q || d.title.toLowerCase().includes(q) || d.content.toLowerCase().includes(q);
                      })
                      .slice(0, visibleDocsCount)
                      .map((doc) => {
                        const isExpanded = expandedDocIds.has(doc.id);
                        return (
                          <div key={doc.id} className="p-3 flex flex-col gap-2">
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2">
                                  <span className="text-[10.5px] uppercase tracking-wider font-semibold px-2 py-0.5 rounded bg-tint text-navy">
                                    {doc.doc_type}
                                  </span>
                                  <p className="text-[13px] font-semibold text-stone-800 truncate">{doc.title}</p>
                                </div>
                                {!isExpanded && (
                                  <p className="text-[12.5px] text-stone-500 line-clamp-2 mt-1">{doc.content}</p>
                                )}
                              </div>
                              <div className="flex items-center gap-2.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedDocIds((prev) => {
                                      const next = new Set(prev);
                                      if (next.has(doc.id)) next.delete(doc.id);
                                      else next.add(doc.id);
                                      return next;
                                    })
                                  }
                                  className="text-[12px] font-medium text-navy hover:underline"
                                >
                                  {isExpanded ? "Hide" : "View"}
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await user.deletePersonalLibraryDoc(doc.id);
                                    setPersonalDocs((prev) => prev.filter((d) => d.id !== doc.id));
                                  }}
                                  className="text-[12px] text-red-600 hover:underline"
                                >
                                  Delete
                                </button>
                              </div>
                            </div>
                            {isExpanded && (
                              <div className="rounded-lg bg-stone-50 border border-stone-200 p-3 text-[12.5px] text-stone-700 whitespace-pre-wrap leading-relaxed max-h-72 overflow-y-auto">
                                {doc.content}
                              </div>
                            )}
                          </div>
                        );
                      })}
                  </div>
                  <div ref={docsSentinelRef} className="h-2" />
                </div>
              )}
            </section>
            )}

            {/* My Memory (What Sutra Remembers) */}
            {activeSection === "my-memory" && (
            <section className="border border-stone-200 rounded-xl p-6 bg-white">
              <h2 className="text-[16px] font-semibold text-stone-900">
                My Memory (What Sutra Remembers)
              </h2>
              <p className="text-[13px] text-stone-500 mt-0.5 mb-4">
                Encrypted memories learned from your preferences and chats. Pin important ones or remove anything you don&apos;t want remembered.
              </p>
              <div className="flex flex-col sm:flex-row gap-2 mb-4">
                <select
                  value={newMemoryCategory}
                  onChange={(e) => setNewMemoryCategory(e.target.value)}
                  className="border border-stone-200 rounded-lg px-3 py-2 text-[13px] bg-white outline-none focus:border-navy"
                >
                  <option value="preference">Preference</option>
                  <option value="fact">Key Fact</option>
                  <option value="style">Drafting Style</option>
                  <option value="authority">Legal Authority</option>
                </select>
                <input
                  type="text"
                  value={newMemoryText}
                  onChange={(e) => setNewMemoryText(e.target.value)}
                  placeholder="e.g. Always cite Supreme Court constitution bench judgments..."
                  className="flex-1 border border-stone-200 rounded-lg px-3 py-2 text-[13px] outline-none focus:border-navy"
                />
                <Button loading={addingMemory} onClick={handleAddMemory}>
                  {addingMemory ? "Saving..." : "Remember"}
                </Button>
              </div>
              {memories.length === 0 ? (
                <p className="text-[13px] text-stone-500">No memories saved yet.</p>
              ) : (
                <div className="space-y-2.5">
                  <input
                    type="text"
                    value={memorySearch}
                    onChange={(e) => setMemorySearch(e.target.value)}
                    placeholder="Search memories..."
                    className="w-full border border-stone-200 rounded-lg px-3 py-2 text-[13px] outline-none focus:border-navy"
                  />
                  <div className="divide-y divide-stone-100 border border-stone-200 rounded-lg">
                    {memories
                      .filter((m) => {
                        const q = memorySearch.trim().toLowerCase();
                        return !q || m.content.toLowerCase().includes(q) || m.category.toLowerCase().includes(q);
                      })
                      .slice(0, visibleMemoriesCount)
                      .map((m) => (
                        <div key={m.id} className="p-3 flex items-center justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <span className="text-[10.5px] uppercase tracking-wider font-semibold px-2 py-0.5 rounded bg-tint text-navy mr-2">
                              {m.category}
                            </span>
                            {editingMemoryId === m.id ? (
                              <input
                                type="text"
                                value={editingMemoryText}
                                onChange={(e) => setEditingMemoryText(e.target.value)}
                                className="mt-1.5 w-full border border-stone-300 rounded px-2.5 py-1 text-[13px] outline-none focus:border-navy"
                              />
                            ) : (
                              <span className="text-[13px] text-stone-800">{m.content}</span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {editingMemoryId === m.id ? (
                              <>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    if (!editingMemoryText.trim()) return;
                                    const res = await user.updateMemory(m.id, { content: editingMemoryText.trim() });
                                    if (res.data) {
                                      setMemories((prev) => prev.map((x) => (x.id === m.id ? res.data : x)));
                                    }
                                    setEditingMemoryId(null);
                                  }}
                                  className="text-[12px] font-semibold text-navy hover:underline"
                                >
                                  Save
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingMemoryId(null)}
                                  className="text-[12px] text-stone-500 hover:underline"
                                >
                                  Cancel
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingMemoryId(m.id);
                                    setEditingMemoryText(m.content);
                                  }}
                                  className="text-[12px] text-stone-600 hover:underline"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const res = await user.updateMemory(m.id, { pinned: !m.pinned });
                                    if (res.data) {
                                      setMemories((prev) => prev.map((x) => (x.id === m.id ? res.data : x)));
                                    }
                                  }}
                                  className={`text-[12px] px-2 py-0.5 rounded border ${
                                    m.pinned
                                      ? "bg-navy text-white border-navy"
                                      : "bg-white text-stone-600 border-stone-200"
                                  }`}
                                >
                                  {m.pinned ? "Pinned" : "Pin"}
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await user.deleteMemory(m.id);
                                    setMemories((prev) => prev.filter((x) => x.id !== m.id));
                                  }}
                                  className="text-[12px] text-red-600 hover:underline"
                                >
                                  Delete
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      ))}
                  </div>
                  <div ref={memoriesSentinelRef} className="h-2" />
                </div>
              )}
            </section>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
