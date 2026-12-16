// A page of Bracken Vales from several seeds, side by side, to choose one by eye.
//   node scripts/examples/vale-preview.mjs out.html [first seed] [count]
import fs from "node:fs";
import { generateVale, centre } from "./vale.mjs";

const [out = "vale-preview.html", first = "1", count = "9"] = process.argv.slice(2);
const COLOUR = {
  grassland: "#9cc96f", farmland: "#d3cf7a", heath: "#a8935e", scrub: "#8a9c5c", forest: "#4f8a45",
  hills: "#c9b083", mountains: "#9a8b7e", marsh: "#86a596",
};
const S = 14; // px per hex width
const R = S / Math.sqrt(3);

function svg(v) {
  const P = ([x, y]) => [x * S, y * S];
  const corners = (x, y) => {
    const [cx, cy] = P(centre(x, y));
    return [[cx, cy - R], [cx + S / 2, cy - R / 2], [cx + S / 2, cy + R / 2], [cx, cy + R], [cx - S / 2, cy + R / 2], [cx - S / 2, cy - R / 2]];
  };
  const poly = (x, y) => corners(x, y).map((p) => p.map((n) => n.toFixed(1)).join(",")).join(" ");
  const out = [];
  const isRoad = new Set(v.road), isRiver = new Set(v.river);
  // the part of each cell: road sections and the two sites count as parts too
  const partOf = new Map(v.owner);
  v.sections.forEach((s, i) => s.forEach((k) => partOf.set(k, `r${i}`)));
  partOf.set(v.village, "village");
  if (v.caves) partOf.set(v.caves, "caves");
  for (const c of v.cells.values()) {
    const k = `${c.x},${c.y}`;
    out.push(`<polygon points="${poly(c.x, c.y)}" fill="${COLOUR[c.ground]}"/>`);
    if (c.terrain === "impassable") out.push(`<polygon points="${poly(c.x, c.y)}" fill="url(#cross)"/>`);
    else if (c.terrain === "difficult" && c.ground !== "forest" && c.ground !== "mountains") out.push(`<polygon points="${poly(c.x, c.y)}" fill="url(#hatch)"/>`);
    if (isRiver.has(k)) out.push(`<polygon points="${poly(c.x, c.y)}" fill="#7fb6de" fill-opacity=".85"/>`);
  }
  // boundaries between parts: thin; the map's edge: none
  const EDGE = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0]];
  const DIR = { 0: 0, 1: 1, 2: 2, 3: 3, 4: 4, 5: 5 }; // neighbour i shares edge i (up-right, right, down-right, down-left, left, up-left)
  const nb = (x, y) => (y % 2 ? [[1, -1], [1, 0], [1, 1], [0, 1], [-1, 0], [0, -1]] : [[0, -1], [1, 0], [0, 1], [-1, 1], [-1, 0], [-1, -1]]).map(([dx, dy]) => [x + dx, y + dy]);
  const lines = [];
  for (const c of v.cells.values()) {
    const me = partOf.get(`${c.x},${c.y}`);
    nb(c.x, c.y).forEach(([x, y], i) => {
      const other = partOf.get(`${x},${y}`);
      if (other === undefined || other === me || `${x},${y}` < `${c.x},${c.y}`) return;
      const cs = corners(c.x, c.y), [a, b] = EDGE[DIR[i]];
      lines.push(`M${cs[a][0].toFixed(1)} ${cs[a][1].toFixed(1)}L${cs[b][0].toFixed(1)} ${cs[b][1].toFixed(1)}`);
    });
  }
  out.push(`<path d="${lines.join("")}" stroke="#2b2b2b" stroke-opacity=".45" stroke-width=".8" fill="none"/>`);
  // the road through the centres of its hexes
  const pts = v.road.map((k) => P(centre(...k.split(",").map(Number))));
  out.push(`<polyline points="${pts.map((p) => p.map((n) => n.toFixed(1)).join(",")).join(" ")}" fill="none" stroke="#7a5230" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>`);
  const mark = (k, ch, fill) => { if (!k) return; const [cx, cy] = P(centre(...k.split(",").map(Number))); out.push(`<circle cx="${cx}" cy="${cy}" r="${R * 0.95}" fill="${fill}" stroke="#222" stroke-width="1"/><text x="${cx}" y="${cy + 3.5}" text-anchor="middle" font-size="10" font-weight="700" fill="#fff">${ch}</text>`); };
  mark(v.village, "V", "#b0413e");
  mark(v.caves, "C", "#4a3b6b");
  if (v.bridge) { const [cx, cy] = P(centre(...v.bridge.split(",").map(Number))); out.push(`<rect x="${cx - 4}" y="${cy - 2}" width="8" height="4" fill="#ddd" stroke="#333" stroke-width=".8"/>`); }
  const w = (v.W + 1) * S, h = (v.H * Math.sqrt(3) / 2 + 0.6) * S;
  return `<svg viewBox="0 0 ${w.toFixed(0)} ${h.toFixed(0)}" width="${w.toFixed(0)}" height="${h.toFixed(0)}">${out.join("")}</svg>`;
}

