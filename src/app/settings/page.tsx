"use client";

import { useState, useEffect, useCallback } from "react";
import { user } from "@/lib/api";
import Button from "@/components/ui/Button";
import AppSidebar from "@/components/AppSidebar";
import TopBar from "@/components/TopBar";

export default function SettingsPage() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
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
      }
    } catch {
      setFeedback({ type: "error", msg: "Failed to load case memory preferences" });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPreferences();
  }, [fetchPreferences]);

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
      <TopBar />
      <div className="flex flex-1 min-h-0">
        <AppSidebar mobileOpen={sidebarOpen} onMobileClose={() => setSidebarOpen(false)} />
        <main className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="max-w-3xl mx-auto">
            <div className="mb-6">
              <h1 className="text-[28px] font-bold tracking-tight mb-1">Settings</h1>
              <p className="text-[14px] text-sutra-ink-2">
                Configure your Case Memory Preferences from the Library for AI chat.
              </p>
            </div>

            {loading ? (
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
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
