/**
 * Sutra API Client — connects to the tvs-backend-upgraded Express server.
 *
 * All endpoints live under /api/v1.  Cookies are sent automatically
 * (credentials: "include") so httpOnly JWTs work across tab sessions.
 */

import { SseParser, type SseMessage } from "./sse";

export const BASE =
  process.env.NEXT_PUBLIC_API_URL ??
  (typeof window !== "undefined" ? "" : "http://localhost:3015");

/**
 * How long to wait for an AI reply before giving up (bug #1662).
 *
 * Model answers on a long case legitimately take tens of seconds, so this is
 * deliberately generous — it exists to bound the wait, not to hurry it. What
 * it replaces is no limit at all: a stalled upstream call left the chat
 * spinning until the browser's own multi-minute fetch timeout, then reported
 * "Failed to get response." with nothing to act on.
 */
export const AI_CHAT_TIMEOUT_MS = 120_000;

/* ------------------------------------------------------------------ */
/*  Generic fetch wrapper                                              */
/* ------------------------------------------------------------------ */

/**
 * `timeoutMs` aborts the request after that many milliseconds and turns the
 * abort into a readable ApiError. AI endpoints (case/mediation chat) set it so
 * a stalled model call fails in bounded time with an explanation instead of
 * spinning indefinitely and then reporting a generic failure (bug #1662).
 */
type ApiOptions = RequestInit & { json?: unknown; timeoutMs?: number };

/** Shared fetch helper — reused by the admin/corpus service modules. */
export async function request<T = unknown>(
  path: string,
  { json, timeoutMs, signal, ...init }: ApiOptions = {}
): Promise<T> {
  const headers: Record<string, string> = {
    "X-Requested-With": "XMLHttpRequest",
    ...(init.headers as Record<string, string>),
  };

  if (json !== undefined) {
    headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(json);
  }

  // Attach Bearer token if present (client-side storage fallback)
  if (typeof window !== "undefined") {
    const token = localStorage.getItem("accessToken");
    if (token) headers["Authorization"] = `Bearer ${token}`;
  }

  // Only install our own abort when the caller did not bring a signal, so a
  // caller that cancels (unmount, new query) keeps full control.
  let controller: AbortController | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  if (timeoutMs && timeoutMs > 0 && !signal) {
    controller = new AbortController();
    timer = setTimeout(() => controller!.abort(), timeoutMs);
  }

  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      ...init,
      headers,
      credentials: "include",
      signal: signal ?? controller?.signal,
    });
  } catch {
    if (controller?.signal.aborted) {
      throw new ApiError(
        0,
        `The server did not respond within ${Math.round(timeoutMs! / 1000)} seconds. It may still be processing — please try again.`
      );
    }
    // Network failure (server down, no connection) — surface a readable
    // message instead of the browser's raw "Failed to fetch".
    throw new ApiError(0, "Unable to reach the server. Please check your connection and try again.");
  } finally {
    if (timer) clearTimeout(timer);
  }

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    if (res.status === 401) handleUnauthorized();
    throw new ApiError(res.status, body?.message ?? res.statusText, body);
  }

  // Some endpoints return 204/empty bodies (e.g. DELETE plan) — parse defensively.
  if (res.status === 204 || res.status === 205) return undefined as T;
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

export class ApiError extends Error {
  status: number;
  body: unknown;
  /** True when the request was cancelled on purpose (the user pressed Stop). */
  aborted: boolean;
  constructor(status: number, message: string, body?: unknown, aborted = false) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.body = body;
    this.aborted = aborted;
  }
}

/** True only for a deliberate cancel, never for a failure worth retrying. */
export function isAbortError(err: unknown): boolean {
  return err instanceof ApiError && err.aborted;
}

/** Extract field-level validation errors from an ApiError response body (`errors[]`). */
export function parseApiFieldErrors(err: unknown): {
  message: string;
  fields: Record<string, string>;
} {
  if (err instanceof ApiError && err.body && typeof err.body === "object") {
    const body = err.body as {
      message?: string;
      errors?: Array<{ field?: string; message?: string }>;
    };
    const fields: Record<string, string> = {};
    if (Array.isArray(body.errors)) {
      for (const e of body.errors) {
        if (e?.field && e?.message && !fields[e.field]) {
          fields[e.field] = e.message;
        }
      }
    }
    const firstFieldMsg = Object.values(fields)[0];
    return {
      message:
        firstFieldMsg && body.message?.toLowerCase().includes("validation failed")
          ? firstFieldMsg
          : body.message || err.message,
      fields,
    };
  }
  return {
    message: err instanceof Error ? err.message : "Something went wrong",
    fields: {},
  };
}

/**
 * Auto-logout on 401: clear stored auth state and redirect to login.
 * Avoids redirect loops by checking we're on the client and not already
 * on the login page.
 */
function handleUnauthorized() {
  if (typeof window === "undefined") return;
  // Prevent redirect loop if already on /login
  if (window.location.pathname === "/login") return;
  localStorage.removeItem("accessToken");
  localStorage.removeItem("refreshToken");
  localStorage.removeItem("user");
  localStorage.removeItem("impersonator");
  window.location.href = "/login";
}

/* ------------------------------------------------------------------ */
/*  Auth                                                               */
/* ------------------------------------------------------------------ */

export interface LoginPayload {
  email: string;
  password: string;
  role?: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken?: string;
  user?: {
    id: number;
    email: string;
    role: string;
    whatsapp_number?: string;
  };
  /** The real account behind an impersonated session (absent when clean). */
  impersonated_by?: { id: number; email: string } | null;
}

export const auth = {
  login: (data: LoginPayload) =>
    request<{ success: boolean; data: AuthTokens }>("/api/v1/auth/login", {
      method: "POST",
      json: data,
    }),

  register: (data: { email: string; password: string; role: string; phone?: string }) =>
    request<{ success: boolean; data: { user: Record<string, unknown> } }>(
      "/api/v1/auth/register",
      { method: "POST", json: data }
    ),

  logout: () =>
    request("/api/v1/auth/logout", { method: "POST" }),

  timeout: () =>
    request("/api/v1/auth/timeout", { method: "POST" }),

  stopImpersonation: () =>
    request<{ success: boolean; data: AuthTokens }>("/api/v1/auth/stop-impersonation", {
      method: "POST",
    }),

  refreshToken: (refreshToken: string) =>
    request<{ success: boolean; data: AuthTokens }>(
      "/api/v1/auth/refresh-token",
      { method: "POST", json: { refreshToken } }
    ),

  forgotPassword: (email: string) =>
    request("/api/v1/auth/forgot-password", {
      method: "POST",
      json: { email },
    }),

  sendOtp: (email: string) =>
    request<{ success: boolean; data: { otpCode?: string } }>("/api/v1/mail/send-otp", {
      method: "POST",
      json: { to: email, validityDuration: "10 minutes" },
    }),

  verifyOtp: (email: string, otpCode: string) =>
    request<{ success: boolean; message: string }>("/api/v1/mail/verify-otp", {
      method: "POST",
      json: { to: email, otpCode, is_verified: true },
    }),

  resetPassword: (token: string, newPassword: string) =>
    request<{ success: boolean; message: string }>("/api/v1/auth/reset-password", {
      method: "POST",
      json: { token, newPassword },
    }),
};

/* ------------------------------------------------------------------ */
/*  Cases                                                              */
/* ------------------------------------------------------------------ */

