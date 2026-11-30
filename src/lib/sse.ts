/**
 * Minimal, framework-free Server-Sent Events parser.
 *
 * The browser has no `EventSource` support for POST bodies, so the chat stream
 * is read with `fetch` + `ReadableStream` and parsed here. The parser is kept
 * separate from the API client so it can be unit tested without a DOM.
 *
 * It follows the wire format in the HTML spec:
 * - events are separated by a blank line
 * - `data:` fields accumulate into one payload joined by "\n"
 * - `event:` and `id:` fields are preserved
 * - lines starting with ":" are comments (used as keepalive pings)
 * - CRLF line endings are accepted
 * - a chunk can split a line, a field, or a whole event at any byte
 */

export interface SseMessage {
  /** Raw accumulated `data:` payload (still JSON for Sutra's stream). */
  data: string;
  /** Value of the `event:` field when the server set one. */
  event?: string;
  /** Value of the `id:` field when the server set one. */
  id?: string;
}

export class SseParser {
  private buffer = "";
  private dataLines: string[] = [];
  private eventName: string | undefined;
  private lastId: string | undefined;

  /** Feed decoded text. Returns every event completed by it. */
  push(chunk: string): SseMessage[] {
    const out: SseMessage[] = [];
    if (!chunk) return out;

    this.buffer += chunk;
    let newline = this.buffer.indexOf("\n");
    while (newline !== -1) {
      let line = this.buffer.slice(0, newline);
      this.buffer = this.buffer.slice(newline + 1);
      if (line.endsWith("\r")) line = line.slice(0, -1);
      this.consumeLine(line, out);
      newline = this.buffer.indexOf("\n");
    }
    return out;
  }

  /**
   * Flush whatever is left when the connection closed. Some servers close the
   * stream without a trailing blank line; without this the last event (often
   * the `done` event) would be dropped.
   */
  flush(): SseMessage[] {
    const out: SseMessage[] = [];
    if (this.buffer) {
      let line = this.buffer;
      if (line.endsWith("\r")) line = line.slice(0, -1);
      this.buffer = "";
      this.consumeLine(line, out);
    }
    this.dispatch(out);
    return out;
  }

  private consumeLine(line: string, out: SseMessage[]) {
    if (line === "") {
      this.dispatch(out);
      return;
    }
    if (line.startsWith(":")) return; // comment / keepalive

    const colon = line.indexOf(":");
    const field = colon === -1 ? line : line.slice(0, colon);
    let value = colon === -1 ? "" : line.slice(colon + 1);
    if (value.startsWith(" ")) value = value.slice(1);

    if (field === "data") this.dataLines.push(value);
    else if (field === "event") this.eventName = value;
    else if (field === "id") this.lastId = value;
    // `retry` is irrelevant here: reconnection is handled by the caller.
  }

  private dispatch(out: SseMessage[]) {
    const payload = this.dataLines.join("\n");
    const hasData = this.dataLines.length > 0;
    const event = this.eventName;
    const id = this.lastId;
    this.dataLines = [];
    this.eventName = undefined;
    // Per spec the id persists across events, but Sutra never sets it and
    // treating it as per-event keeps the state machine easy to reason about.
    this.lastId = undefined;
    if (!hasData) return;
    out.push({ data: payload, event, id });
  }
}
