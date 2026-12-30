// The page that plays one tape. The address says which: /tape/3f9a
import { PALETTES } from "/board/palettes.js";
import { paint } from "/board/stage.js";
import { drawCassette, H, PIECES, W } from "./cassette.js";
import { BAR_SECONDS, schedule } from "./sound.js";

const $ = (id) => document.getElementById(id);
const page = document.documentElement; // innerWidth would grow with a canvas that is too wide, as after turning a phone
const id = location.pathname.split("/").pop();
const still = matchMedia("(prefers-reduced-motion: reduce)");
const NAMES = { opening: "The noise stopped", drums: "The drums came back", bass: "The bass came back", melody: "The melody came back" };
const TOUCH = { spoke: "someone spoke", asked: "someone asked her a question", key: "someone pressed a key", waited: "someone waited with her" };

let tape, ctx = null, startedAt = 0, frame = 0, shown = "";

function draw() {
  const at = ctx ? Math.max(0, ctx.currentTime - startedAt) : 0, length = tape.bars * BAR_SECONDS;
  if (ctx && at >= length) return stop("The tape has finished.");
  const look = { done: at / length, bar: ctx ? Math.floor(at / BAR_SECONDS) : -1, turn: still.matches ? 0 : Math.floor(at * 3) };
  // Nothing moves between steps, so paint only when something changed.
  const now = [Math.round(look.done * 5), look.bar, look.turn, page.clientWidth, page.clientHeight, devicePixelRatio].join();
  if (now !== shown) { shown = now; paint($("cassette"), drawCassette(tape, look), W, { x: 0, y: 0, w: W, h: H }, PALETTES.tube, page.clientWidth, Math.max(H, page.clientHeight * 0.55)); }
  if (ctx) frame = requestAnimationFrame(draw);
}
function stop(why) {
  cancelAnimationFrame(frame);
  ctx?.close(); ctx = null;
  $("play").textContent = "Play"; $("told").textContent = why;
  draw();
}
async function play() {
  const mine = (ctx = new AudioContext());
  $("play").textContent = "Stop"; $("told").textContent = "Playing.";
  try { await mine.resume(); } catch { if (ctx === mine) stop("The sound wouldn't start. Press Play to try again."); return; }
  if (ctx !== mine) return; // stopped while the sound was starting
  startedAt = schedule(mine, tape);
  draw();
}

/** "1, 4 to 7" */
const runs = (bars) => bars.reduce((all, b) => { const last = all.at(-1); if (last && b === last[1] + 1) last[1] = b; else all.push([b, b]); return all; }, [])
  .map(([a, b]) => (a === b ? `${a}` : `${a} to ${b}`)).join(", ");
const line = (tag, text) => Object.assign(document.createElement(tag), { textContent: text });

try {
  const res = await fetch(`/tape/${id}.json`);
  if (!res.ok) throw new Error(String(res.status));
  tape = await res.json();
  document.title = `Tape ${tape.tape} from One Line at a Time`;
  $("title").textContent = `Tape ${tape.tape}`;
  $("story").append(...tape.story.map((s) => line("li", `${NAMES[s.part]} when ${TOUCH[s.touch]}, ${s.within ? `within ${s.within} seconds` : `after ${s.over} seconds or more`}.`)));
  $("bars").append(...PIECES.map((p) => {
    const at = (level) => tape[p].flatMap((l, n) => (l === level ? [n + 1] : []));
    return line("p", `The ${p} play${p === "drums" ? "" : "s"} in bars ${runs(at(2))} of ${tape.bars}${at(1).length ? `, and softly in ${runs(at(1))}` : ""}.`);
  }));
  $("play").disabled = $("copy").disabled = false;
  $("play").onclick = () => (ctx ? stop("Stopped.") : play());
  $("copy").onclick = async () => {
    try { await navigator.clipboard.writeText(location.href); $("copy").textContent = "Link copied"; $("told").textContent = "Link copied."; }
    catch { $("told").textContent = "Copy the address from your browser instead."; $("copy").textContent = "Copy the address instead"; }
    setTimeout(() => { $("copy").textContent = "Copy link"; }, 3000);
  };
  addEventListener("resize", draw);
  draw();
} catch {
  $("title").textContent = "This tape wouldn't load. Refresh the page to try again.";
}