export interface Case {
  id: number;
  title: string;
  case_number?: string;
  status: string;
  party_a_name?: string;
  party_b_name?: string;
  created_at: string;
  updated_at?: string;
  documents_count?: number;
}

export const cases = {
  list: (params?: Record<string, string>) => {
    const qs = params ? "?" + new URLSearchParams(params).toString() : "";
    return request<{ success: boolean; data: Case[] }>(`/api/v1/cases${qs}`);
  },

  get: (caseId: number) =>
    request<{ success: boolean; data: Case }>(`/api/v1/cases/${caseId}`),

  getDocuments: (caseId: number) =>
    request(`/api/v1/cases/${caseId}/documents`),
};

/* ------------------------------------------------------------------ */
/*  AI Chat                                                            */
/* ------------------------------------------------------------------ */

export interface ChatSession {
  id: number;
  title: string;
  message_count: number;
  last_message_at: string;
  created_at: string;
}

export interface ChatMessage {
  id: number;
  role: string;
  content: string;
  citations?: unknown;
  confidence_score?: number;
  created_at: string;
}

/**
 * Longest the chat stream may stay silent before the client stops waiting.
 *
 * The backend sends a keepalive comment every 15 seconds and a first token
 * shortly after the request, so 60 seconds of complete silence means the
 * connection is dead. Without this a half-open socket left the bubble
 * spinning forever with no way back except a reload.
 */
export const CHAT_STREAM_IDLE_TIMEOUT_MS = 60_000;

export interface ChatStreamOptions {
  /** Fired once, as soon as the server stored the user's message. */
  onUserMessage?: (message: ChatMessage) => void;
  /** Fired for every token batch, in order. */
  onChunk?: (delta: string) => void;
  /** Fired once when the server confirmed and persisted the answer. */
  onDone?: (message?: ChatMessage) => void;
  /**
   * Re-ask the previous prompt without storing it a second time. Set this when
   * retrying after a failed stream: the backend already saved the user message
   * on the first attempt, so a normal resend would duplicate it.
   */
  retry?: boolean;
  /** Optional attachment, uploaded with the message. */
  pdf?: File;
  /** Lets the UI cancel generation (Stop button, unmount, new send). */
  signal?: AbortSignal;
}

export interface ChatStreamResult {
  /** Everything received, including any partial text before a failure. */
  content: string;
  /** The persisted assistant row, present when the stream completed cleanly. */
  assistantMessage?: ChatMessage;
}

