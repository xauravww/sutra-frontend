/**
 * Streaming tests for the chat transport.
 *
 * Two layers:
 * 1. SseParser unit tests, including chunk boundaries taken from the middle of
 *    a field and CRLF line endings (the cases the old `split("\n\n")` reader
 *    silently dropped).
 * 2. An end to end run of aiChat.sendMessageStream against a real local HTTP
 *    server that writes SSE frames with delays, so "tokens arrive before the
 *    answer is finished" is actually observed rather than assumed.
 *
 * Run: npm run test:stream
 */
import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { SseParser } from "../src/lib/sse.ts";

/* ------------------------------------------------------------------ */
/*  Parser                                                             */
/* ------------------------------------------------------------------ */

const event = (obj) => `data: ${JSON.stringify(obj)}\n\n`;

test("parses one event split at every possible byte", () => {
  const payload = event({ type: "chunk", content: "hello world" });
  for (let cut = 1; cut < payload.length; cut++) {
    const parser = new SseParser();
    const messages = [
      ...parser.push(payload.slice(0, cut)),
      ...parser.push(payload.slice(cut)),
    ];
    assert.equal(messages.length, 1, `split at ${cut}`);
    assert.deepEqual(JSON.parse(messages[0].data), { type: "chunk", content: "hello world" });
  }
});

test("parses several events delivered in a single chunk", () => {
  const parser = new SseParser();
  const messages = parser.push(
    event({ type: "chunk", content: "a" }) +
      event({ type: "chunk", content: "b" }) +
      event({ type: "done" })
  );
  assert.deepEqual(
    messages.map((m) => JSON.parse(m.data).type),
    ["chunk", "chunk", "done"]
  );
});

test("accepts CRLF line endings", () => {
  const parser = new SseParser();
  const messages = parser.push('data: {"type":"chunk","content":"x"}\r\n\r\n');
  assert.equal(messages.length, 1);
  assert.equal(JSON.parse(messages[0].data).content, "x");
});

test("joins multi-line data fields with a newline", () => {
  const parser = new SseParser();
  const messages = parser.push('data: {"type":"chunk",\ndata: "content":"ok"}\n\n');
  assert.equal(messages.length, 1);
  assert.deepEqual(JSON.parse(messages[0].data), { type: "chunk", content: "ok" });
});

test("ignores heartbeat comments and keeps the following event", () => {
  const parser = new SseParser();
  const messages = parser.push(": ping\n\n: ping\n\n" + event({ type: "chunk", content: "z" }));
  assert.equal(messages.length, 1);
  assert.equal(JSON.parse(messages[0].data).content, "z");
});

test("flush emits an event the server closed without a blank line", () => {
  const parser = new SseParser();
  const streamed = parser.push('data: {"type":"done","assistantMessage":{"id":7}}');
  assert.equal(streamed.length, 0);
  const tail = parser.flush();
  assert.equal(tail.length, 1);
  assert.equal(JSON.parse(tail[0].data).assistantMessage.id, 7);
});

test("preserves event names", () => {
  const parser = new SseParser();
  const messages = parser.push('event: chunk\ndata: {"type":"chunk"}\n\n');
  assert.equal(messages[0].event, "chunk");
});

/* ------------------------------------------------------------------ */
/*  End to end transport                                               */
/* ------------------------------------------------------------------ */

/** Multipart bodies are not worth parsing properly; read the two fields out. */
function field(raw, name) {
  const match = new RegExp(`name="${name}"\\r\\n\\r\\n([\\s\\S]*?)\\r\\n--`).exec(raw);
  return match ? match[1] : "";
}

const serverState = {
  doneWritten: false,
  sawRetry: false,
  lastContent: "",
};

const server = http.createServer((req, res) => {
  let raw = "";
  req.on("data", (chunk) => (raw += chunk));
  req.on("end", async () => {
    const content = field(raw, "content");
    serverState.lastContent = content;
    serverState.sawRetry = field(raw, "retry") === "true";
    serverState.doneWritten = false;

    const send = (payload) => res.write(`data: ${JSON.stringify(payload)}\n\n`);
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

    if (content === "unauthorized") {
      res.writeHead(401, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ message: "Session expired" }));
      return;
    }

    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
    });

    if (content === "server-error") {
      send({ type: "userMessage", userMessage: { id: 1, role: "user", content, created_at: "" } });
      send({ type: "chunk", content: "Half an ans" });
      await sleep(20);
      send({ type: "error", message: "The model stopped early." });
      res.end();
      return;
    }

    if (content === "abort") {
      send({ type: "chunk", content: "Partial" });
      // Keep the socket open; the client is expected to cancel.
      return;
    }

    if (content === "empty") {
      send({ type: "chunk", content: "  " });
      send({
        type: "done",
        assistantMessage: { id: 51, role: "assistant", content: "", created_at: "" },
      });
      res.end();
      return;
    }

    if (content === "tail") {
      send({ type: "chunk", content: "No trailing blank line" });
      // Deliberately no "\n\n" before closing.
      res.write(
        `data: ${JSON.stringify({
          type: "done",
          assistantMessage: { id: 42, role: "assistant", content: "No trailing blank line", created_at: "" },
        })}`
      );
      res.end();
      return;
    }

    // Default: a normal three token answer with heartbeats in between.
    send({ type: "userMessage", userMessage: { id: 3, role: "user", content, created_at: "" } });
    for (const token of ["Under ", "the CCS ", "(CCA) Rules"]) {
      send({ type: "chunk", content: token });
      await sleep(40);
      res.write(": ping\n\n");
    }
    serverState.doneWritten = true;
    send({
      type: "done",
      assistantMessage: { id: 9, role: "assistant", content: "Under the CCS (CCA) Rules", created_at: "" },
    });
    res.end();
  });
});

