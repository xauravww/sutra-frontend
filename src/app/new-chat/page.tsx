"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import TopBar from "@/components/TopBar";
import AppSidebar from "@/components/AppSidebar";
import { aiChat, isAbortError, user as userApi, type ChatMessage } from "@/lib/api";
import { useNotify } from "@/components/ui/Notify";

type StreamPhase = "idle" | "waiting" | "streaming" | "error";

interface StreamFailure {
  /** Human readable reason, safe to show as is. */
  message: string;
  /** The prompt to send again when the user retries. */
  prompt: string;
  /** Text that arrived before the failure, kept so nothing is lost. */
  partial: string;
  /**
   * True when the server already stored the user message. The retry then asks
   * for a new answer only, so the question is not duplicated in the history.
   */
  retry: boolean;
}

function localAssistant(content: string): ChatMessage {
  return {
    id: -Date.now(),
    role: "assistant",
    content,
    created_at: new Date().toISOString(),
  };
}

function NewChatContent() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { toast } = useNotify();
  const searchParams = useSearchParams();
  const initialSession = searchParams.get("session");

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace("/login");
    }
  }, [authLoading, user, router]);

  const [activeSessionId, setActiveSessionId] = useState<number | null>(
    initialSession ? Number(initialSession) : null
  );
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [caseMemoryScope, setCaseMemoryScope] = useState<{ enabled: boolean; count: number } | null>(null);

  useEffect(() => {
    userApi
      .getCaseMemoryPreference()
      .then((res) => {
        const pref = res.data?.preference;
        if (pref?.enabled) {
          const count =
            (pref.case_types?.length ?? 0) +
            (pref.court_types?.length ?? 0) +
            (pref.courts?.length ?? 0);
          setCaseMemoryScope({ enabled: true, count });
        }
      })
      .catch(() => {
        // Non-critical indicator
      });
  }, []);
  const [chatInput, setChatInput] = useState("");
  const [attachedPdf, setAttachedPdf] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [sendingChat, setSendingChat] = useState(false);
  const [streamPhase, setStreamPhase] = useState<StreamPhase>("idle");
  const [streamingText, setStreamingText] = useState<string | null>(null);
  const [streamFailure, setStreamFailure] = useState<StreamFailure | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [savedMemoryIds, setSavedMemoryIds] = useState<Set<number>>(() => new Set());
  const [savingMemoryId, setSavingMemoryId] = useState<number | null>(null);
  const [exportingFormat, setExportingFormat] = useState<"pdf" | "md" | "txt" | null>(null);

  // One in-flight stream at a time. Aborting the controller stops the request.
  const abortRef = useRef<AbortController | null>(null);
  const sessionRef = useRef<number | null>(activeSessionId);
  // Text is accumulated in a ref and painted once per frame. Re-rendering the
  // whole list on every token made long answers stutter.
  const pendingTextRef = useRef("");
  const frameRef = useRef<number | null>(null);
  const userPersistedRef = useRef(false);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const stickToBottomRef = useRef(true);

  const paint = useCallback(() => {
    frameRef.current = null;
    setStreamingText(pendingTextRef.current);
  }, []);

  const schedulePaint = useCallback(() => {
    if (frameRef.current !== null) return;
    frameRef.current = requestAnimationFrame(paint);
  }, [paint]);

  const stopPaint = useCallback(() => {
    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }
  }, []);

  const resetStreamState = useCallback(() => {
    stopPaint();
    pendingTextRef.current = "";
    userPersistedRef.current = false;
    setStreamingText(null);
    setStreamFailure(null);
    setStreamPhase("idle");
  }, [stopPaint]);

  const handleSelectSession = useCallback(
    async (sessionId: number | null) => {
      abortRef.current?.abort();
      abortRef.current = null;
      resetStreamState();
      setSendingChat(false);
      setActiveSessionId(sessionId);
      sessionRef.current = sessionId;
      stickToBottomRef.current = true;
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
    },
    [resetStreamState]
  );

  // The session id arrives through the URL on first render, so it is already in
  // state; only the history has to be fetched.
  useEffect(() => {
    if (!initialSession) return;
    const id = Number(initialSession);
    if (Number.isNaN(id)) return;

    let cancelled = false;
    sessionRef.current = id;
    aiChat
      .getMessages(id)
      .then((res) => {
        if (!cancelled) setMessages(res.data ?? []);
      })
      .catch(() => {
        if (!cancelled) setMessages([]);
      });

    return () => {
      cancelled = true;
    };
  }, [initialSession]);

  // Never leave a request running after the page is gone.
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    };
  }, []);

  // Follow the answer while it streams, but only when the reader is already at
  // the bottom. Scrolling up to read earlier text must not be fought.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !stickToBottomRef.current) return;
    el.scrollTop = el.scrollHeight;
  }, [messages, streamingText, streamPhase]);

  const handleScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    stickToBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 96;
  }, []);

  const handleStop = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
  }, []);

  /**
   * Run one turn of the conversation.
   *
   * `retry` asks the backend for a fresh answer to a question it already
   * stored. On success the local list is reconciled with the server, which
   * also repairs any rows left over from the failed attempt.
   */
  const runStream = useCallback(
    async (prompt: string, sessionId: number, retry: boolean) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      stopPaint();
      pendingTextRef.current = "";
      userPersistedRef.current = false;
      setStreamingText(null);
      setStreamFailure(null);
      setStreamPhase("waiting");
      setSendingChat(true);
      stickToBottomRef.current = true;

      let text = "";
      try {
        const result = await aiChat.sendMessageStream(sessionId, prompt, {
          pdf: attachedPdf ?? undefined,
          signal: controller.signal,
          retry,
          onUserMessage: () => {
            userPersistedRef.current = true;
          },
          onChunk: (delta) => {
            pendingTextRef.current += delta;
            setStreamPhase("streaming");
            schedulePaint();
          },
        });

        stopPaint();
        text = result.content;
        pendingTextRef.current = text;

        // The reader may have switched sessions while this ran. Never append
        // into a list that no longer belongs to this session.
        if (sessionRef.current === sessionId && (result.assistantMessage || text)) {
          const final = result.assistantMessage ?? localAssistant(text);
          setMessages((prev) => [...prev, final]);
        }

        setStreamingText(null);
        setStreamPhase("idle");

        if (retry) {
          // Make the list match the database after a recovered failure.
          aiChat
            .getMessages(sessionId)
            .then((res) => {
              if (sessionRef.current === sessionId) setMessages(res.data ?? []);
            })
            .catch(() => {
              // keep the locally appended answer
            });
        }
      } catch (err) {
        stopPaint();
        const partial = pendingTextRef.current;

        if (sessionRef.current !== sessionId) {
          // The stream was cancelled because the reader moved on.
          return;
        }

        if (isAbortError(err)) {
          // Stopped by the user: keep what arrived instead of dropping it.
          if (partial) setMessages((prev) => [...prev, localAssistant(partial)]);
          pendingTextRef.current = "";
          setStreamingText(null);
          setStreamFailure(null);
          setStreamPhase("idle");
          return;
        }

        const message =
          err instanceof Error && err.message
            ? err.message
            : "The response could not be completed. Please retry.";
        setStreamingText(partial || null);
        setStreamFailure({
          message,
          prompt,
          partial,
          // Received text proves the server stored the question already.
          retry: userPersistedRef.current || partial.length > 0,
        });
        setStreamPhase("error");
      } finally {
        if (abortRef.current === controller) abortRef.current = null;
        setSendingChat(false);
      }
    },
    [schedulePaint, stopPaint]
  );

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = chatInput.trim();
    if (!text || sendingChat) return;

    setChatInput("");
    setAttachedPdf(null);
    setStreamFailure(null);

    const optimisticMsg: ChatMessage = {
      id: Date.now(),
      role: "user",
      content: text,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticMsg]);

    let sid = activeSessionId;
    if (sid === null) {
      setSendingChat(true);
      try {
        const created = await aiChat.createSession(text.slice(0, 60));
        sid = created.data.id;
        setActiveSessionId(sid);
        sessionRef.current = sid;
        setRefreshKey((k) => k + 1);
      } catch (err) {
        // Nothing reached the server, so drop the optimistic question and give
        // the text back instead of leaving a message that will never be answered.
        setMessages((prev) => prev.filter((m) => m.id !== optimisticMsg.id));
        setChatInput(text);
        setSendingChat(false);
        toast(
          err instanceof Error ? err.message : "Could not start a new chat",
          "error"
        );
        return;
      }
    }

    await runStream(text, sid, false);
  };

  const handleRetry = useCallback(() => {
    const failure = streamFailure;
    const sid = activeSessionId;
    if (!failure || sid === null) return;
    void runStream(failure.prompt, sid, failure.retry);
  }, [activeSessionId, runStream, streamFailure]);

  const handleCopy = useCallback(async (id: number, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1800);
    } catch {
      toast("Could not copy message", "error");
    }
  }, [toast]);

  const handleSaveToMemory = useCallback(async (id: number, text: string) => {
    if (savingMemoryId !== null || savedMemoryIds.has(id)) return;
    setSavingMemoryId(id);
    try {
      const firstLine = text.split("\n").find((l) => l.trim().length > 0)?.trim() ?? "Saved from chat";
      const title = firstLine.length > 60 ? `${firstLine.slice(0, 57)}...` : firstLine;
      await userApi.createPersonalLibraryDoc({
        title,
        content: text,
        doc_type: "note",
      });
      setSavedMemoryIds((prev) => new Set(prev).add(id));
      toast("Saved to Personal Encrypted Library", "success");
    } catch {
      toast("Could not save to memory", "error");
    } finally {
      setSavingMemoryId(null);
    }
  }, [savedMemoryIds, savingMemoryId, toast]);

  const handleRegenerate = useCallback(
    (assistantIndex: number) => {
      const sid = activeSessionId;
      if (sid === null || sendingChat) return;
      let prevUserPrompt = "";
      for (let i = assistantIndex - 1; i >= 0; i--) {
        if (messages[i]?.role === "user") {
          prevUserPrompt = messages[i].content;
          break;
        }
      }
      if (!prevUserPrompt) return;
      setMessages((prev) => prev.filter((_, idx) => idx !== assistantIndex));
      void runStream(prevUserPrompt, sid, true);
    },
    [activeSessionId, messages, runStream, sendingChat]
  );

  const handleDismissFailure = useCallback(() => {
    resetStreamState();
  }, [resetStreamState]);

  const handleExport = useCallback(
    async (format: "pdf" | "md" | "txt") => {
      if (activeSessionId === null || exportingFormat !== null) return;
      setExportingFormat(format);
      try {
        await aiChat.exportSession(activeSessionId, format);
        toast(`Chat exported as ${format.toUpperCase()}`);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "Failed to export chat";
        toast(msg, "error");
      } finally {
        setExportingFormat(null);
      }
    },
    [activeSessionId, exportingFormat, toast]
  );

  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const busy = streamPhase === "waiting" || streamPhase === "streaming";
  const showStreamBubble = busy || (streamPhase === "error" && streamingText !== null);

  if (authLoading || !user) return null;

  return (
    <div className="h-dvh flex flex-col overflow-hidden">
      <TopBar onMobileSidebarToggle={() => setMobileSidebarOpen((v) => !v)} />
      <div className="flex flex-1 min-h-0">
        <AppSidebar
          mobileOpen={mobileSidebarOpen}
          onMobileClose={() => setMobileSidebarOpen(false)}
          activeSessionId={activeSessionId}
          onSelectSession={handleSelectSession}
          refreshKey={refreshKey}
        />
        <main id="main-content" tabIndex={-1} className="flex-1 min-w-0 flex flex-col overflow-y-auto">
          <div className="flex-1 flex flex-col max-w-[820px] w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 min-h-0">
            {caseMemoryScope?.enabled && (
              <div className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-navy/20 bg-tint/60 px-3 py-2 text-[12px] text-navy">
                <span>
                  <strong className="font-semibold">Case Memory Scoping Active</strong>
                  {caseMemoryScope.count > 0
                    ? ` · Responses are scoped to ${caseMemoryScope.count} Library selection${caseMemoryScope.count === 1 ? "" : "s"}.`
                    : " · Responses are scoped to your Library preferences."}
                </span>
                <Link href="/settings" className="shrink-0 font-semibold underline hover:text-navy-dark">
                  Manage
                </Link>
              </div>
            )}
            {activeSessionId !== null || messages.length > 0 ? (
              <div className="flex-1 flex flex-col min-h-0">
                {activeSessionId !== null && messages.length > 0 && (
                  <div className="flex items-center justify-end gap-1.5 pb-3 mb-3 border-b border-sutra-line">
                    <span className="text-[11.5px] text-sutra-ink-3 mr-1">Export chat:</span>
                    {(["pdf", "md", "txt"] as const).map((fmt) => (
                      <button
                        key={fmt}
                        type="button"
                        onClick={() => void handleExport(fmt)}
                        disabled={exportingFormat !== null}
                        className="inline-flex items-center gap-1 rounded-lg border border-sutra-line bg-white px-2.5 py-1 text-[11.5px] font-medium text-sutra-ink-2 hover:text-sutra-ink hover:bg-sutra-bg disabled:opacity-50 cursor-pointer"
                        title={`Download chat as ${fmt.toUpperCase()}`}
                      >
                        {exportingFormat === fmt ? "Exporting..." : fmt.toUpperCase()}
                      </button>
                    ))}
                  </div>
                )}
                <div
                  ref={scrollRef}
                  onScroll={handleScroll}
                  role="log"
                  aria-live="polite"
                  aria-busy={busy}
                  className="flex-1 overflow-y-auto space-y-4 mb-6"
                >
                  {messages.map((m, idx) => {
                    const citations = Array.isArray(m.citations)
                      ? (m.citations as Array<{ title?: string; url?: string }>).filter((c) => c?.title)
                      : [];
                    const isLastAssistant = m.role === "assistant" && idx === messages.length - 1;
                    return (
                      <div
                        key={m.id}
                        className={`group flex flex-col ${m.role === "user" ? "items-end" : "items-start"}`}
                      >
                        <div
                          className={`max-w-[80%] rounded-2xl px-4 py-3 text-[14.5px] leading-relaxed ${
                            m.role === "user"
                              ? "bg-navy text-white whitespace-pre-wrap"
                              : "bg-white border border-sutra-line text-sutra-ink chat-markdown"
                          }`}
                        >
                          {m.role === "user" ? (
                            m.content
                          ) : m.content.trim() ? (
                            <Markdown remarkPlugins={[remarkGfm]}>{m.content}</Markdown>
                          ) : (
                            // Older rows can hold an empty answer; say so instead of
                            // showing a blank bubble.
                            <span className="text-sutra-ink-3 italic">This reply was empty</span>
                          )}
                        </div>

                        {m.role === "assistant" && citations.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1.5 max-w-[80%]">
                            {citations.map((c, cIdx) => (
                              <span
                                key={`${m.id}-cit-${cIdx}`}
                                className="inline-flex items-center gap-1 rounded-md border border-sutra-line bg-sutra-bg/60 px-2 py-0.5 text-[11px] text-sutra-ink-2"
                                title={c.title}
                              >
                                <span className="font-medium truncate max-w-[240px]">{c.title}</span>
                              </span>
                            ))}
                          </div>
                        )}

                        {m.content.trim() && (
                          <div className="mt-1 flex items-center gap-2 px-1 opacity-75 group-hover:opacity-100 transition-opacity">
                            <button
                              type="button"
                              onClick={() => void handleCopy(m.id, m.content)}
                              className="inline-flex items-center gap-1 text-[11.5px] text-sutra-ink-3 hover:text-navy cursor-pointer"
                              title="Copy message"
                            >
                              {copiedId === m.id ? (
                                <>
                                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-3.5 h-3.5 text-emerald-600">
                                    <polyline points="20 6 9 17 4 12" />
                                  </svg>
                                  <span className="text-emerald-600">Copied</span>
                                </>
                              ) : (
                                <>
                                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="w-3.5 h-3.5">
                                    <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                                    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                                  </svg>
                                  <span>Copy</span>
                                </>
                              )}
                            </button>

                            {m.role === "assistant" && (
                              <button
                                type="button"
                                onClick={() => void handleSaveToMemory(m.id, m.content)}
                                disabled={savingMemoryId === m.id || savedMemoryIds.has(m.id)}
                                className="inline-flex items-center gap-1 text-[11.5px] text-sutra-ink-3 hover:text-navy cursor-pointer disabled:opacity-80 disabled:cursor-default"
                                title={savedMemoryIds.has(m.id) ? "Saved to Personal Encrypted Library" : "Save to Personal Encrypted Library"}
                              >
                                {savedMemoryIds.has(m.id) ? (
                                  <>
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-3.5 h-3.5 text-emerald-600">
                                      <polyline points="20 6 9 17 4 12" />
                                    </svg>
                                    <span className="text-emerald-600">Saved to Memory</span>
                                  </>
                                ) : (
                                  <>
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="w-3.5 h-3.5">
                                      <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
                                    </svg>
                                    <span>{savingMemoryId === m.id ? "Saving..." : "Save to Memory"}</span>
                                  </>
                                )}
                              </button>
                            )}

                            {isLastAssistant && !busy && (
                              <button
                                type="button"
                                onClick={() => handleRegenerate(idx)}
                                className="inline-flex items-center gap-1 text-[11.5px] text-sutra-ink-3 hover:text-navy cursor-pointer"
                                title="Regenerate response"
                              >
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="w-3.5 h-3.5">
                                  <polyline points="23 4 23 10 17 10" />
                                  <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
                                </svg>
                                <span>Regenerate</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {showStreamBubble && (
                    <div className="flex flex-col items-start gap-1.5">
                      <div className="max-w-[80%] rounded-2xl px-4 py-3 text-[14.5px] leading-relaxed bg-white border border-sutra-line text-sutra-ink chat-markdown">
                        {streamingText && streamingText.trim() ? (
                          <>
                            <Markdown remarkPlugins={[remarkGfm]}>{streamingText}</Markdown>
                            <span
                              aria-hidden="true"
                              className="inline-block w-[7px] h-[15px] ml-0.5 bg-navy/60 animate-pulse align-text-bottom"
                            />
                          </>
                        ) : (
                          <span
                            className="inline-flex items-center gap-1 py-1"
                            aria-label="Typing"
                          >
                            <span className="w-1.5 h-1.5 rounded-full bg-sutra-ink-3 animate-bounce [animation-delay:-0.3s]" />
                            <span className="w-1.5 h-1.5 rounded-full bg-sutra-ink-3 animate-bounce [animation-delay:-0.15s]" />
                            <span className="w-1.5 h-1.5 rounded-full bg-sutra-ink-3 animate-bounce" />
                          </span>
                        )}
                      </div>
                      {busy && (
                        <button
                          type="button"
                          onClick={handleStop}
                          className="ml-1 text-[12px] text-sutra-ink-3 hover:text-navy underline underline-offset-2 cursor-pointer"
                        >
                          Stop generating
                        </button>
                      )}
                    </div>
                  )}

                  {streamFailure && (
                    <div className="flex justify-start">
                      <div
                        role="alert"
                        className="max-w-[80%] rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-900"
                      >
                        <p className="font-semibold">Response interrupted</p>
                        <p className="mt-1 text-red-800/90">{streamFailure.message}</p>
                        <div className="mt-2.5 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={handleRetry}
                            className="rounded-lg bg-navy text-white px-3 py-1.5 text-[12.5px] font-medium hover:bg-navy-dark cursor-pointer"
                          >
                            Retry
                          </button>
                          <button
                            type="button"
                            onClick={handleDismissFailure}
                            className="rounded-lg px-3 py-1.5 text-[12.5px] font-medium text-red-900 hover:bg-red-100 cursor-pointer"
                          >
                            Dismiss
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <p className="text-[11.5px] text-sutra-ink-3 text-center mb-2">
                  Sutra is just your assistant. Kindly take a decision by your own will.
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/pdf,.pdf"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0] ?? null;
                    if (f) setAttachedPdf(f);
                    e.target.value = "";
                  }}
                />
                <form onSubmit={handleSendChat} className="bg-white border border-sutra-line rounded-3xl px-4 py-3 shadow-sm">
                  {attachedPdf && (
                    <div className="mb-2 flex items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-lg border border-sutra-line bg-sutra-bg px-2.5 py-1 text-[12px] font-medium text-sutra-ink">
                        <span className="truncate max-w-[220px]">{attachedPdf.name}</span>
                        <button
                          type="button"
                          onClick={() => setAttachedPdf(null)}
                          aria-label="Remove attached PDF"
                          className="text-sutra-ink-3 hover:text-red-600 cursor-pointer"
                        >
                          ×
                        </button>
                      </span>
                    </div>
                  )}
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      title="Attach PDF"
                      aria-label="Attach PDF"
                      className="w-9 h-9 rounded-full border border-sutra-line text-sutra-ink-2 hover:text-navy hover:border-navy/40 grid place-items-center flex-none cursor-pointer transition-colors"
                    >
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
                        <line x1="12" y1="5" x2="12" y2="19" />
                        <line x1="5" y1="12" x2="19" y2="12" />
                      </svg>
                    </button>
                    <input
                      type="text"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      placeholder={busy ? "Generating a response" : "Ask Sutra"}
                      className="flex-1 min-h-[36px] bg-transparent border-0 text-[15.5px] text-sutra-ink placeholder:text-sutra-ink-3 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={(!chatInput.trim() && !attachedPdf) || sendingChat}
                      aria-label="Send message"
                      className="w-9 h-9 rounded-full bg-navy text-white grid place-items-center disabled:opacity-40 cursor-pointer flex-none"
                    >
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
                        <line x1="12" y1="19" x2="12" y2="5" />
                        <polyline points="5 12 12 5 19 12" />
                      </svg>
                    </button>
                  </div>
                </form>
              </div>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center py-10">
                <h1 className="text-[24px] sm:text-[30px] font-semibold tracking-tight text-sutra-ink text-center mb-6">
                  What&apos;s on the agenda today?
                </h1>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/pdf,.pdf"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0] ?? null;
                    if (f) setAttachedPdf(f);
                    e.target.value = "";
                  }}
                />
                <form onSubmit={handleSendChat} className="w-full max-w-[760px] bg-white border border-sutra-line rounded-3xl px-4 py-3.5 shadow-sm mb-8">
                  {attachedPdf && (
                    <div className="mb-2 flex items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-lg border border-sutra-line bg-sutra-bg px-2.5 py-1 text-[12px] font-medium text-sutra-ink">
                        <span className="truncate max-w-[220px]">{attachedPdf.name}</span>
                        <button
                          type="button"
                          onClick={() => setAttachedPdf(null)}
                          aria-label="Remove attached PDF"
                          className="text-sutra-ink-3 hover:text-red-600 cursor-pointer"
                        >
                          ×
                        </button>
                      </span>
                    </div>
                  )}
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      title="Attach PDF"
                      aria-label="Attach PDF"
                      className="w-9 h-9 rounded-full border border-sutra-line text-sutra-ink-2 hover:text-navy hover:border-navy/40 grid place-items-center flex-none cursor-pointer transition-colors"
                    >
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
                        <line x1="12" y1="5" x2="12" y2="19" />
                        <line x1="5" y1="12" x2="19" y2="12" />
                      </svg>
                    </button>
                    <input
                      type="text"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      placeholder="Ask Sutra"
                      className="flex-1 min-h-[38px] bg-transparent border-0 text-[15.5px] text-sutra-ink placeholder:text-sutra-ink-3 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={(!chatInput.trim() && !attachedPdf) || sendingChat}
                      aria-label="Send message"
                      className="w-9 h-9 rounded-full bg-navy text-white grid place-items-center disabled:opacity-40 cursor-pointer flex-none"
                    >
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
                        <line x1="12" y1="19" x2="12" y2="5" />
                        <polyline points="5 12 12 5 19 12" />
                      </svg>
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}

export default function NewChatPage() {
  return (
    <Suspense>
      <NewChatContent />
    </Suspense>
  );
}
