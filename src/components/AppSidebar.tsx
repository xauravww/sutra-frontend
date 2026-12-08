"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { aiChat, type ChatSession } from "@/lib/api";
import { useNotify } from "@/components/ui/Notify";

interface AppSidebarProps {
  /** Mobile drawer open state */
  mobileOpen?: boolean;
  onMobileClose?: () => void;
  /** Optional active AI chat session id */
  activeSessionId?: number | null;
  /** Callback when user clicks "New chat" or a recent chat session */
  onSelectSession?: (sessionId: number | null) => void;
  /** Active view mode on /cases */
  activeView?: "chat" | "cases";
  onSelectView?: (view: "chat" | "cases") => void;
  /** Increment to refresh chat history */
  refreshKey?: number;
}

export default function AppSidebar({
  mobileOpen = false,
  onMobileClose,
  activeSessionId = null,
  onSelectSession,
  activeView = "chat",
  onSelectView,
  refreshKey = 0,
}: AppSidebarProps) {
  const { user } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [internalMobileOpen, setInternalMobileOpen] = useState(false);
  const isMobileOpen = mobileOpen || internalMobileOpen;
  const handleMobileClose = () => {
    setInternalMobileOpen(false);
    onMobileClose?.();
  };

  useEffect(() => {
    const onToggle = (e: Event) => {
      e.preventDefault();
      setInternalMobileOpen((v) => !v);
    };
    window.addEventListener("sutra:toggle-mobile-sidebar", onToggle);
    return () => window.removeEventListener("sutra:toggle-mobile-sidebar", onToggle);
  }, []);
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [chatSearch, setChatSearch] = useState("");
  const [renameTarget, setRenameTarget] = useState<{ id: number; title: string } | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [renameError, setRenameError] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; title: string } | null>(null);
  const { confirm } = useNotify();

  const isJudiciary = user?.role === "judiciary";
  const isPractitioner = user?.role === "legal_practitioner";
  const isAdmin = user?.role === "admin" || user?.role === "owner";
  const isCorpus = user?.role === "corpus_researcher" || user?.role === "corpus_curator";

  useEffect(() => {
    if (!user) return;
    const load = () => {
      setLoadingHistory(true);
      aiChat
        .listSessions()
        .then((r) => {
          setSessions(r.data ?? []);
        })
        .catch(() => setSessions([]))
        .finally(() => setLoadingHistory(false));
    };
    load();
    window.addEventListener("sutra:chat-updated", load);
    return () => window.removeEventListener("sutra:chat-updated", load);
  }, [user, refreshKey]);

  if (!user) return null;

  const navItems: { label: string; href: string; icon: React.ReactNode; show: boolean }[] = [
    {
      label: "My Cases",
      href: "/cases",
      show: isJudiciary || (!isCorpus && !isPractitioner),
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 flex-none">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
          <line x1="16" y1="13" x2="8" y2="13" />
          <line x1="16" y1="17" x2="8" y2="17" />
        </svg>
      ),
    },
    {
      label: "Mediation",
      href: "/mediation",
      show: isPractitioner,
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 flex-none">
          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      ),
    },
    {
      label: "Libraries",
      href: "/library",
      show: isJudiciary || isPractitioner,
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 flex-none">
          <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
          <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
        </svg>
      ),
    },
    {
      label: "Admin",
      href: "/admin",
      show: isAdmin,
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 flex-none">
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
        </svg>
      ),
    },
    {
      label: "Knowledge Base",
      href: "/knowledge-base",
      show: user?.role === "owner",
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 flex-none">
          <ellipse cx="12" cy="5" rx="9" ry="3" />
          <path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3" />
          <path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5" />
        </svg>
      ),
    },
    {
      label: "Corpus",
      href: "/curation",
      show: isCorpus,
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 flex-none">
          <polygon points="12 2 2 7 12 12 22 7 12 2" />
          <polyline points="2 17 12 22 22 17" />
          <polyline points="2 12 12 17 22 12" />
        </svg>
      ),
    },
    {
      label: "Donate",
      href: "/donate",
      show: true,
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 flex-none">
          <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
        </svg>
      ),
    },
  ].filter((item) => item.show);

  const sidebarContent = (
    <div className="flex flex-col h-full overflow-hidden bg-[#F9FAFB] border-r border-sutra-line select-none">
      {/* Top bar inside sidebar: Sutra + collapse toggle */}
      <div className="flex items-center justify-between px-3 py-2.5 border-b border-sutra-line/70">
        {!collapsed && (
          <span className="text-[14px] font-bold tracking-tight text-navy px-1">
            Sutra
          </span>
        )}
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="hidden md:grid w-8 h-8 rounded-lg place-items-center text-sutra-ink-2 hover:bg-white hover:text-navy transition-colors"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
            <rect x="3" y="3" width="18" height="18" rx="2" />
            <line x1="9" y1="3" x2="9" y2="21" />
          </svg>
        </button>
        {isMobileOpen && (
          <button
            type="button"
            onClick={handleMobileClose}
            aria-label="Close sidebar"
            className="md:hidden grid w-8 h-8 rounded-lg place-items-center text-sutra-ink-2 hover:bg-white"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="w-4 h-4">
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </button>
        )}
      </div>

      {/* Reserved portion for Nav Items */}
      <nav aria-label="Sidebar navigation" className="px-2 py-2.5 space-y-1 border-b border-sutra-line/70 flex-none">
        <button
          type="button"
          onClick={() => {
            if (onSelectSession && pathname === "/new-chat") {
              onSelectSession(null);
            } else {
              router.push("/new-chat");
            }
            onMobileClose?.();
          }}
          title={collapsed ? "New chat" : undefined}
          className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13.5px] font-medium transition-colors cursor-pointer ${
            activeSessionId === null && pathname === "/new-chat"
              ? "bg-white text-navy font-semibold shadow-xs border border-sutra-line/80"
              : "text-sutra-ink-2 hover:bg-white/80 hover:text-navy"
          } ${collapsed ? "justify-center" : ""}`}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 flex-none">
            <path d="M12 20h9" />
            <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
          </svg>
          {!collapsed && <span className="truncate">New chat</span>}
        </button>

        {navItems.map((item) => {
          if (item.href === "/cases" && onSelectView) {
            const active = activeView === "cases";
            return (
              <button
                key={item.href}
                type="button"
                onClick={() => {
                  onSelectView("cases");
                  onMobileClose?.();
                }}
                title={collapsed ? item.label : undefined}
                className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13.5px] font-medium transition-colors cursor-pointer ${
                  active
                    ? "bg-white text-navy font-semibold shadow-xs border border-sutra-line/80"
                    : "text-sutra-ink-2 hover:bg-white/80 hover:text-navy"
                } ${collapsed ? "justify-center" : ""}`}
              >
                {item.icon}
                {!collapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          }
          const active = pathname === item.href || (item.href !== "/" && pathname?.startsWith(item.href + "/"));
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onMobileClose}
              title={collapsed ? item.label : undefined}
              className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13.5px] font-medium no-underline transition-colors ${
                active && activeSessionId === null
                  ? "text-navy font-semibold"
                  : "text-sutra-ink-2 hover:bg-white/80 hover:text-navy"
              } ${collapsed ? "justify-center" : ""}`}
            >
              {item.icon}
              {!collapsed && <span className="truncate">{item.label}</span>}
            </Link>
          );
        })}
      </nav>

      {/* Scrollable Recents / History section */}
      {!collapsed && (
        <div className="flex-1 min-h-0 flex flex-col px-2 py-3">
          <div className="px-2.5 pb-2 flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-sutra-ink-3">
              Recents
            </span>
          </div>
          <div className="px-1.5 pb-2">
            <div className="relative">
              <input
                type="text"
                value={chatSearch}
                onChange={(e) => setChatSearch(e.target.value)}
                placeholder="Search chats..."
                aria-label="Search chats"
                className="w-full h-8 rounded-lg border border-sutra-line bg-white pl-2.5 pr-7 text-[12.5px] text-sutra-ink placeholder:text-sutra-ink-3 outline-none focus:border-navy"
              />
              {chatSearch && (
                <button
                  type="button"
                  onClick={() => setChatSearch("")}
                  aria-label="Clear chat search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[13px] text-sutra-ink-3 hover:text-navy cursor-pointer"
                >
                  ×
                </button>
              )}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto space-y-0.5 pr-0.5">
            {loadingHistory ? (
              <div className="px-2.5 py-2 text-[12.5px] text-sutra-ink-3">Loading...</div>
            ) : sessions.length === 0 ? (
              <div className="px-2.5 py-2 text-[12.5px] text-sutra-ink-3">
                No recent chats yet
              </div>
            ) : (
              sessions
                .filter((s) =>
                  !chatSearch.trim() ||
                  s.title.toLowerCase().includes(chatSearch.trim().toLowerCase())
                )
                .map((s) => {
                const active = activeSessionId === s.id;
                return (
                  <div
                    key={s.id}
                    className={`group flex items-center gap-1 overflow-hidden rounded-lg transition-colors ${
                      active
                        ? "bg-white text-navy font-semibold shadow-xs"
                        : "text-sutra-ink-2 hover:bg-white/80 hover:text-sutra-ink"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (onSelectSession && pathname === "/new-chat") {
                          onSelectSession(s.id);
                        } else {
                          router.push(`/new-chat?session=${s.id}`);
                        }
                        onMobileClose?.();
                      }}
                      className="flex-1 min-w-0 text-left px-2.5 py-2 text-[13px] truncate cursor-pointer"
                      title={s.title}
                    >
                      {s.title}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setRenameTarget({ id: s.id, title: s.title });
                        setRenameValue(s.title);
                        setRenameError("");
                      }}
                      title="Rename chat"
                      aria-label={`Rename ${s.title}`}
                      className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1.5 rounded-md text-sutra-ink-3 hover:text-navy hover:bg-tint transition-all cursor-pointer flex-none"
                    >
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5">
                        <path d="M12 20h9" />
                        <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
                      </svg>
                    </button>
                    <button
                      type="button"
                      onClick={async (e) => {
                        e.stopPropagation();
                        const ok = await confirm({
                          title: "Delete chat",
                          message: `Delete "${s.title}"? This cannot be undone.`,
                          confirmLabel: "Delete",
                          tone: "danger",
                        });
                        if (!ok) return;
                        try {
                          await aiChat.deleteSession(s.id);
                          setSessions((prev) => prev.filter((item) => item.id !== s.id));
                          if (activeSessionId === s.id) {
                            onSelectSession?.(null);
                          }
                        } catch {
                          // ignore
                        }
                      }}
                      title="Delete chat"
                      aria-label={`Delete ${s.title}`}
                      className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1.5 mr-1 rounded-md text-sutra-ink-3 hover:text-red-600 hover:bg-red-50 transition-all cursor-pointer flex-none"
                    >
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5">
                        <polyline points="3 6 5 6 21 6" />
                        <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                        <path d="M10 11v6M14 11v6" />
                      </svg>
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Bottom user profile */}
      <div className="px-2.5 py-2.5 border-t border-sutra-line/70 flex-none">
        <Link
          href="/profile"
          onClick={onMobileClose}
          className={`flex items-center gap-2.5 px-1.5 py-1.5 rounded-lg hover:bg-white transition-colors no-underline ${
            collapsed ? "justify-center" : ""
          }`}
          title={user.email}
        >
          <span
            aria-hidden="true"
            data-initial={user.email.charAt(0).toUpperCase()}
            className="avatar-initial w-7 h-7 rounded-full bg-navy text-white grid place-items-center font-bold text-[12px] flex-none"
          />
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <p className="text-[12.5px] font-semibold text-sutra-ink truncate">{user.email}</p>
            </div>
          )}
        </Link>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside
        className={`hidden md:block flex-none h-full overflow-hidden transition-all duration-200 ${
          collapsed ? "w-[56px]" : "w-[260px]"
        }`}
      >
        {sidebarContent}
      </aside>

      {/* Mobile slide-over sidebar */}
      {isMobileOpen && (
        <div className="fixed inset-0 z-40 md:hidden flex">
          <div
            className="fixed inset-0 bg-black/30"
            onClick={handleMobileClose}
            aria-hidden="true"
          />
          <aside className="relative w-[260px] max-w-[80vw] h-full z-50 shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Custom Rename Chat Modal */}
      {renameTarget && (
        <div
          className="fixed inset-0 z-[70] bg-black/40 flex items-center justify-center p-4"
          onClick={() => setRenameTarget(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Rename chat"
        >
          <div
            className="bg-white border border-sutra-line rounded-2xl shadow-xl w-full max-w-[380px] p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-[16px] font-bold text-sutra-ink mb-3">Rename chat</h3>
            <input
              type="text"
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              onKeyDown={async (e) => {
                if (e.key === "Enter") {
                  const next = renameValue.trim();
                  if (!next || next === renameTarget.title) {
                    setRenameTarget(null);
                    return;
                  }
                  try {
                    await aiChat.renameSession(renameTarget.id, next);
                    setSessions((prev) =>
                      prev.map((x) => (x.id === renameTarget.id ? { ...x, title: next } : x))
                    );
                    setRenameTarget(null);
                  } catch (err) {
                    setRenameError(err instanceof Error ? err.message : "Failed to rename chat");
                  }
                }
              }}
              autoFocus
              className="w-full h-10 rounded-lg border border-sutra-line px-3 text-[14px] text-sutra-ink outline-none focus:border-navy"
            />
            {renameError && (
              <p className="mt-2 text-[12.5px] font-medium text-red-600">{renameError}</p>
            )}
            <div className="flex justify-end gap-2 mt-4">
              <button
                type="button"
                onClick={() => setRenameTarget(null)}
                className="px-3.5 py-2 rounded-lg border border-sutra-line text-[13px] font-semibold text-sutra-ink-2 hover:bg-sutra-bg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const next = renameValue.trim();
                  if (!next || next === renameTarget.title) {
                    setRenameTarget(null);
                    return;
                  }
                  try {
                    await aiChat.renameSession(renameTarget.id, next);
                    setSessions((prev) =>
                      prev.map((x) => (x.id === renameTarget.id ? { ...x, title: next } : x))
                    );
                    setRenameTarget(null);
                  } catch (err) {
                    setRenameError(err instanceof Error ? err.message : "Failed to rename chat");
                  }
                }}
                className="px-3.5 py-2 rounded-lg bg-navy text-white text-[13px] font-semibold hover:bg-navy-dark cursor-pointer"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Custom Delete Chat Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-[70] bg-black/40 flex items-center justify-center p-4"
          onClick={() => setDeleteTarget(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Delete chat"
        >
          <div
            className="bg-white border border-sutra-line rounded-2xl shadow-xl w-full max-w-[380px] p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-[16px] font-bold text-sutra-ink mb-1.5">Delete chat?</h3>
            <p className="text-[13.5px] text-sutra-ink-2 mb-4">
              &ldquo;{deleteTarget.title}&rdquo; will be permanently deleted.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-3.5 py-2 rounded-lg border border-sutra-line text-[13px] font-semibold text-sutra-ink-2 hover:bg-sutra-bg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await aiChat.deleteSession(deleteTarget.id);
                    setSessions((prev) => prev.filter((x) => x.id !== deleteTarget.id));
                    if (activeSessionId === deleteTarget.id) {
                      onSelectSession?.(null);
                    }
                  } catch {
                    // ignore
                  }
                  setDeleteTarget(null);
                }}
                className="px-3.5 py-2 rounded-lg bg-red-600 text-white text-[13px] font-semibold hover:bg-red-700 cursor-pointer"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