await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const { port } = server.address();
process.env.NEXT_PUBLIC_API_URL = `http://127.0.0.1:${port}`;

const { aiChat, ApiError, isAbortError } = await import("../src/lib/api.ts");

test.after(() => server.close());

test("streams each token before the answer finishes", async () => {
  const chunks = [];
  let firstChunkBeforeDone = null;
  const result = await aiChat.sendMessageStream(7, "ok", {
    onChunk: (delta) => {
      if (firstChunkBeforeDone === null) firstChunkBeforeDone = !serverState.doneWritten;
      chunks.push(delta);
    },
  });

  assert.deepEqual(chunks, ["Under ", "the CCS ", "(CCA) Rules"]);
  assert.equal(firstChunkBeforeDone, true, "first token must arrive before done is written");
  assert.equal(result.content, "Under the CCS (CCA) Rules");
  assert.equal(result.assistantMessage.id, 9);
});

test("reports the stored user message", async () => {
  let stored = null;
  await aiChat.sendMessageStream(7, "ok", { onUserMessage: (m) => (stored = m) });
  assert.equal(stored.id, 3);
  assert.equal(stored.content, "ok");
});

test("rejects a server error event and keeps partial text", async () => {
  const chunks = [];
  let doneCalled = false;
  await assert.rejects(
    () =>
      aiChat.sendMessageStream(7, "server-error", {
        onChunk: (d) => chunks.push(d),
        onDone: () => (doneCalled = true),
      }),
    (err) => {
      assert.ok(err instanceof ApiError);
      assert.match(err.message, /stopped early/);
      return true;
    }
  );
  assert.deepEqual(chunks, ["Half an ans"]);
  assert.equal(doneCalled, false);
});

test("an empty answer is a retryable failure, not a blank bubble", async () => {
  let doneCalled = false;
  await assert.rejects(
    () => aiChat.sendMessageStream(7, "empty", { onDone: () => (doneCalled = true) }),
    (err) => {
      assert.ok(err instanceof ApiError);
      assert.match(err.message, /came back empty/);
      assert.equal(err.aborted, false);
      return true;
    }
  );
  assert.equal(doneCalled, false);
});

test("recovers the final event when the server omits the trailing blank line", async () => {
  const result = await aiChat.sendMessageStream(7, "tail", {});
  assert.equal(result.assistantMessage.id, 42);
  assert.equal(result.content, "No trailing blank line");
});

test("rejects with an abort error when the caller cancels", async () => {
  const controller = new AbortController();
  const promise = aiChat.sendMessageStream(7, "abort", {
    signal: controller.signal,
    onChunk: () => controller.abort(),
  });
  await assert.rejects(promise, (err) => {
    assert.equal(isAbortError(err), true);
    assert.equal(err.message, "Response stopped.");
    return true;
  });
});

test("sends the retry flag and omits it otherwise", async () => {
  await aiChat.sendMessageStream(7, "ok", { retry: true });
  assert.equal(serverState.sawRetry, true);

  await aiChat.sendMessageStream(7, "ok", {});
  assert.equal(serverState.sawRetry, false);
});

test("surfaces a non-200 response as an ApiError with the server message", async () => {
  await assert.rejects(
    () => aiChat.sendMessageStream(7, "unauthorized", {}),
    (err) => {
      assert.ok(err instanceof ApiError);
      assert.equal(err.status, 401);
      assert.equal(err.message, "Session expired");
      return true;
    }
  );
});

test("surfaces a lost connection as a retryable ApiError", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new TypeError("fetch failed");
  };
  try {
    await assert.rejects(
      () => aiChat.sendMessageStream(7, "ok", {}),
      (err) => {
        assert.ok(err instanceof ApiError);
        assert.equal(err.aborted, false);
        assert.match(err.message, /connection to the server was lost/);
        return true;
      }
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});