const cards = [];
for (let i = 0; i < Number(count); i++) {
  const seed = Number(first) + i;
  const v = generateVale(seed, process.env.VALE_OPTS ? JSON.parse(process.env.VALE_OPTS) : {});
  const sizes = v.parts.map((p) => p.cells.length);
  const kinds = Object.entries(v.parts.reduce((m, p) => ((m[p.ground] = (m[p.ground] || 0) + 1), m), {})).map(([g, n]) => `${n} ${g}`).join(", ");
  cards.push(`<figure><figcaption><b>${String.fromCharCode(65 + i)}</b> · seed ${seed}</figcaption>${svg(v)}
    <p>${v.parts.length} areas (${Math.min(...sizes)}–${Math.max(...sizes)} hexes) and ${v.sections.length} road sections; road ${v.road.length} hexes.<br><span>${kinds}</span></p></figure>`);
}
const key = Object.entries(COLOUR).map(([g, c]) => `<span><i style="background:${c}"></i>${g}</span>`).join("");
fs.writeFileSync(out, `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Bracken Vale: candidates</title>
<meta name="claude:search" content="Nine generated hex maps of a fantasy valley, side by side, to pick one from. Each shows grassland, heath, forest, hills, mountains and marsh, a river from the north, a winding road through a village, and thin lines between areas. Like a procedural map generator gallery.">
<style>
  body { font: 14px/1.4 system-ui, sans-serif; margin: 20px; background: #f6f4ef; color: #222; }
  h1 { font-size: 20px; margin: 0 0 4px; } .lead { margin: 0 0 12px; color: #555; max-width: 70ch; }
  .key { display: flex; flex-wrap: wrap; gap: 12px; margin-bottom: 16px; font-size: 12px; }
  .key i { display: inline-block; width: 12px; height: 12px; border-radius: 2px; margin-right: 4px; vertical-align: -1px; border: 1px solid #0003; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(420px, 1fr)); gap: 18px; }
  figure { margin: 0; background: #fff; border: 1px solid #ddd; border-radius: 8px; padding: 10px; }
  figcaption { font-size: 15px; margin-bottom: 6px; } figure svg { width: 100%; height: auto; display: block; }
  figure p { margin: 6px 0 0; font-size: 12px; color: #555; } figure p span { color: #777; }
</style></head><body>
<h1>The Bracken Vale: candidates</h1>
<p class="lead">Each map is grown from a seed: height and wetness from noise, rising toward a ragged rim; a river running downhill from the north; a road routed from the west edge through the village (V) and over the river (white bar) to the east edge. Thin lines are the boundaries between areas. Cross-hatching is impassable (peaks, the deepest forest); light hatching is difficult going. C marks the caves. Pick one by its letter, and say what to change.</p>
<div class="key">${key}<span><i style="background:#7fb6de"></i>river</span><span><i style="background:#7a5230"></i>road</span></div>
<svg width="0" height="0" style="position:absolute"><defs>
  <pattern id="hatch" patternUnits="userSpaceOnUse" width="4" height="4" patternTransform="rotate(45)"><path d="M0 0V4" stroke="#5a4630" stroke-opacity=".35" stroke-width="1"/></pattern>
  <pattern id="cross" patternUnits="userSpaceOnUse" width="4" height="4" patternTransform="rotate(45)"><rect width="4" height="4" fill="#00000030"/><path d="M0 0V4M0 0H4" stroke="#1d1d1d" stroke-opacity=".6" stroke-width=".8"/></pattern>
</defs></svg>
<div class="grid">${cards.join("\n")}</div>
</body></html>
`);
console.log(`${count} vales written to ${out}`);
