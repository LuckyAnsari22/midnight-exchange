import type { Store } from "../store/store.ts";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

/** Public case board: rumours and ending tallies only. Never caller ids or numbers. */
export function boardHtml(store: Store, phone: string): string {
  const w = store.db.world;
  const rumours = w.rumours.slice(-8).reverse().map((r) => `<li>${esc(r.text)}</li>`).join("") || "<li>The board is empty. Ring the exchange.</li>";
  const e = w.endings ?? {};
  return `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Midnight Exchange</title>
<style>body{background:#12100d;color:#e8dcc4;font:18px/1.5 Georgia,serif;max-width:640px;margin:3rem auto;padding:0 1rem}
h1{letter-spacing:.1em}a,.num{color:#e0a64a}li{margin:.4rem 0}small{color:#9a8f78}</style>
<h1>MIDNIGHT EXCHANGE</h1>
<p>Someone cut the line the night of the flood. Ring the operator and find out who.</p>
<p class="num">${esc(phone)}</p>
<h2>Rumours on the board</h2><ul>${rumours}</ul>
<h2>Cases closed</h2><p>Truth found: ${e.truth ?? 0} &middot; Innocent blamed: ${e.wrong ?? 0}</p>
<small>Fictional characters. Calls use AI voices.</small>`;
}
