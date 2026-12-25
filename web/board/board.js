// The stage: one canvas in the middle of the page, scaled by whole numbers so every pixel stays square.
import { PALETTES } from "./palettes.js";
import { drawRoom, LANDSCAPE, PORTRAIT, W } from "./room.js";

// While Lucky chooses: ?palette=tube, screen or bulb, and ?mood=noise or song.
const ask = new URLSearchParams(location.search);
const colours = PALETTES[ask.get("palette")] ?? PALETTES.tube, mood = ask.get("mood") === "song" ? "song" : "noise";
const TOLD = {
  noise: "A room at night, cut open like a doll's house. Someone sits on the floor holding an old phone, head down. All 40 lamps on the wall are lit.",
  song: "The same room in warm light. One lamp is lit, a record is on the turntable, and all three sound bars are filled.",
};
const stage = document.getElementById("stage"), pen = stage.getContext("2d");
const rgb = colours.map((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)));
const scene = drawRoom(mood);

function show() {
  const view = innerHeight > innerWidth ? PORTRAIT : LANDSCAPE, sharp = devicePixelRatio || 1;
  const size = Math.max(1, Math.floor(Math.min((innerWidth * sharp) / view.w, (innerHeight * sharp) / view.h)));
  const small = new OffscreenCanvas(view.w, view.h), ink = small.getContext("2d"), pixels = ink.createImageData(view.w, view.h);
  for (let y = 0; y < view.h; y++) for (let x = 0; x < view.w; x++) pixels.data.set([...rgb[scene[(y + view.y) * W + x + view.x]], 255], (y * view.w + x) * 4);
  ink.putImageData(pixels, 0, 0);
  stage.width = view.w * size; stage.height = view.h * size;
  stage.style.width = `${stage.width / sharp}px`; stage.style.height = `${stage.height / sharp}px`;
  pen.imageSmoothingEnabled = false;
  pen.drawImage(small, 0, 0, stage.width, stage.height);
}
document.body.style.background = colours[0];
document.getElementById("told").textContent = TOLD[mood];
addEventListener("resize", show);
show();