export const aiChat = {
  listSessions: () =>
    request<{ success: boolean; data: ChatSession[] }>(
      "/api/v1/ai-chat/sessions"
    ),

  createSession: (title?: string) =>
    request<{ success: boolean; data: ChatSession }>(
      "/api/v1/ai-chat/sessions",
      { method: "POST", json: { title: title ?? "New Chat" } }
    ),

  getMessages: (sessionId: number) =>
    request<{ success: boolean; data: ChatMessage[] }>(
      `/api/v1/ai-chat/sessions/${sessionId}/messages`
    ),

  sendMessage: async (
    sessionId: number,
    content: string,
    pdf?: File
  ) => {
    const formData = new FormData();
    formData.append("content", content);
    if (pdf) formData.append("pdf", pdf);

    const headers: Record<string, string> = {};
    if (typeof window !== "undefined") {
      const token = localStorage.getItem("accessToken");
      if (token) headers["Authorization"] = `Bearer ${token}`;
    }

    let res: Response;
    try {
      res = await fetch(
        `${BASE}/api/v1/ai-chat/sessions/${sessionId}/messages`,
        {
          method: "POST",
          headers,
          body: formData,
          credentials: "include",
        }
      );
    } catch {
      throw new ApiError(0, "Unable to reach the server. Please check your connection and try again.");
    }

    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      if (res.status === 401) handleUnauthorized();
      throw new ApiError(res.status, body?.message ?? res.statusText, body);
    }

    return res.json();
  },

  /**
   * POST /ai-chat/sessions/:id/messages/stream (SSE).
   *
   * Resolves when the server sends `done`. Rejects with an `ApiError` on a
   * server error event, a dead connection, an idle stall, or a caller abort.
   * Partial text received before the failure is reported through `onChunk`
   * as it arrives, so the caller can keep showing it next to a retry control.
   */
  sendMessageStream: async (
    sessionId: number,
    content: string,
    options: ChatStreamOptions = {}
  ): Promise<ChatStreamResult> => {
    const { onUserMessage, onChunk, onDone, retry, pdf, signal } = options;

    const formData = new FormData();
    formData.append("content", content);
    if (retry) formData.append("retry", "true");
    if (pdf) formData.append("pdf", pdf);

    const headers: Record<string, string> = {
      "X-Requested-With": "XMLHttpRequest",
      Accept: "text/event-stream",
    };
    if (typeof window !== "undefined") {
      const token = localStorage.getItem("accessToken");
      if (token) headers["Authorization"] = `Bearer ${token}`;
    }

    // One controller for both cancellation sources: the caller's signal and
    // our own idle watchdog. The two are told apart afterwards by these flags.
    const controller = new AbortController();
    let userAborted = signal?.aborted ?? false;
    let stalled = false;
    let idleTimer: ReturnType<typeof setTimeout> | undefined;

    const clearIdle = () => {
      if (idleTimer) clearTimeout(idleTimer);
      idleTimer = undefined;
    };
    const armIdle = () => {
      clearIdle();
      idleTimer = setTimeout(() => {
        stalled = true;
        controller.abort();
      }, CHAT_STREAM_IDLE_TIMEOUT_MS);
    };
    const onExternalAbort = () => {
      userAborted = true;
      controller.abort();
    };

    if (signal) {
      if (signal.aborted) controller.abort();
      else signal.addEventListener("abort", onExternalAbort);
    }

    const toStreamError = (err: unknown): ApiError => {
      if (err instanceof ApiError) return err;
      if (userAborted) return new ApiError(0, "Response stopped.", undefined, true);
      if (stalled) {
        return new ApiError(
          0,
          `The response stalled for ${Math.round(CHAT_STREAM_IDLE_TIMEOUT_MS / 1000)} seconds. Please retry.`
        );
      }
      if (err instanceof DOMException && err.name === "AbortError") {
        return new ApiError(0, "Response stopped.", undefined, true);
      }
      return new ApiError(
        0,
        "The connection to the server was lost. Please check your connection and retry."
      );
    };

    const cleanup = () => {
      clearIdle();
      if (signal) signal.removeEventListener("abort", onExternalAbort);
    };

    let res: Response;
    try {
      armIdle();
      res = await fetch(
        `${BASE}/api/v1/ai-chat/sessions/${sessionId}/messages/stream`,
        {
          method: "POST",
          headers,
          body: formData,
          credentials: "include",
          signal: controller.signal,
        }
      );
    } catch (err) {
      cleanup();
      throw toStreamError(err);
    }

    if (!res.ok) {
      cleanup();
      const body = await res.json().catch(() => ({} as Record<string, unknown>));
      if (res.status === 401) handleUnauthorized();
      throw new ApiError(res.status, body?.message ?? res.statusText, body);
    }

    if (!res.body) {
      cleanup();
      throw new ApiError(0, "The server did not return a response stream.");
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    const parser = new SseParser();
    let accumulated = "";
    let assistantMessage: ChatMessage | undefined;
    let serverError: string | null = null;

    const handle = (message: SseMessage) => {
      let evt: Record<string, unknown>;
      try {
        const parsed = JSON.parse(message.data);
        if (!parsed || typeof parsed !== "object") return;
        evt = parsed as Record<string, unknown>;
      } catch {
        return; // keepalive ping or a non-JSON payload
      }

      switch (evt.type) {
        case "userMessage":
          if (evt.userMessage) onUserMessage?.(evt.userMessage as ChatMessage);
          break;
        case "chunk":
          if (typeof evt.content === "string" && evt.content.length > 0) {
            accumulated += evt.content;
            onChunk?.(evt.content);
          }
          break;
        case "done":
          assistantMessage = (evt.assistantMessage as ChatMessage | undefined) ?? undefined;
          break;
        case "error":
          serverError =
            typeof evt.message === "string" && evt.message.trim()
              ? evt.message
              : "The response could not be completed.";
          break;
        default:
          break; // "ping" and any future event types
      }
    };

    try {
      while (!assistantMessage && !serverError) {
        const { done, value } = await reader.read();
        if (done) break;
        armIdle();
        for (const message of parser.push(decoder.decode(value, { stream: true }))) {
          handle(message);
          if (assistantMessage || serverError) break;
        }
      }

      // Flush anything left when the server closed without a trailing blank
      // line, otherwise the final `done` event can be lost.
      if (!assistantMessage && !serverError) {
        for (const message of parser.push(decoder.decode())) handle(message);
        for (const message of parser.flush()) handle(message);
      }
    } catch (err) {
      cleanup();
      try {
        await reader.cancel();
      } catch {
        // already closed
      }
      throw toStreamError(err);
    }

    cleanup();
    try {
      reader.releaseLock();
    } catch {
      // stream was already released or cancelled
    }

    if (serverError) {
      throw new ApiError(502, serverError, { partialContent: accumulated });
    }

    // An empty answer is a failure, not a success. Rendering it produced a
    // blank bubble that looked like a UI glitch; the user needs the retry path.
    const finalText = (accumulated || assistantMessage?.content || "").trim();
    if (!finalText) {
      throw new ApiError(502, "The answer came back empty. Please retry.", { empty: true });
    }

    onDone?.(assistantMessage);
    return { content: accumulated || assistantMessage?.content || "", assistantMessage };
  },

  renameSession: (sessionId: number, title: string) =>
    request<{ id: number; title: string }>(`/api/v1/ai-chat/sessions/${sessionId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title }),
    }),

  deleteSession: (sessionId: number) =>
    request(`/api/v1/ai-chat/sessions/${sessionId}`, { method: "DELETE" }),

  exportSession: async (sessionId: number, format: "pdf" | "md" | "txt" | "json" = "pdf"): Promise<void> => {
    const headers: Record<string, string> = { "X-Requested-With": "XMLHttpRequest" };
    if (typeof window !== "undefined") {
      const token = localStorage.getItem("accessToken");
      if (token) headers["Authorization"] = `Bearer ${token}`;
    }
    const res = await fetch(`${BASE}/api/v1/ai-chat/sessions/${sessionId}/export?format=${format}`, {
      method: "GET",
      credentials: "include",
      headers,
    });
    if (!res.ok) {
      throw new ApiError(res.status, `Export failed (${res.status})`);
    }
    const blob = await res.blob();
    const cd = res.headers.get("content-disposition") || "";
    const match = cd.match(/filename="([^"]+)"/i);
    const filename = match?.[1] || `sutra-chat-${sessionId}.${format}`;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  usage: () =>
    request<{ success: boolean; data: { used: number; limit: number | null; remaining: number | null; is_subscribed: boolean } }>(
      "/api/v1/ai-chat/usage"
    ),
};

/* ------------------------------------------------------------------ */
/*  Mediation                                                          */
/* ------------------------------------------------------------------ */

export interface MediationSession {
  id: number;
  title: string;
  status: string;
  party_a_name: string;
  party_b_name: string;
  dispute_summary?: string;
  created_at: string;
  documents?: unknown[];
  analysis?: unknown;
}

export const mediation = {
  list: () =>
    request<{ success: boolean; data: MediationSession[] }>(
      "/api/v1/mediation/sessions"
    ),

  get: (id: number) =>
    request<{ success: boolean; data: MediationSession }>(
      `/api/v1/mediation/sessions/${id}`
    ),

  delete: (id: number) =>
    request(`/api/v1/mediation/sessions/${id}`, { method: "DELETE" }),

  smartFill: (files: File[]) => {
    const formData = new FormData();
    files.forEach(f => formData.append("files", f));
    const headers: Record<string, string> = {};
    if (typeof window !== "undefined") {
      const token = localStorage.getItem("accessToken");
      if (token) headers["Authorization"] = `Bearer ${token}`;
    }
    return fetch(`${BASE}/api/v1/mediation/smart-fill`, {
      method: "POST",
      headers,
      body: formData,
      credentials: "include",
    }).then(async r => { const body = await r.json(); if (!r.ok) throw new ApiError(r.status, body?.message ?? "Smart fill failed", body); return body; });
  },

  create: (data: {
    title: string;
    party_a_name: string;
    party_b_name: string;
    dispute_summary?: string;
  }) =>
    request<{ success: boolean; data: MediationSession }>(
      "/api/v1/mediation/sessions",
      { method: "POST", json: data }
    ),

  analyze: (id: number) =>
    request(`/api/v1/mediation/sessions/${id}/analyze`, { method: "POST" }),

  chat: (id: number, question: string) =>
    request(`/api/v1/mediation/sessions/${id}/chat`, {
      method: "POST",
      json: { question },
      timeoutMs: AI_CHAT_TIMEOUT_MS,
    }),

  uploadDocument: (id: number, file: File, partyType: "PARTY_A" | "PARTY_B", documentType = "OTHER") => {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("party_type", partyType);
    formData.append("document_type", documentType);
    const headers: Record<string, string> = {};
    if (typeof window !== "undefined") {
      const token = localStorage.getItem("accessToken");
      if (token) headers["Authorization"] = `Bearer ${token}`;
    }
    return fetch(`${BASE}/api/v1/mediation/sessions/${id}/documents`, {
      method: "POST",
      headers,
      body: formData,
      credentials: "include",
    }).then(async r => { const body = await r.json(); if (!r.ok) throw new ApiError(r.status, body?.message ?? "Upload failed", body); return body; });
  },

  uploadBatch: (id: number, files: { file: File; tag: string; docType: string }[]) => {
    const formData = new FormData();
    files.forEach(f => {
      formData.append("files", f.file);
    });
    files.forEach(f => formData.append("tags", f.tag));
    files.forEach(f => formData.append("document_types", f.docType));
    const headers: Record<string, string> = {};
    if (typeof window !== "undefined") {
      const token = localStorage.getItem("accessToken");
      if (token) headers["Authorization"] = `Bearer ${token}`;
    }
    return fetch(`${BASE}/api/v1/mediation/sessions/${id}/documents/batch`, {
      method: "POST",
      headers,
      body: formData,
      credentials: "include",
    }).then(async r => { const body = await r.json(); if (!r.ok) throw new ApiError(r.status, body?.message ?? "Batch upload failed", body); return body; });
  },

  update: (id: number, data: { title?: string; party_a_name?: string; party_b_name?: string; dispute_summary?: string }) =>
    request(`/api/v1/mediation/sessions/${id}`, {
      method: "PUT",
      json: data,
    }),

  syncFromDocs: (id: number) =>
    request(`/api/v1/mediation/sessions/${id}/sync-from-docs`, { method: "POST" }),

  deleteDocument: (sessionId: number, docId: number) =>
    request(`/api/v1/mediation/sessions/${sessionId}/documents/${docId}`, { method: "DELETE" }),

  saveSettlement: (id: number, notes: string) =>
    request(`/api/v1/mediation/sessions/${id}/settlement`, {
      method: "PUT",
      json: { notes },
    }),

  updateStatus: (id: number, status: string) =>
    request(`/api/v1/mediation/sessions/${id}/status`, {
      method: "PUT",
      json: { status },
    }),
};

/* ------------------------------------------------------------------ */
/*  Judicial Cases                                                     */
/* ------------------------------------------------------------------ */

export interface JudicialCase {
  id: number;
  title: string;
  case_number?: string;
  status: string;
  pdf_filename?: string;
  page_count?: number;
  documents_analyzed?: boolean;
  created_at: string;
  updated_at: string;
}

export interface JudicialDocument {
  id: string;
  original_filename: string;
  file_url: string;
  wasabi_key?: string;
  file_size_bytes: number;
  document_type: string;
  page_count?: number;
  uploaded_at: string;
  page_summaries?: {
    page_number: number;
    summary?: string | null;
    status: string;
  }[];
}

export interface JudicialCaseDetail extends JudicialCase {
  pdf_url?: string;
  pdf_size_bytes?: number;
  parties?: unknown[];
  accused?: unknown[];
  witnesses?: unknown[];
  documents?: JudicialDocument[];
  evidence?: unknown[];
  chronology?: unknown[];
  case_brief?: unknown;
  legal_provisions?: unknown[];
  mediation_status?: "required" | "not_required" | "not_determined" | null;
  mediation_reason?: string | null;
  important_pages?: {
    page: string;
    title: string;
    reason: string;
  }[];
  police_station?: {
    station?: string;
    fir_number?: string;
    fir_date?: string;
    sections?: string;
    investigating_officer?: string;
    io_badge?: string;
    io_contact?: string;
    charge_sheet_status?: string;
  } | null;
  court_history?: {
    court?: string;
    stage?: string;
    date?: string;
    case_number?: string;
    action?: string;
    outcome?: string;
    page_reference?: string;
  }[];
}

export interface JudicialChatMessage {
  id: number;
  case_id: number;
  role: "user" | "assistant";
  content: string;
  citations?: unknown;
  created_at: string;
}

/** User-defined quick access card on the judge dashboard. */
export interface JudicialCaseCard {
  id: number;
  case_id: number;
  user_id: number;
  label: string;
  subtitle?: string | null;
  action_type: "chat" | "tab" | "folio" | "item";
  action_value: {
    query?: string;
    tab?: string;
    docId?: string;
    page?: number;
    index?: number;
  };
  icon?: string | null;
  color?: string | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export const judicialCases = {
  list: () =>
    request<{ success: boolean; data: JudicialCase[] }>(
      "/api/v1/judicial-cases"
    ),

  get: (id: number) =>
    request<{ success: boolean; data: JudicialCaseDetail }>(
      `/api/v1/judicial-cases/${id}`
    ),

  create: (data: { title: string; case_number?: string }) =>
    request<{ success: boolean; data: JudicialCase }>(
      "/api/v1/judicial-cases",
      { method: "POST", json: data }
    ),

  updateTitle: (id: number, title: string) =>
    request<{ success: boolean; data: JudicialCase }>(
      `/api/v1/judicial-cases/${id}`,
      { method: "PATCH", json: { title } }
    ),

  delete: (id: number) =>
    request(`/api/v1/judicial-cases/${id}`, { method: "DELETE" }),

  updatePdf: (id: number, data: {
    pdf_url: string;
    pdf_filename: string;
    pdf_size_bytes: number;
    page_count?: number;
  }) =>
    request<{ success: boolean; data: JudicialCase }>(
      `/api/v1/judicial-cases/${id}/pdf`,
      { method: "PUT", json: data }
    ),

  updateStructure: (id: number, structure: Record<string, unknown>) =>
    request<{ success: boolean; data: JudicialCaseDetail }>(
      `/api/v1/judicial-cases/${id}/structure`,
      { method: "PUT", json: structure }
    ),

  analyze: (id: number) =>
    request<{ success: boolean; data: { status: string } }>(
      `/api/v1/judicial-cases/${id}/analyze`,
      { method: "POST" }
    ),

  uploadDocuments: (id: number, files: { file: File; docType: string }[]) => {
    const formData = new FormData();
    files.forEach(f => formData.append("files", f.file));
    files.forEach(f => formData.append("document_types", f.docType));
    const headers: Record<string, string> = {};
    if (typeof window !== "undefined") {
      const token = localStorage.getItem("accessToken");
      if (token) headers["Authorization"] = `Bearer ${token}`;
    }
    return fetch(`${BASE}/api/v1/judicial-cases/${id}/documents`, {
      method: "POST",
      headers,
      body: formData,
      credentials: "include",
    }).then(async r => {
      const body = await r.json();
      if (!r.ok) throw new ApiError(r.status, body?.message ?? "Upload failed", body);
      return body as { success: boolean; data: JudicialCaseDetail };
    });
  },

  deleteDocument: (id: number, docId: string) =>
    request<{ success: boolean; data: JudicialCaseDetail }>(
      `/api/v1/judicial-cases/${id}/documents/${docId}`,
      { method: "DELETE" }
    ),

  getPageSummary: (id: number, docId: string, page: number) =>
    request<{
      success: boolean;
      data: { page_number: number; summary: string; status: string };
    }>(`/api/v1/judicial-cases/${id}/documents/${docId}/pages/${page}`),

  summarizeAllPages: (id: number, docId: string) =>
    request<{
      success: boolean;
      data: { page_number: number; summary: string; status: string }[];
    }>(`/api/v1/judicial-cases/${id}/documents/${docId}/summarize-all`, {
      method: "POST",
    }),

  chatHistory: (id: number) =>
    request<{ success: boolean; data: JudicialChatMessage[] }>(
      `/api/v1/judicial-cases/${id}/chat`
    ),

  chat: (id: number, question: string) =>
    request<{
      success: boolean;
      data: { answer: string; citations?: unknown[]; message_id: number };
    }>(`/api/v1/judicial-cases/${id}/chat`, {
      method: "POST",
      json: { question },
      timeoutMs: AI_CHAT_TIMEOUT_MS,
    }),

  /* User-defined quick access cards */
  listCards: (id: number) =>
    request<{ success: boolean; data: JudicialCaseCard[] }>(
      `/api/v1/judicial-cases/${id}/cards`
    ),

  createCard: (id: number, data: Partial<JudicialCaseCard>) =>
    request<{ success: boolean; data: JudicialCaseCard }>(
      `/api/v1/judicial-cases/${id}/cards`,
      { method: "POST", json: data }
    ),

  updateCard: (id: number, cardId: number, data: Partial<JudicialCaseCard>) =>
    request<{ success: boolean; data: JudicialCaseCard }>(
      `/api/v1/judicial-cases/${id}/cards/${cardId}`,
      { method: "PUT", json: data }
    ),

  deleteCard: (id: number, cardId: number) =>
    request(`/api/v1/judicial-cases/${id}/cards/${cardId}`, {
      method: "DELETE",
    }),
};

/* ------------------------------------------------------------------ */
/*  Case Workspace — per-page document summaries                       */
/* ------------------------------------------------------------------ */

export interface WorkspaceDocument {
  id: number;
  original_filename: string;
  file_sha256: string;
  file_url?: string | null;
  num_pages: number;
  status: string;
  created_at: string;
  updated_at?: string;
  is_new?: boolean;
  page_summaries?: {
    page_number: number;
    summary?: string | null;
    page_text?: string | null;
    status: string;
    updated_at?: string;
  }[];
}

export const workspace = {
  /** Upload a PDF into the workspace. Re-uploading the same bytes returns the stored doc + summaries. */
  uploadDocument: (file: File) => {
    const formData = new FormData();
    formData.append("file", file);
    const headers: Record<string, string> = {};
    if (typeof window !== "undefined") {
      const token = localStorage.getItem("accessToken");
      if (token) headers["Authorization"] = `Bearer ${token}`;
    }
    return fetch(`${BASE}/api/v1/ai/workspace/documents`, {
      method: "POST",
      headers,
      body: formData,
      credentials: "include",
    }).then(async (r) => {
      const body = await r.json();
      if (!r.ok) throw new ApiError(r.status, body?.message ?? "Upload failed", body);
      return body as { success: boolean; data: WorkspaceDocument };
    });
  },

  /** List every workspace document for the current user (view anytime). */
  list: () =>
    request<{ success: boolean; data: WorkspaceDocument[] }>(
      "/api/v1/ai/workspace/documents"
    ),

  /** Fetch a document with all stored page summaries. */
  get: (id: number) =>
    request<{ success: boolean; data: WorkspaceDocument }>(
      `/api/v1/ai/workspace/documents/${id}`
    ),

  /** Stream the stored PDF bytes back (view anytime without re-upload). */
  getFile: async (id: number): Promise<ArrayBuffer> => {
    const headers: Record<string, string> = {
      "X-Requested-With": "XMLHttpRequest",
    };
    if (typeof window !== "undefined") {
      const token = localStorage.getItem("accessToken");
      if (token) headers["Authorization"] = `Bearer ${token}`;
    }
    const res = await fetch(`${BASE}/api/v1/ai/workspace/documents/${id}/file`, {
      headers,
      credentials: "include",
    });
    if (!res.ok) {
      if (res.status === 401) handleUnauthorized();
      throw new ApiError(res.status, res.statusText);
    }
    return res.arrayBuffer();
  },

  /** Get one page's summary — generated + persisted on first hit, cached after. */
  getPageSummary: (id: number, page: number) =>
    request<{
      success: boolean;
      data: { page_number: number; summary: string; status: string };
    }>(`/api/v1/ai/workspace/documents/${id}/pages/${page}`),

  /** Backfill every page's summary in one request. */
  summarizeAll: (id: number) =>
    request(`/api/v1/ai/workspace/documents/${id}/summarize-all`, {
      method: "POST",
    }),

  delete: (id: number) =>
    request(`/api/v1/ai/workspace/documents/${id}`, { method: "DELETE" }),
};

/* ------------------------------------------------------------------ */
/*  Profile                                                            */
/* ------------------------------------------------------------------ */

export interface UserProfile {
  id: number;
  email: string;
  role: string;
  account_status: string;
  email_verified: boolean;
  created_at: string;
  profile?: {
    first_name?: string;
    last_name?: string;
    employee_id?: string;
    cadre_service?: string;
    designation_rank?: string;
    profile_photo_url?: string;
    head_office_address?: string;
    branch_office_address?: string;
    country?: string;
    state?: string;
    district?: string;
    city?: string;
    preferred_language?: string;
  };
}

export interface UpdateProfilePayload {
  first_name?: string;
  last_name?: string;
  phone?: string;
  employee_id?: string;
  cadre_service?: string;
  designation_rank?: string;
  head_office_address?: string;
  branch_office_address?: string;
  country?: string;
  state?: string;
  district?: string;
  city?: string;
  preferred_language?: string;
}

export interface CaseMemoryPreference {
  enabled: boolean;
  case_types: string[];
  court_types: string[];
  courts: string[];
}

export interface CaseMemoryResponse {
  preference: CaseMemoryPreference;
  available: {
    case_types: string[];
    court_types: string[];
    courts: string[];
  };
}

export interface PersonalLibraryDoc {
  id: number;
  title: string;
  doc_type: string;
  content: string;
  created_at?: string;
  updated_at?: string;
}

export interface UserMemoryItem {
  id: number;
  category: string;
  content: string;
  weight: number;
  pinned: boolean;
  created_at?: string;
  updated_at?: string;
}

export const user = {
  getProfile: () =>
    request<{ success: boolean; data: UserProfile }>("/api/v1/users/me"),

  updateProfile: (data: UpdateProfilePayload) =>
    request<{ success: boolean; message: string }>("/api/v1/users/me", {
      method: "PUT",
      json: data,
    }),

  getCaseMemoryPreference: () =>
    request<{ success: boolean; data: CaseMemoryResponse }>("/api/v1/users/me/case-memory"),

  updateCaseMemoryPreference: (data: CaseMemoryPreference) =>
    request<{ success: boolean; message: string; data: CaseMemoryPreference }>(
      "/api/v1/users/me/case-memory",
      {
        method: "PUT",
        json: data,
      }
    ),

  listPersonalLibrary: () =>
    request<{ success: boolean; data: PersonalLibraryDoc[] }>("/api/v1/users/me/personal-library"),

  createPersonalLibraryDoc: (data: { title: string; content: string; doc_type?: string }) =>
    request<{ success: boolean; data: PersonalLibraryDoc }>("/api/v1/users/me/personal-library", {
      method: "POST",
      json: data,
    }),

  suggestPersonalLibraryMemory: (content: string) =>
    request<{ success: boolean; data: { title: string; notes: string } }>(
      "/api/v1/users/me/personal-library/suggest",
      {
        method: "POST",
        json: { content },
      }
    ),

  uploadPersonalLibraryDoc: (file: File, title?: string, docType?: string) => {
    const fd = new FormData();
    fd.append("file", file);
    if (title) fd.append("title", title);
    if (docType) fd.append("doc_type", docType);
    return request<{ success: boolean; data: PersonalLibraryDoc }>(
      "/api/v1/users/me/personal-library/upload",
      {
        method: "POST",
        body: fd,
      }
    );
  },

  updatePersonalLibraryDoc: (id: number, data: Partial<Pick<PersonalLibraryDoc, "title" | "content" | "doc_type">>) =>
    request<{ success: boolean; data: PersonalLibraryDoc }>(`/api/v1/users/me/personal-library/${id}`, {
      method: "PATCH",
      json: data,
    }),

  deletePersonalLibraryDoc: (id: number) =>
    request<{ success: boolean }>(`/api/v1/users/me/personal-library/${id}`, {
      method: "DELETE",
    }),

  listMemories: () =>
    request<{ success: boolean; data: UserMemoryItem[] }>("/api/v1/users/me/memories"),

  createMemory: (data: { content: string; category?: string; pinned?: boolean }) =>
    request<{ success: boolean; data: UserMemoryItem }>("/api/v1/users/me/memories", {
      method: "POST",
      json: data,
    }),

  updateMemory: (id: number, data: { content?: string; pinned?: boolean; category?: string }) =>
    request<{ success: boolean; data: UserMemoryItem }>(`/api/v1/users/me/memories/${id}`, {
      method: "PATCH",
      json: data,
    }),

  deleteMemory: (id: number) =>
    request<{ success: boolean }>(`/api/v1/users/me/memories/${id}`, {
      method: "DELETE",
    }),
};

/* ------------------------------------------------------------------ */
/*  Notifications                                                      */
/* ------------------------------------------------------------------ */

export interface AppNotification {
  id: number;
  type: string;
  title: string;
  message: string;
  priority?: string;
  status?: string;
  read_at?: string | null;
  action_url?: string | null;
  action_text?: string | null;
  created_at: string;
  sender?: { id: number; email: string } | null;
}

export interface NotificationStats {
  total: number;
  unread: number;
  by_type?: Record<string, number>;
  by_priority?: Record<string, number>;
}

export const notifications = {
  list: (params: { limit?: number; offset?: number; unread_only?: boolean } = {}) => {
    const qs = new URLSearchParams();
    if (params.limit !== undefined) qs.set("limit", String(params.limit));
    if (params.offset !== undefined) qs.set("offset", String(params.offset));
    if (params.unread_only !== undefined) qs.set("unread_only", String(params.unread_only));
    const s = qs.toString();
    return request<{ success: boolean; data: { notifications: AppNotification[]; total: number; has_more: boolean } }>(
      `/api/v1/notifications${s ? `?${s}` : ""}`
    );
  },

  stats: () =>
    request<{ success: boolean; data: NotificationStats }>("/api/v1/notifications/stats"),

  markRead: (id: number) =>
    request<{ success: boolean }>(`/api/v1/notifications/${id}/read`, { method: "PUT" }),

  markAllRead: () =>
    request<{ success: boolean }>("/api/v1/notifications/read/all", { method: "PUT" }),
};

/* ------------------------------------------------------------------ */
/*  Admin Panel                                                        */
/* ------------------------------------------------------------------ */

export interface AdminPagination {
  limit: number;
  offset: number;
  total: number;
  page?: number;
  total_pages?: number;
  pages?: number;
}

export interface AdminUser {
  id: number;
  email: string;
  role: string;
  account_status: string;
  first_name?: string | null;
  last_name?: string | null;
  email_verified?: boolean;
  whatsapp_number?: string | null;
  whatsapp_verified?: boolean;
  created_at?: string;
  updated_at?: string;
  profile?: {
    first_name?: string | null;
    last_name?: string | null;
    employee_id?: string | null;
    designation_rank?: string | null;
    cadre_service?: string | null;
    district?: string | null;
    state?: string | null;
    profile_photo_url?: string | null;
  } | null;
  subscription?: {
    id: number;
    status: string;
    plan_id?: number | null;
    plan?: { id: number; name?: string } | null;
    start_date?: string;
    end_date?: string | null;
  } | null;
}

export interface AdminCase {
  id: number;
  case_title: string;
  status?: string;
  priority?: string | null;
  officer_user_id?: number | null;
  assigned_cvo_id?: number | null;
  assigned_legal_board_id?: number | null;
  statement_of_charges?: string | null;
  imputation?: string | null;
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;
  officer?: { id: number; email: string; profile?: { first_name?: string | null; last_name?: string | null } | null } | null;
  assigned_cvo?: { id: number; email: string; profile?: { first_name?: string | null; last_name?: string | null } | null } | null;
  assigned_legal_board?: { id: number; email: string; profile?: { first_name?: string | null; last_name?: string | null } | null } | null;
}

export interface AdminJudicialCase {
  id: number;
  title: string;
  case_number?: string | null;
  status?: string;
  pdf_filename?: string | null;
  pdf_size_bytes?: number | null;
  page_count?: number | null;
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;
  user?: { id: number; email: string } | null;
}

export interface AdminSubscription {
  id: number;
  user_id: number | null;
  plan_id: number | null;
  status: string;
  start_date: string;
  end_date?: string | null;
  amount_paid?: number | null;
  last_reminder_sent_at?: string | null;
  created_at?: string;
  updated_at?: string;
  user?: { id: number; email: string; first_name?: string | null; last_name?: string | null } | null;
  plan?: { id: number; name?: string; price_monthly?: number; price_yearly?: number } | null;
}

export interface AdminPlan {
  id: number;
  name: string;
  price_monthly: number | null;
  price_quarterly?: number | null;
  price_half_yearly?: number | null;
  price_yearly: number | null;
  is_popular?: boolean;
  features: Record<string, unknown>;
  active_subscriptions?: number;
  is_active?: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface AdminAuditLog {
  id: number;
  user_id?: number | null;
  action?: string | null;
  details?: string | Record<string, unknown> | null;
  previous_hash?: string | null;
  current_hash?: string | null;
  created_at?: string;
  user?: { id: number; email: string; profile?: { first_name?: string | null; last_name?: string | null } | null } | null;
}

export const admin = {
  /* ---- Users ---- */
  listUsers: (params: {
    limit?: number;
    offset?: number;
    search?: string;
    role?: string;
    account_status?: string;
  } = {}) => {
    const qs = new URLSearchParams();
    if (params.limit !== undefined) qs.set("limit", String(params.limit));
    if (params.offset !== undefined) qs.set("offset", String(params.offset));
    if (params.search) qs.set("q", params.search);
    if (params.role) qs.set("role", params.role);
    if (params.account_status) qs.set("account_status", params.account_status);
    const s = qs.toString();
    return request<{ success: boolean; data: { data: AdminUser[]; pagination: AdminPagination } }>(
      `/api/v1/admin/users${s ? `?${s}` : ""}`
    );
  },

  getUser: (userId: number) =>
    request<{
      success: boolean;
      data: {
        user: AdminUser;
        subscriptions: AdminSubscription[];
        cases: AdminCase[];
        audit_logs: AdminAuditLog[];
      };
    }>(`/api/v1/admin/users/${userId}`),

  updateUserStatus: (userId: number, account_status: string) =>
    request<{ success: boolean; message: string }>(`/api/v1/admin/users/${userId}/status`, {
      method: "PUT",
      json: { account_status },
    }),

  updateUserRole: (userId: number, role: string) =>
    request<{ success: boolean; message: string }>(`/api/v1/admin/users/${userId}/role`, {
      method: "PUT",
      json: { role },
    }),

  /** Sign in as another account. Returns tokens for the target session. */
  impersonate: (userId: number) =>
    request<{ success: boolean; data: AuthTokens }>(`/api/v1/admin/users/${userId}/impersonate`, {
      method: "POST",
    }),

  createUser: (data: { email: string; password: string; role: string }) =>
    request<{ success: boolean; data: AdminUser }>("/api/v1/auth/register", {
      method: "POST",
      json: data,
    }),

  listCVOs: () =>
    request<{ success: boolean; data: AdminUser[] }>("/api/v1/admin/users/cvos/assignment"),

  /* ---- Cases ---- */
  listCases: (params: {
    limit?: number;
    offset?: number;
    status?: string;
    search?: string;
    deleted?: boolean;
  } = {}) => {
    const qs = new URLSearchParams();
    if (params.limit !== undefined) qs.set("limit", String(params.limit));
    if (params.offset !== undefined) qs.set("offset", String(params.offset));
    if (params.status) qs.set("status", params.status);
    if (params.search) qs.set("q", params.search);
    if (params.deleted) qs.set("deleted", "true");
    const s = qs.toString();
    return request<{ success: boolean; data: { data: AdminCase[]; total: number } }>(
      `/api/v1/admin/cases${s ? `?${s}` : ""}`
    );
  },

  createCase: (data: { title: string; description: string; officer_id: number }) =>
    request<{ success: boolean; data: AdminCase }>("/api/v1/admin/cases", {
      method: "POST",
      json: data,
    }),

  updateCase: (
    caseId: number,
    data: { case_title?: string; description?: string; priority?: string; officer_id?: number }
  ) =>
    request<{ success: boolean; data: AdminCase }>(`/api/v1/admin/cases/${caseId}`, {
      method: "PUT",
      json: data,
    }),

  deleteCase: (caseId: number) =>
    request<{ success: boolean; message: string }>(`/api/v1/admin/cases/${caseId}`, {
      method: "DELETE",
    }),

  restoreCase: (caseId: number) =>
    request<{ success: boolean; message: string }>(`/api/v1/admin/cases/${caseId}/restore`, {
      method: "POST",
    }),

  listJudicialCases: (params: {
    limit?: number;
    offset?: number;
    status?: string;
    search?: string;
    deleted?: boolean;
  } = {}) => {
    const qs = new URLSearchParams();
    if (params.limit !== undefined) qs.set("limit", String(params.limit));
    if (params.offset !== undefined) qs.set("offset", String(params.offset));
    if (params.status) qs.set("status", params.status);
    if (params.search) qs.set("q", params.search);
    if (params.deleted) qs.set("deleted", "true");
    const s = qs.toString();
    return request<{ success: boolean; data: { data: AdminJudicialCase[]; total: number } }>(
      `/api/v1/admin/judicial-cases${s ? `?${s}` : ""}`
    );
  },

  deleteJudicialCase: (caseId: number) =>
    request<{ success: boolean; message: string }>(`/api/v1/admin/judicial-cases/${caseId}`, {
      method: "DELETE",
    }),

  restoreJudicialCase: (caseId: number) =>
    request<{ success: boolean; message: string }>(`/api/v1/admin/judicial-cases/${caseId}/restore`, {
      method: "POST",
    }),

  createJudicialCase: (data: { title: string; case_number?: string; user_id?: number }) =>
    request<{ success: boolean; data: AdminJudicialCase }>("/api/v1/judicial-cases", {
      method: "POST",
      json: data,
    }),

  updateJudicialCase: (
    caseId: number,
    data: { title?: string; case_number?: string | null; user_id?: number }
  ) =>
    request<{ success: boolean; data: AdminJudicialCase }>(`/api/v1/admin/judicial-cases/${caseId}`, {
      method: "PUT",
      json: data,
    }),

  assignCaseToCVO: (caseId: number, cvo_id: number) =>
    request<{ success: boolean; data: AdminCase }>(`/api/v1/cases/${caseId}/assign-cvo`, {
      method: "POST",
      json: { cvo_id },
    }),

  /* ---- Subscriptions ---- */
  listSubscriptions: (params: {
    limit?: number;
    offset?: number;
    user?: string;
    planId?: number;
    status?: string;
  } = {}) => {
    const qs = new URLSearchParams();
    if (params.limit !== undefined) qs.set("limit", String(params.limit));
    if (params.offset !== undefined) qs.set("offset", String(params.offset));
    if (params.user) qs.set("user", params.user);
    if (params.planId !== undefined) qs.set("planId", String(params.planId));
    if (params.status) qs.set("status", params.status);
    const s = qs.toString();
    return request<{ success: boolean; data: { data: AdminSubscription[]; total: number } }>(
      `/api/v1/admin/subscriptions${s ? `?${s}` : ""}`
    );
  },

  getSubscription: (id: number) =>
    request<{ success: boolean; data: AdminSubscription }>(`/api/v1/admin/subscriptions/${id}`),

  createSubscription: (data: {
    user_id: number;
    plan_id: number;
    status: string;
    start_date: string;
    end_date?: string;
  }) =>
    request<{ success: boolean; data: AdminSubscription }>("/api/v1/admin/subscriptions", {
      method: "POST",
      json: data,
    }),

  updateSubscription: (id: number, data: Partial<AdminSubscription>) =>
    request<{ success: boolean; data: AdminSubscription }>(`/api/v1/admin/subscriptions/${id}`, {
      method: "PUT",
      json: data,
    }),

  deleteSubscription: (id: number) =>
    request<{ success: boolean; message: string }>(`/api/v1/admin/subscriptions/${id}`, {
      method: "DELETE",
    }),

  resendReminder: (id: number) =>
    request<{ success: boolean; message: string }>(`/api/v1/admin/subscriptions/${id}/resend-reminder`, {
      method: "POST",
    }),

  /* ---- Plans / packages ---- */
  listPlans: (params: { limit?: number; offset?: number; q?: string } = {}) => {
    const qs = new URLSearchParams();
    if (params.limit !== undefined) qs.set("limit", String(params.limit));
    if (params.offset !== undefined) qs.set("offset", String(params.offset));
    // Backend reads `q` (AdminPlanQueryDto); a `name` param is ignored there and
    // the filter silently returns everything.
    if (params.q) qs.set("q", params.q);
    const s = qs.toString();
    return request<{ success: boolean; data: { data: AdminPlan[]; total: number } }>(
      `/api/v1/admin/plans${s ? `?${s}` : ""}`
    );
  },

  createPlan: (data: {
    name: string;
    price_monthly?: number;
    price_quarterly?: number | null;
    price_half_yearly?: number | null;
    price_yearly?: number | null;
    is_popular?: boolean;
    features?: Record<string, unknown>;
  }) =>
    request<{ success: boolean; data: AdminPlan }>("/api/v1/plans", {
      method: "POST",
      json: data,
    }),

  updatePlan: (id: number, data: Partial<AdminPlan>) =>
    request<{ success: boolean; data: AdminPlan }>(`/api/v1/admin/plans/${id}`, {
      method: "PUT",
      json: data,
    }),

  deletePlan: (id: number) =>
    request<{ success: boolean; message: string }>(`/api/v1/admin/plans/${id}`, {
      method: "DELETE",
    }),

  /* ---- Stats & audit ---- */
  dashboardStats: () =>
    request<{ success: boolean; data: Record<string, unknown> }>("/api/v1/admin/stats/dashboard"),

  comprehensiveStats: () =>
    request<{ success: boolean; data: Record<string, unknown> }>("/api/v1/admin/stats/comprehensive"),

  auditLogs: (params: { limit?: number; offset?: number; search?: string; user_id?: number; action?: string; impersonated_by?: number } = {}) => {
    const qs = new URLSearchParams();
    if (params.limit !== undefined) qs.set("limit", String(params.limit));
    if (params.offset !== undefined) qs.set("offset", String(params.offset));
    if (params.search) qs.set("q", params.search);
    if (params.user_id !== undefined) qs.set("user_id", String(params.user_id));
    if (params.action) qs.set("action", params.action);
    if (params.impersonated_by !== undefined) qs.set("impersonated_by", String(params.impersonated_by));
    const s = qs.toString();
    return request<{ success: boolean; data: { data: AdminAuditLog[]; total: number } }>(
      `/api/v1/admin/audit-logs${s ? `?${s}` : ""}`
    );
  },

  /** Live server health + uptime. */
  systemStatus: () =>
    request<{
      success: boolean;
      data: {
        uptime_seconds: number;
        started_at: string;
        pid: number;
        node_env: string;
        node_version: string;
        platform: string;
        arch: string;
      };
    }>("/api/v1/admin/system/status"),
};

/* ------------------------------------------------------------------ */
/*  AI usage & cost budgets (admin/owner panel)                        */
/* ------------------------------------------------------------------ */

export interface AiUsageTotals {
  calls: number;
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
  cost_usd: number;
}

export interface AiUsageSeriesPoint extends AiUsageTotals {
  /** ISO timestamp of the truncated bucket start. */
  bucket: string;
}

export interface AiFeatureUsageRow extends AiUsageTotals {
  feature: string;
}

export interface AiBudgetInfo {
  /** $/month ceiling — null means unlimited. */
  limit_usd: number | null;
  source: "owner" | "plan" | "default" | "none";
  /** Explicit per-user override row value (null when none). */
  override_monthly_limit_usd: number | null;
}

export interface AiUserUsageRow extends AiUsageTotals {
  user_id: number;
  name: string;
  email: string;
  role: string;
  budget: AiBudgetInfo;
}

export interface AiResourceUsageRow extends AiUsageTotals {
  resource_type: string;
  resource_id: number;
}

export interface AiUsageSummary {
  range: string;
  window_start: string;
  totals: AiUsageTotals;
  series: AiUsageSeriesPoint[];
  features: AiFeatureUsageRow[];
  default_budget_usd: number | null;
  budget: AiBudgetInfo & { used_usd: number };
}

export type AiUsageRange = "day" | "week" | "month" | "year" | "all";

/** Per-model USD per 1M tokens. Object form splits input/output legs. */
export type AiModelPrice =
  | number
  | { input: number; output: number };

export interface AiUsageConfig {
  default_budget_usd: number | null;
  /** Model → price per 1M tokens (legacy plain number = both legs). */
  model_prices: Record<string, AiModelPrice> | null;
}

export const aiUsage = {
  summary: (range: AiUsageRange = "month", userId?: number) => {
    const qs = new URLSearchParams({ range });
    if (userId !== undefined) qs.set("user_id", String(userId));
    return request<{ success: boolean; data: AiUsageSummary }>(
      `/api/v1/admin/ai-usage/summary?${qs.toString()}`
    );
  },

  users: (range: AiUsageRange = "month") =>
    request<{ success: boolean; data: AiUserUsageRow[] }>(
      `/api/v1/admin/ai-usage/users?range=${range}`
    ),

  resources: (range: AiUsageRange = "month", type?: string) => {
    const qs = new URLSearchParams({ range });
    if (type) qs.set("type", type);
    return request<{ success: boolean; data: AiResourceUsageRow[] }>(
      `/api/v1/admin/ai-usage/resources?${qs.toString()}`
    );
  },

  config: () =>
    request<{ success: boolean; data: AiUsageConfig }>("/api/v1/admin/ai-usage/config"),

  updateConfig: (data: { default_budget_usd?: number; model_prices?: Record<string, AiModelPrice> }) =>
    request<{ success: boolean; data: { updated: string[] } }>("/api/v1/admin/ai-usage/config", {
      method: "PUT",
      json: data,
    }),

  setBudget: (userId: number, monthlyLimitUsd: number) =>
    request<{ success: boolean; data: AiBudgetInfo & { default_budget_usd: number | null } }>(
      `/api/v1/admin/ai-usage/users/${userId}/budget`,
      { method: "PUT", json: { monthly_limit_usd: monthlyLimitUsd } }
    ),

  deleteBudget: (userId: number) =>
    request<{ success: boolean; data: AiBudgetInfo & { default_budget_usd: number | null } }>(
      `/api/v1/admin/ai-usage/users/${userId}/budget`,
      { method: "DELETE" }
    ),
};

/* ------------------------------------------------------------------ */
/*  System settings (admin)                                            */
/* ------------------------------------------------------------------ */

export const systemSettings = {
  get: () =>
    request<{ success: boolean; data: Record<string, string> }>("/api/v1/settings"),

  update: (settings: Record<string, string>) =>
    request<{ success: boolean; message: string }>("/api/v1/settings", {
      method: "PUT",
      json: { settings },
    }),
};

/* ------------------------------------------------------------------ */
/*  Admin env overrides (whitelisted keys, masked responses)           */
/* ------------------------------------------------------------------ */

export interface AdminEnvKeyInfo {
  key: string;
  label: string;
  description: string;
  readonly: boolean;
  secret: boolean;
  type: "text" | "number" | "url";
  is_set: boolean;
  /** Masked "••••••••" for readonly/secret keys; effective value otherwise. */
  value: string | null;
  overridden: boolean;
}

export interface AdminEnvOverridesInfo {
  entries: AdminEnvKeyInfo[];
  editable_keys: string[];
}

export const adminEnvOverrides = {
  list: () =>
    request<{ success: boolean; data: AdminEnvOverridesInfo }>(
      "/api/v1/admin/env-overrides"
    ),

  save: (overrides: Record<string, string>) =>
    request<{ success: boolean; message: string }>(
      "/api/v1/admin/env-overrides",
      { method: "PUT", json: { overrides } }
    ),

  clear: (key: string) =>
    request<{ success: boolean; message: string }>(
      `/api/v1/admin/env-overrides/${encodeURIComponent(key)}`,
      { method: "DELETE" }
    ),
};

/* ------------------------------------------------------------------ */
/*  Rate-limit policies (owner)                                        */
/* ------------------------------------------------------------------ */

export type RateLimitKind = "global" | "group" | "specific";

export interface RateLimitPolicyUsage {
  hits: number;
  blocked: number;
  resetInSeconds: number | null;
}

export interface RateLimitPolicyInfo {
  code: string;
  kind: RateLimitKind;
  method: string | null;
  path: string | null;
  label: string;
  limit: number;
  window_minutes: number;
  enabled: boolean;
  description: string | null;
  usage: RateLimitPolicyUsage;
}

export interface RateLimitPolicyClient {
  identifier: string;
  kind: "user" | "ip";
  hits: number;
  resetInSeconds: number | null;
}

export interface RateLimitUserRow {
  code: string;
  label: string;
  hits: number;
  limit: number;
  window_minutes: number;
  resetInSeconds: number | null;
}

export const rateLimits = {
  overview: () =>
    request<{ success: boolean; data: { generatedAt: string; policies: RateLimitPolicyInfo[] } }>(
      "/api/v1/admin/rate-limits/overview"
    ),

  policyClients: (code: string) =>
    request<{ success: boolean; data: { policy: RateLimitPolicyInfo; clients: RateLimitPolicyClient[] } }>(
      `/api/v1/admin/rate-limits/policy/${encodeURIComponent(code)}/clients`
    ),

  userUsage: (userId: number) =>
    request<{ success: boolean; data: { userId: number; rows: RateLimitUserRow[] } }>(
      `/api/v1/admin/rate-limits/user/${userId}/usage`
    ),

  userUsageByEmail: (email: string) =>
    request<{ success: boolean; data: { userId: number; rows: RateLimitUserRow[] } }>(
      `/api/v1/admin/rate-limits/user/by-email/${encodeURIComponent(email)}/usage`
    ),

  updatePolicy: (
    code: string,
    patch: { limit?: number; window_minutes?: number; enabled?: boolean; label?: string; description?: string }
  ) =>
    request<{ success: boolean; data: unknown }>(
      `/api/v1/admin/rate-limits/policies/${encodeURIComponent(code)}`,
      { method: "PUT", json: patch }
    ),

  reset: (payload: { target: "policy" | "user" | "ip" | "all"; code?: string; id?: number | string; email?: string }) =>
    request<{ success: boolean; data: { cleared: number } }>("/api/v1/admin/rate-limits/reset", {
      method: "POST",
      json: payload,
    }),
};
