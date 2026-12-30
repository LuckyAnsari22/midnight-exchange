// The room, on one stage in the middle of the page.
import { PALETTES } from "./palettes.js";
import { paint } from "./stage.js";
import { drawRoom, LANDSCAPE, PORTRAIT, W } from "./room.js";

// While Lucky chooses: ?palette=tube, screen or bulb, and ?mood=noise or song.
const ask = new URLSearchParams(location.search);
const colours = PALETTES[ask.get("palette")] ?? PALETTES.tube, mood = ask.get("mood") === "song" ? "song" : "noise";
const TOLD = {
  noise: "A room at night, cut open like a doll's house. Someone sits on the floor holding an old phone, head down. All 40 lamps on the wall are lit.",
  song: "The same room in warm light. One lamp is lit, a record is on the turntable, and all three sound bars are filled.",
};
const stage = document.getElementById("stage");
const scene = drawRoom(mood);

const show = () => paint(stage, scene, W, innerHeight > innerWidth ? PORTRAIT : LANDSCAPE, colours, innerWidth, innerHeight);
document.body.style.background = colours[0];
document.getElementById("told").textContent = TOLD[mood];
addEventListener("resize", show);
show();
