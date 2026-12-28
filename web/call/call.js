// The front page: one button that calls her from the browser, and her room, following that call.
// The call itself is Twilio's Voice JavaScript SDK, loaded by index.html as window.Twilio.
import { PALETTES } from "/board/palettes.js";
import { paint } from "/board/stage.js";
import { drawRoom, LANDSCAPE, PORTRAIT, W } from "/board/room.js";
import { picture, START, step, words } from "/call/flow.js";

const $ = (id) => document.getElementById(id);
const page = document.documentElement; // innerWidth would grow with a canvas that is too wide, as after turning a phone
let state = START, call = null, device = null, live = null, drawn = "";

function show() {
  const { button, busy, status } = words(state);
  $("call").textContent = button;
  $("call").disabled = busy;
  if ($("status").textContent !== status) $("status").textContent = status;
  $("picture").textContent = picture(state);
  $("tape").hidden = !state.tape || state.phase !== "ended";
  if (state.tape) $("tape").href = `/tape/${state.tape}`;

  const view = page.clientHeight > page.clientWidth ? PORTRAIT : LANDSCAPE;
  const look = [state.song, state.lit, state.pieces, page.clientWidth, page.clientHeight, devicePixelRatio].join();
  if (look === drawn) return;
  drawn = look;
  paint($("room"), drawRoom(state.song ? "song" : "noise", { lit: state.lit, pieces: state.pieces }), W, view, PALETTES.tube, page.clientWidth, Math.max(view.h, page.clientHeight - 220));
}
const tell = (event) => { state = step(state, event); show(); };

/** Everything the call was using. Safe to run twice. */
function tidy() {
  live?.close(); device?.destroy();
  live = device = call = null;
}
const fail = (why) => { tidy(); tell({ type: "problem", why }); };

/** Follow our own call among everyone's, by the code we gave it. */
function follow(code) {
  live = new EventSource("/live");
  live.onmessage = (m) => { const event = JSON.parse(m.data); if (event.v === 1 && event.call === code) tell({ type: "live", event }); };
  // The picture is extra: a call never waits long for it.
  return new Promise((ready) => { live.onopen = ready; setTimeout(ready, 1500); });
}

async function ring() {
  tell({ type: "press" });
  if (!window.Twilio?.Device) return fail("offline");
  try {
    // Twilio's advice: ask before making the Device, so a refusal can be explained. Then let the microphone go again.
    const mic = await navigator.mediaDevices.getUserMedia({ audio: true });
    mic.getTracks().forEach((t) => t.stop());
  } catch (e) { return fail(e?.name === "NotFoundError" ? "no_mic" : "mic"); }

  let pass;
  try {
    const res = await fetch("/call-token", { method: "POST" });
    pass = await res.json();
    if (!res.ok) return fail(pass.reason);
  } catch { return fail("offline"); }

  try {
    const code = [...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, "0")).join("");
    await follow(code);
    device = new Twilio.Device(pass.token, { codecPreferences: ["opus", "pcmu"], logLevel: "error", appName: "one-line-at-a-time" });
    device.on("error", () => fail("call"));
    tell({ type: "connecting" });
    const mine = await device.connect({ params: { code } });
    if (state.phase !== "ringing") return mine.disconnect(); // they hung up while it was still dialling
    call = mine;
    mine.on("accept", () => tell({ type: "answered" }));
    mine.on("error", () => fail("call"));
    for (const over of ["disconnect", "cancel", "reject"]) mine.on(over, () => { if (call === mine) { tidy(); tell({ type: "hungup" }); } });
  } catch { fail("call"); }
}

$("call").onclick = () => {
  if (state.phase === "ringing" || state.phase === "talking") { const mine = call; mine?.disconnect(); if (!mine) { tidy(); tell({ type: "hungup" }); } }
  else ring();
};
addEventListener("resize", show);
show();

// Is calling from here set up, and is there a number for a phone?
try {
  const { browser, phone } = await (await fetch("/call-info")).json();
  if (phone) { $("phone").hidden = false; $("number").textContent = phone; $("number").href = `tel:${phone}`; }
  if (!browser) { $("call").hidden = true; $("status").textContent = phone ? "Call her from your phone." : "Calling from this page isn't set up yet."; }
} catch { /* the button will explain if the server is really gone */ }
