import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { readFileSync } from "node:fs";
import { arrange, BARS, isTape } from "./game/tape.ts";
import { WebSocketServer } from "ws";
import { config, productionProblems } from "./config.ts";
import { Store } from "./store/store.ts";
import { admit, CLOSED_LINE } from "./store/limits.ts";
import { relayTwiml, sayAndHangup } from "./call/twiml.ts";
import { validSignature, validRelaySignature } from "./call/signature.ts";
import { handleCall } from "./call/session.ts";
import { audioProblems, clipFile, clipLengths, digest } from "./call/clips.ts";
import { watch } from "./live/hub.ts";
import { LINES, SAFETY_LINES } from "./content.ts";
import { ttftSummary } from "./metrics.ts";

const problems = productionProblems(process.env, SAFETY_LINES.filter((key) => !LINES[key].text), audioProblems(config.audioDir, true));
if (problems.length) {
  console.error(`Refusing to start in production:\n- ${problems.join("\n- ")}`);
  process.exit(1);
}

const missing = Object.entries(clipLengths()).filter(([, seconds]) => !seconds).map(([clip]) => clip);
if (missing.length) console.warn(`No clip for: ${missing.join(", ")}. She has a line for each.`);

/** The pixel screen. Only these files are served. */
const BOARD: Record<string, string> = { "index.html": "text/html", "board.js": "text/javascript", "room.js": "text/javascript", "palettes.js": "text/javascript" };
const store = new Store();
const token = process.env.TWILIO_AUTH_TOKEN;

const readForm = (req: IncomingMessage) =>
  new Promise<Record<string, string>>((res) => {
    let b = ""; req.on("data", (d) => (b += d));
    req.on("end", () => res(Object.fromEntries(new URLSearchParams(b))));
  });

const signed = (req: IncomingMessage, params: Record<string, string>) =>
  validSignature(token, `https://${config.publicHost}${req.url}`, params, req.headers["x-twilio-signature"] as string | undefined);

const xml = (res: ServerResponse, body: string) => { res.setHeader("content-type", "text/xml"); res.end(body); };

const http = createServer(async (req, res) => {
  const path = (req.url ?? "").split("?")[0];
  if (path === "/health") { res.end("ok"); return; }
  if (path === "/metrics") { res.setHeader("content-type", "application/json"); res.end(JSON.stringify({ ttft_ms: ttftSummary() })); return; }

  if (path === "/live") { watch(res); return; }
  if (path === "/board") { res.statusCode = 301; res.setHeader("location", "/board/"); res.end(); return; }
  if (path.startsWith("/board/")) {
    const file = path.slice(7) || "index.html", type = Object.hasOwn(BOARD, file) && BOARD[file];
    if (type) { res.setHeader("content-type", `${type}; charset=utf-8`); res.setHeader("cache-control", "no-cache"); res.end(readFileSync(new URL(`../web/board/${file}`, import.meta.url))); return; }
  }
  if (path.startsWith("/tape/")) {
    // The id is the whole tape, so there is nothing to look up and nothing about the caller to leak.
    const id = path.slice(6);
    if (isTape(id)) { res.setHeader("content-type", "application/json"); res.end(JSON.stringify({ tape: id, bars: BARS, ...arrange(id) })); return; }
  }
  if (path.startsWith("/audio/")) {
    const clip = clipFile(path);
    if (clip) {
      // Twilio keeps its own copy, and asks with this tag whether the file has changed.
      const tag = `"${digest(clip)}"`;
      res.setHeader("etag", tag); res.setHeader("cache-control", "no-cache");
      if (req.headers["if-none-match"] === tag) { res.statusCode = 304; res.end(); return; }
      res.setHeader("content-type", "audio/wav"); res.setHeader("content-length", clip.length);
      res.end(clip); return;
    }
  }

  if (path === "/twiml" && req.method === "POST") {
    const params = await readForm(req);
    if (!signed(req, params)) { res.statusCode = 403; res.end("bad signature"); return; }
    const caller = store.caller(params.From ?? "unknown");
    const verdict = admit(store, caller.id);
    xml(res, verdict.ok ? relayTwiml() : sayAndHangup(CLOSED_LINE));
    return;
  }
  res.statusCode = 404; res.end();
});

const wss = new WebSocketServer({ noServer: true });
http.on("upgrade", (req, socket, head) => {
  const refuse = (status: string) => socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
  socket.on("error", () => socket.destroy());
  const url = req.url ?? "";
  if (url.split("?")[0] !== "/relay") return refuse("404 Not Found");
  if (!validRelaySignature(token, config.publicHost, url, req.headers["x-twilio-signature"] as string | undefined)) return refuse("403 Forbidden");
  wss.handleUpgrade(req, socket, head, (ws) => handleCall(ws, store));
});

http.listen(config.port, () => console.log(`One Line at a Time listening on :${config.port}`));
