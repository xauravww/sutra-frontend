"use client";

import { useState, useEffect, useCallback } from "react";
import TopBar from "@/components/TopBar";
import AppSidebar from "@/components/AppSidebar";
import Link from "next/link";
import Markdown from "react-markdown";
import Button, { Spinner } from "@/components/ui/Button";
import { judicialCases, aiChat, type JudicialCase, type ChatMessage } from "@/lib/api";
import { useNotify } from "@/components/ui/Notify";

export default function CasesPage() {
  const { toast, confirm } = useNotify();
  const [cases, setCases] = useState<JudicialCase[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [showNew, setShowNew] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newCaseNumber, setNewCaseNumber] = useState("");
  const [creating, setCreating] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  // Sutra AI Chat state
  const [activeView, setActiveView] = useState<"chat" | "cases">("chat");
  const [activeSessionId, setActiveSessionId] = useState<number | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [sendingChat, setSendingChat] = useState(false);
  const [streamingText, setStreamingText] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const handleSelectSession = async (sessionId: number | null) => {
    setActiveSessionId(sessionId);
    if (sessionId === null) {
      setMessages([]);
      return;
    }
    try {
      const res = await aiChat.getMessages(sessionId);
      setMessages(res.data ?? []);
    } catch {
      setMessages([]);
    }
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = chatInput.trim();
    if (!text || sendingChat) return;
    setSendingChat(true);
    setChatInput("");
    const optimisticMsg: ChatMessage = {
      id: Date.now(),
      role: "user",
      content: text,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticMsg]);
    try {
      let sid = activeSessionId;
      if (sid === null) {
        const created = await aiChat.createSession(text.slice(0, 60));
        sid = created.data.id;
        setActiveSessionId(sid);
        setRefreshKey((k) => k + 1);
      }
      let accumulated = "";
      let finalMsg: ChatMessage | undefined;
      await aiChat.sendMessageStream(
        sid,
        text,
        (chunk) => {
          accumulated += chunk;
          setStreamingText(accumulated);
        },
        (assistantMsg) => {
          finalMsg = assistantMsg;
        }
      );
      setStreamingText(null);
      if (finalMsg) {
        setMessages((prev) => [...prev, finalMsg!]);
      } else if (accumulated) {
        setMessages((prev) => [
          ...prev,
          {
            id: Date.now() + 1,
            role: "assistant",
            content: accumulated,
            created_at: new Date().toISOString(),
          },
        ]);
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to send message", "error");
    } finally {
      setSendingChat(false);
      setStreamingText(null);
    }
  };

  const fetchCases = useCallback(() => {
    judicialCases
      .list()
      .then((res) => setCases(Array.isArray(res.data) ? res.data : []))
      .catch(() => setCases([]))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    fetchCases();
  }, [fetchCases]);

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
    <div className="h-dvh flex flex-col overflow-hidden">
      <TopBar />
      <div className="flex flex-1 min-h-0">
        <AppSidebar
          activeSessionId={activeSessionId}
          onSelectSession={handleSelectSession}
          activeView={activeView}
          onSelectView={setActiveView}
          refreshKey={refreshKey}
        />
        <main id="main-content" tabIndex={-1} className="flex-1 min-w-0 flex flex-col overflow-y-auto">
          {activeView === "chat" ? (
            <div className="flex-1 flex flex-col max-w-[820px] w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 min-h-0">
          {activeSessionId !== null || messages.length > 0 ? (
            <div className="flex-1 flex flex-col min-h-0">
              <div className="flex-1 overflow-y-auto space-y-4 mb-6">
                {messages.map((m) => (
                  <div
                    key={m.id}
                    className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`max-w-[80%] rounded-2xl px-4 py-3 text-[14.5px] leading-relaxed ${
                        m.role === "user"
                          ? "bg-navy text-white whitespace-pre-wrap"
                          : "bg-white border border-sutra-line text-sutra-ink chat-markdown"
                      }`}
                    >
                      {m.role === "user" ? m.content : <Markdown>{m.content}</Markdown>}
                    </div>
                  </div>
                ))}
                {(sendingChat || streamingText !== null) && (
                  <div className="flex justify-start">
                    <div className="max-w-[80%] rounded-2xl px-4 py-3 text-[14.5px] leading-relaxed bg-white border border-sutra-line text-sutra-ink chat-markdown">
                      {streamingText ? (
                        <Markdown>{streamingText}</Markdown>
                      ) : (
                        <span className="inline-block w-2 h-4 bg-navy/70 animate-pulse align-middle" />
                      )}
                    </div>
                  </div>
                )}
              </div>

              <form onSubmit={handleSendChat} className="flex items-center gap-2 bg-white border border-sutra-line rounded-full px-4 py-2 shadow-sm">
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Ask Sutra"
                  className="flex-1 bg-transparent border-0 text-[15px] text-sutra-ink placeholder:text-sutra-ink-3 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!chatInput.trim() || sendingChat}
                  aria-label="Send message"
                  className="w-8 h-8 rounded-full bg-navy text-white grid place-items-center disabled:opacity-40 cursor-pointer"
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
                    <line x1="12" y1="19" x2="12" y2="5" />
                    <polyline points="5 12 12 5 19 12" />
                  </svg>
                </button>
              </form>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center py-10">
              <h1 className="text-[24px] sm:text-[30px] font-semibold tracking-tight text-sutra-ink text-center mb-6">
                What&apos;s on the agenda today?
              </h1>
              <form onSubmit={handleSendChat} className="w-full max-w-[680px] flex items-center gap-2 bg-white border border-sutra-line rounded-full px-4 py-2.5 shadow-sm mb-8">
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Ask Sutra"
                  className="flex-1 bg-transparent border-0 text-[15px] text-sutra-ink placeholder:text-sutra-ink-3 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!chatInput.trim() || sendingChat}
                  aria-label="Send message"
                  className="w-8 h-8 rounded-full bg-navy text-white grid place-items-center disabled:opacity-40 cursor-pointer"
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
                    <line x1="12" y1="19" x2="12" y2="5" />
                    <polyline points="5 12 12 5 19 12" />
                  </svg>
                </button>
              </form>
            </div>
          )}

            </div>
          ) : (
            <div className="max-w-[940px] w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-21">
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
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. State vs. Accused Name"
                  className="w-full h-11 rounded-lg border border-sutra-line bg-white px-3.5 text-[16px] text-sutra-ink outline-none focus:border-navy"
                />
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
              <Button loading={creating} onClick={handleCreate}>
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
            filtered.map((c) => (
              <article
                key={c.id}
                className="relative bg-white border border-sutra-line rounded-2xl p-4 sm:p-[26px_28px_24px] overflow-hidden transition-colors hover:border-[#C7D0DC] group"
              >
                {/* Left accent bar */}
                <div className="absolute left-0 top-0 bottom-0 w-1 bg-navy transform scale-y-0 origin-top transition-transform group-hover:scale-y-100" />

                <div className="flex items-center justify-between gap-2 sm:gap-3.5 mb-2.5 sm:mb-3.5">
                  <span className="text-[13px] sm:text-[15px] font-bold text-navy tracking-wider bg-tint border border-tint-2 py-1 sm:py-1.5 px-2.5 sm:px-3.5 rounded-[8px] sm:rounded-[9px]">
                    JC-{String(c.id).padStart(4, "0")}
                  </span>
                  <StatusBadge status={c.status} hasDocument={Boolean(c.pdf_filename)} documentsAnalyzed={c.documents_analyzed} />
                </div>

                <h2 className="text-[18px] sm:text-[22px] font-bold leading-snug tracking-tight mb-1.5 sm:mb-2 break-words [overflow-wrap:anywhere]">
                  {c.title}
                </h2>

                {c.case_number && (
                  <p className="text-[13px] sm:text-[15px] text-sutra-ink-2 mb-3">
                    Case No: <span className="font-semibold">{c.case_number}</span>
                  </p>
                )}

                <div className="flex items-center justify-between gap-3 flex-wrap mt-3">
                  <span className="text-[13px] sm:text-[16px] text-sutra-ink-2">
                    {c.pdf_filename && (
                      <>
                        <b className="text-sutra-ink font-bold">{c.pdf_filename}</b>
                        {c.page_count && <span> · {c.page_count}p</span>}
                        &nbsp;·&nbsp;
                      </>
                    )}
                    {new Date(c.created_at).toLocaleDateString("en-IN", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                  </span>
                  <div className="flex items-center gap-2">
                    <Link
                      href={`/cases/${c.id}`}
                      className="inline-flex items-center gap-1.5 sm:gap-2 bg-white text-navy border-2 border-navy rounded-xl text-[14px] sm:text-[16px] font-bold px-3 sm:px-5 py-2 sm:py-2.5 min-h-[40px] sm:min-h-[46px] transition-colors hover:bg-navy hover:text-white no-underline"
                    >
                      Open
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="w-4 h-4 sm:w-[19px] sm:h-[19px]">
                        <path d="M5 12h14M13 6l6 6-6 6" />
                      </svg>
                    </Link>
                    <button
                      onClick={() => handleDelete(c.id)}
                      disabled={deletingId === c.id}
                      title="Delete case"
                      className="w-[40px] h-[40px] sm:w-[46px] sm:h-[46px] flex-none border border-sutra-line rounded-xl bg-white text-sutra-ink-3 grid place-items-center cursor-pointer hover:border-red-300 hover:text-red-600 hover:bg-red-50 transition-colors disabled:opacity-40 disabled:cursor-default"
                    >
                      {deletingId === c.id ? (
                        <Spinner className="w-4 h-4" />
                      ) : (
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" className="w-4 h-4 sm:w-5 sm:h-5">
                          <path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
                          <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                        </svg>
                      )}
                    </button>
                  </div>
                </div>
              </article>
            ))
          )}
        </div>
        </>}
            </div>
          )}
        </main>
      </div>
    </div>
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
