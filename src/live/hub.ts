/** Sends screen events to browsers as server-sent events, on GET /live. See docs/EVENTS.md. */
import type { ServerResponse } from "node:http";
import type { ScreenEvent } from "../game/events.ts";

const screens = new Set<ServerResponse>();
export function watch(res: ServerResponse) {
  res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache" });
  res.write(": connected\n\n");
  screens.add(res);
  res.on("close", () => screens.delete(res));
}
/** A slow or broken screen never holds up a call. */
export const publish = (event: ScreenEvent) => { for (const s of screens) s.write(`data: ${JSON.stringify(event)}\n\n`); };
