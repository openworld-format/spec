// Generates the example world "Brackenford" as a YAML folder (SPEC.md §14.2).
// An original world written for the OpenWorld Format: a village with its inn, shop, church and
// manor; the vale around it as a hexcrawl; and a cave in two levels.
// Usage (from the repo root):
//   node scripts/examples/brackenford.mjs examples/brackenford
//   node scripts/check.mjs examples/brackenford examples/brackenford.owf
//
// Every plan is written here as rooms on a shared grid per "system" (the village, the vale, each
// cave level); the shapes, origins, legends and passage cells are computed from it.
import YAML from "yaml";
import fs from "node:fs";
import path from "node:path";

const OUT = process.argv[2];
if (!OUT) throw new Error("usage: node scripts/examples/brackenford.mjs <output folder>");

// ---------- objects ----------
const files = []; // [relative path, object]
const all = new Map();
const put = (dir, obj) => { files.push([`${dir}/${obj.id}.yaml`, obj]); return obj; };
// every object is registered by id, so contents can be attached later
const reg = (o) => { if (all.has(o.id)) throw new Error(`duplicate id ${o.id}`); all.set(o.id, o); return o; };
const inside = (parentId, o) => {
  const p = all.get(parentId);
  if (!p) throw new Error(`unknown parent ${parentId} for ${o.id}`);
  (p.contents ||= []).push(reg(o));
  return o;
};
const chk = (skill, dc, note) => ({ skill, dc, ...(note ? { note } : {}) });
const read = (...lines) => "> [!read]\n" + lines.map((l) => `> ${l}`).join("\n>\n");
const srd = (name) => `srd-5.2:${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
const cre = (name, count = 1) => ({ name, ...(count > 1 ? { count } : {}), catalog: srd(name) });

// locations live in their own files, except rooms, which sit in their building's folder
const locations = new Map(); // id -> { obj, dir }
function loc(id, name, parent, extra = {}, dir = "places") {
  const o = reg({ id, type: "location", name, ...(parent ? { parent } : {}), ...extra });
  locations.set(id, { obj: o, dir });
  return o;
}
const passages = [];
function passage(id, name, a, b, extra = {}) {
  const o = reg({ id, type: "passage", name, a, b, ...extra });
  passages.push(o);
  return o;
}

// ---------- grids ----------
// A system is one coordinate space; a region is the cells of one location in it, in system
// coordinates, with `co` the system coordinates of cell (0, 0) of its parent's grid.
const HEX_N = { plain: [[0, -1], [1, 0], [0, 1], [-1, 1], [-1, 0], [-1, -1]], shifted: [[1, -1], [1, 0], [1, 1], [0, 1], [-1, 0], [0, -1]] };
const SQ_N = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const K = (x, y) => `${x},${y}`;
const XY = (k) => k.split(",").map(Number);
const systems = new Map();
const regions = new Map(); // location id -> region
function system(name, hex) { systems.set(name, { name, hex }); return name; }
function neighbours(sys, x, y) {
  const s = systems.get(sys);
  return (s.hex ? HEX_N[Math.abs(y) % 2 ? "shifted" : "plain"] : SQ_N).map(([dx, dy]) => [x + dx, y + dy]);
}
function region(id, sys, cells, { co = [0, 0], base = "." } = {}) {
  const r = { id, sys, co, cells: new Map(), glyphs: new Map(), legend: {}, terrain: {}, placed: true };
  for (const [x, y] of cells) r.cells.set(K(x, y), base);
  regions.set(id, r);
  return r;
}
const rect = (x0, y0, x1, y1) => { const out = []; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) out.push([x, y]); return out; };
// rooms written in local coordinates of their container, placed at `co` in the system
function rooms(sys, co, list, base = ".") {
  for (const [id, x0, y0, x1, y1] of list) region(id, sys, rect(x0 + co[0], y0 + co[1], x1 + co[0], y1 + co[1]), { co, base });
}
const TERRAIN_CHAR = { "shallow-water": "~", "deep-water": "=", difficult: ":" };
function terrain(id, cells, kind) {
  const r = regions.get(id);
  const g = TERRAIN_CHAR[kind];
  for (const [x, y] of cells) if (r.cells.has(K(x, y)) && !r.glyphs.has(K(x, y))) r.cells.set(K(x, y), g);
  r.terrain[g] = kind;
}
const POOL = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
function glyphFor(r, id) {
  const have = Object.entries(r.legend).find(([, v]) => v === id);
  if (have) return have[0];
  const g = [...POOL].find((c) => !(c in r.legend));
  r.legend[g] = id;
  return g;
}
function setGlyph(r, k, id) {
  if (!r.cells.has(k)) throw new Error(`${r.id}: cell ${k} is not in the room (for ${id})`);
  if (r.glyphs.has(k) && r.glyphs.get(k) !== id) throw new Error(`${r.id}: cell ${k} already holds ${r.glyphs.get(k)} (for ${id})`);
  r.glyphs.set(k, id);
  glyphFor(r, id);
}
// the free cell of a room nearest to (x, y) (local coordinates of its container)
function freeNear(r, x, y) {
  const [ax, ay] = [x + r.co[0], y + r.co[1]];
  let best = null, bd = Infinity;
  for (const k of r.cells.keys()) {
    if (r.glyphs.has(k)) continue;
    const [cx, cy] = XY(k);
    const d = (cx - ax) ** 2 + (cy - ay) ** 2;
    if (d < bd) { bd = d; best = k; }
  }
  return best;
}
// put an object on the plan, at the free cell nearest to the given local cell(s)
function mark(roomId, objId, ...cells) {
  const r = regions.get(roomId);
  if (!r) throw new Error(`no plan for ${roomId}`);
  for (const [x, y] of cells) setGlyph(r, freeNear(r, x, y), objId);
}
// a passage between two rooms of one system that touch: `width` facing pairs of cells, from the
// middle of the wall they share (or nearest to `near`, local coordinates of room a's container)
function link(id, name, a, b, extra = {}, { width = 1, near } = {}) {
  const ra = regions.get(a), rb = regions.get(b);
  if (ra.sys !== rb.sys) throw new Error(`${id}: ${a} and ${b} are not on one grid`);
  const pairs = [], loose = [];
  for (const k of ra.cells.keys()) {
    if (ra.glyphs.has(k)) continue;
    const [x, y] = XY(k);
    const across = neighbours(ra.sys, x, y).map(([nx, ny]) => K(nx, ny)).filter((n) => rb.cells.has(n) && !rb.glyphs.has(n));
    // a cell with one cell of b across is best; otherwise the glyph on b's side settles it (§8.7)
    if (across.length === 1) pairs.push([k, across[0]]);
    else if (across.length) loose.push([k, across[0]]);
  }
  if (!pairs.length && width === 1) pairs.push(...loose);
  if (!pairs.length) throw new Error(`${id}: ${a} and ${b} do not touch`);
  pairs.sort((p, q) => { const [px, py] = XY(p[0]), [qx, qy] = XY(q[0]); return py - qy || px - qx; });
  let start;
  if (near) {
    const [nx, ny] = [near[0] + ra.co[0], near[1] + ra.co[1]];
    const d = pairs.map(([k]) => { const [x, y] = XY(k); return (x - nx) ** 2 + (y - ny) ** 2; });
    start = Math.max(0, Math.min(pairs.length - width, d.indexOf(Math.min(...d)) - Math.floor((width - 1) / 2)));
  } else start = Math.max(0, Math.floor((pairs.length - width) / 2));
  for (const [ka, kb] of pairs.slice(start, start + width)) { setGlyph(ra, ka, id); setGlyph(rb, kb, id); }
  return passage(id, name, a, b, extra);
}
// a passage between rooms on different grids (stairs, a cave mouth): explicit cells and directions
function xlink(id, name, a, cellA, b, cellB, extra) {
  const ra = regions.get(a), rb = regions.get(b);
  if (ra) setGlyph(ra, K(cellA[0] + ra.co[0], cellA[1] + ra.co[1]), id);
  if (rb) setGlyph(rb, K(cellB[0] + rb.co[0], cellB[1] + rb.co[1]), id);
  return passage(id, name, a, b, extra);
}
// shape, origin, legend and terrain of every region, on its location
function emitShapes() {
  for (const r of regions.values()) {
    const o = all.get(r.id);
    const hex = systems.get(r.sys).hex;
    const xs = [...r.cells.keys()].map((k) => XY(k)[0]), ys = [...r.cells.keys()].map((k) => XY(k)[1]);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const rows = [];
    for (let y = y0; y <= y1; y++) {
      let row = "";
      for (let x = x0; x <= x1; x++) {
        const k = K(x, y);
        row += r.glyphs.has(k) ? glyphFor(r, r.glyphs.get(k)) : r.cells.get(k) ?? " ";
      }
      // hex: the odd rows of the parent's grid are the shifted ones (§8.6)
      if (hex && (y - r.co[1]) % 2) row = `>${row}`;
      rows.push(row.replace(/\s+$/, ""));
    }
    o.shape = rows.join("\n") + "\n";
    if (Object.keys(r.legend).length) o.legend = Object.fromEntries(Object.entries(r.legend).sort());
    if (Object.keys(r.terrain).length) o.terrain = r.terrain;
    if (r.placed) o.origin = { x: x0 - r.co[0], y: y0 - r.co[1] };
  }
}

// =====================================================================================
// the world
// =====================================================================================
files.push(["world.yaml", {
  format: "openworld",
  version: "0.5",
  world: {
    title: "Brackenford",
    system: "dnd5e-2024",
    description: [
      "A village at the ford of a small river, the vale of bracken and pasture around it, the Greywood beyond, and a cave in the hills that someone has been digging out.",
      "",
      "An original example world for the OpenWorld Format: a village with an inn, a shop, a church and a manor, each with its plans; a hexcrawl with a road, a river, undergrowth and forest, and random encounters on and off the road; and a cave in two levels, the first natural, the second cut by human hands. It has no story yet: the places, people and creatures are ready for one.",
      "",
      "Written for the OpenWorld Format and released under the Creative Commons Attribution 4.0 International License (CC BY 4.0). Creature and item names refer to the System Reference Document 5.2 by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd, licensed under CC BY 4.0.",
    ].join("\n"),
    orientation: { up: "n" },
  },
}]);

// ---------- templates ----------
const tpl = (o) => put("templates", reg({ ...o, template: true }));
tpl({ id: "bf-t-wolves", type: "mob", name: "Wolf pack", creatures: [cre("Wolf", 4)],
  behavior: "Circle at the edge of torchlight, then go for the weakest-looking. Flee once two are down." });
tpl({ id: "bf-t-bandits", type: "mob", name: "Road bandits", creatures: [cre("Bandit", 4), cre("Bandit Captain")],
  behavior: "Block the road with a felled tree and ask for a toll of 5 gp a head. Fight only if refused, and scatter when the captain falls." });
tpl({ id: "bf-t-boar", type: "mob", name: "Wild boar", creatures: [cre("Boar")], behavior: "Charges anything that comes between it and its sounder." });
tpl({ id: "bf-t-spiders", type: "mob", name: "Giant spiders", creatures: [cre("Giant Spider", 2)], behavior: "Wait in the canopy and drop on the last in line." });
tpl({ id: "bf-t-off-road", type: "encounter-table", name: "Off the road", die: "d8", when: "Once per 4 hours of travel off the road; an encounter on 1–2 on a d6, then roll here.",
  entries: [
    { range: 1, text: "A wolf pack on a fresh trail.", mob: "bf-t-wolves" },
    { range: 2, text: "A wild boar, rooting; it charges if approached.", mob: "bf-t-boar" },
    { range: 3, text: "A shepherd's lost ewe, caught in a bramble. Old Wenna pays a silver piece to have it back." },
    { range: 4, text: "Hunters from the manor, with two hounds. They ask whether the party has seen a white stag." },
    { range: 5, text: "A sudden squall: rain for an hour, visibility one hex, the river rises." },
    { range: 6, text: "A cairn of old stones, with a copper coin left on top. Whoever takes it is followed by crows for a day." },
    { range: 7, text: "Giant spiders, if in the forest; otherwise tracks of something large dragged toward the hills.", mob: "bf-t-spiders" },
    { range: 8, text: "A hare, a hawk, a fox: nothing at all, and the quiet of the vale." },
  ] });

// =====================================================================================
// the vale: a hexcrawl of half-mile hexes
// =====================================================================================
loc("bf-vale", "The Bracken Vale", null, {
  description: "A long green vale between wooded hills: pasture and bracken around a single road, a quick shallow river running north to south, and the Greywood closing in on every side.",
  notes: "Hexes are half a mile across. On foot, the party crosses 2 hexes an hour on the road or in the open vale, 1 hex an hour through the bracken brake or the Greywood.",
  grid: { size: 0.5, unit: "mi" },
}, "vale");
const VW = 24, VH = 16;
system("vale", true);
const forest = (x, y) => x <= 1 || x >= VW - 2 || y <= 1 || y >= VH - 2;
const brake = (x, y) => !forest(x, y) && (x <= 3 || x >= VW - 4 || y <= 3 || y >= VH - 4);
const road = (x, y) => (y === 9 && x <= 11) || (y === 8 && x >= 12);
const river = (x, y) => (y <= 4 && x === 16) || (y >= 5 && y <= 10 && x === 15) || (y >= 11 && x === 14);
const valeCells = { road: [], fields: [], brake: [], forest: [] };
for (let y = 0; y < VH; y++) for (let x = 0; x < VW; x++) {
  const kind = road(x, y) ? "road" : forest(x, y) ? "forest" : brake(x, y) ? "brake" : "fields";
  valeCells[kind].push([x, y]);
}
loc("bf-road", "The Vale Road", "bf-vale", {
  description: "A rutted cart road of packed earth, wide enough for one wagon, with grass down the middle. Every mile or so a moss-grown stone marks the distance to the ford.",
  notes: "Travel on the road is quick and fairly safe by day. Roll on *On the road* once per 4 hours of travel.",
}, "vale");
loc("bf-fields", "The open vale", "bf-vale", {
  description: "Rolling pasture cropped short by sheep, stone walls half-swallowed by turf, and the river glinting between alders.",
}, "vale");
loc("bf-brake", "The bracken brake", "bf-vale", {
  description: "Bracken taller than a man, tangled with bramble and young birch, where the pasture gives up and the forest has not yet begun.",
  conditions: ["difficult terrain"],
}, "vale");
loc("bf-forest", "The Greywood", "bf-vale", {
  description: "Old oak and holly, grey with lichen, crowding the hills. The light comes down green and the ground is soft with a hundred years of leaves.",
  conditions: ["dense forest", "lightly obscured"],
}, "vale");
region("bf-road", "vale", valeCells.road, { base: "_" });
region("bf-fields", "vale", valeCells.fields);
region("bf-brake", "vale", valeCells.brake);
region("bf-forest", "vale", valeCells.forest);
terrain("bf-brake", valeCells.brake, "difficult");
for (const id of ["bf-fields", "bf-brake", "bf-forest"]) terrain(id, [...regions.get(id).cells.keys()].map(XY).filter(([x, y]) => river(x, y)), "shallow-water");

// points of interest
const at = (sector, x, y, o) => { const r = inside(sector, o); mark(sector, o.id, [x, y]); return r; };
at("bf-road", 15, 8, { id: "bf-bridge", type: "fixture", name: "The old bridge",
  description: "Three stone arches over the river, worn smooth. A carved head on the keystone has lost its face to the weather.",
  interactions: "Fishing from the bridge for an hour catches supper on a DC 10 Wisdom (Survival) check." });
at("bf-road", 20, 8, { id: "bf-milestone", type: "fixture", name: "Milestone",
  description: "A stone post: BRACKENFORD III on one face, a weathered sun on the other." });
inside("bf-road", { id: "bf-road-table", type: "encounter-table", name: "On the road", die: "d8",
  when: "Once per 4 hours of travel on the road; an encounter on 1 on a d6, then roll here.",
  entries: [
    { range: "1-2", text: "A tinker's cart going to Brackenford, pots clanking. The tinker trades gossip for news." },
    { range: 3, text: "Pilgrims bound for the Chapel of the Dawn, singing badly." },
    { range: 4, text: "Two of the manor's guards on patrol. They ask the party's business, politely the first time." },
    { range: 5, text: "Bandits with a felled tree across the road.", mob: "bf-t-bandits" },
    { range: 6, text: "A broken wagon wheel and no wagon: the tracks leave the road toward the hills." },
    { range: 7, text: "A wolf pack crossing the road at dusk.", mob: "bf-t-wolves" },
    { range: 8, text: "A messenger on a lathered horse, riding for the manor, who will not stop." },
  ] });

at("bf-fields", 6, 5, { id: "bf-wenna", type: "npc", name: "Old Wenna", role: "shepherd", catalog: srd("Commoner"), attitude: "friendly",
  description: "A small, weathered woman in a sheepskin coat, with a crook taller than herself and three black-and-white dogs.",
  personality: "Talks to her dogs more than to people. Knows every hex of the vale and every rumour in it.",
  goals: "Keep her flock out of the brake, where things have been taking sheep." });
inside("bf-wenna", { id: "bf-wenna-hut", type: "fixture", name: "Wenna's hut", description: "A turf-roofed hut with a fold of drystone walls. A pot of mutton stew is always on." });
at("bf-fields", 14, 6, { id: "bf-mill", type: "fixture", name: "Fenwick's mill",
  description: "A timber watermill on the river, its wheel turning slowly. Flour dust hangs in the doorway.",
  interactions: "The miller sells flour and lets travellers sleep in the loft for a copper." });
inside("bf-fields", { id: "bf-fenwick", type: "npc", name: "Tobias Fenwick", role: "miller", catalog: srd("Commoner"), attitude: "neutral", where: "at the mill",
  personality: "Floury, suspicious, fair in his dealings.", goals: "Have the river cleared of the drowned tree jamming his race." });
at("bf-fields", 8, 11, { id: "bf-watchtower", type: "fixture", name: "Ruined watchtower",
  description: "The stump of a round tower, two storeys left of four, ivy to the top. It overlooks the road for miles in both directions.",
  interactions: "A DC 12 Wisdom (Survival) check finds a recent campfire and boot prints on the upper floor." });
inside("bf-watchtower", { id: "bf-lookouts", type: "mob", name: "Bandit lookouts", creatures: [cre("Bandit", 2)],
  behavior: "Watch the road and signal the band with a mirror. They run rather than fight.", presence: "by day" });
inside("bf-lookouts", { id: "bf-lookout-purse", type: "loot", coins: { sp: 14, cp: 30 }, items: [{ name: "Signal mirror", value: "5 gp" }] });
at("bf-fields", 18, 11, { id: "bf-stones", type: "fixture", name: "The Nine Maidens",
  description: "A ring of nine standing stones on a low rise, each leaning a little toward the centre.",
  interactions: "At dawn, the shadow of the tallest stone points toward the hills to the north-east." });
inside("bf-fields", { id: "bf-off-road-fields", type: "encounter-table", name: "Off the road: the open vale", from: "bf-t-off-road" });

at("bf-brake", 3, 6, { id: "bf-boar", type: "mob", name: "Old Tusker", from: "bf-t-boar",
  description: "A huge grey boar with a torn ear, known to every farmer in the vale." });
at("bf-brake", 12, 12, { id: "bf-dead-traveller", type: "loot", name: "A dead traveller's pack", container: "a torn leather pack, half-hidden in the bracken",
  coins: { gp: 3, sp: 11 }, items: [{ name: "Waterskin" }, { name: "Rations", quantity: 3 }, { name: "Dagger", catalog: srd("Dagger") }],
  description: "Bones picked clean, in rags of a good grey cloak.", visibility: "hidden", discovery: chk("Wisdom (Perception)", 12) });
inside("bf-brake", { id: "bf-off-road-brake", type: "encounter-table", name: "Off the road: the brake", from: "bf-t-off-road" });

at("bf-forest", 22, 13, { id: "bf-wolf-den", type: "mob", name: "The Greywood pack", from: "bf-t-wolves",
  description: "A den under the roots of a fallen oak, littered with bones." });
at("bf-forest", 12, 15, { id: "bf-webbed-hollow", type: "mob", name: "Webbed hollow", from: "bf-t-spiders",
  description: "Grey sheets of web between the holly trees; something wrapped hangs in the middle." });
inside("bf-webbed-hollow", { id: "bf-web-cocoon", type: "loot", container: "a wrapped bundle in the web", items: [{ name: "Silvered shortsword", value: "110 gp", catalog: srd("Shortsword") }, { name: "Potion of Healing", catalog: srd("Potion of Healing") }] });
at("bf-forest", 1, 5, { id: "bf-charcoal", type: "npc", name: "The charcoal burners", role: "woodcutters", catalog: srd("Commoner"), attitude: "neutral",
  description: "A family of four around a smoking turf mound, black to the elbows.",
  goals: "Sell charcoal at the shop and be left alone. They have heard digging under the hills at night." });
inside("bf-forest", { id: "bf-off-road-forest", type: "encounter-table", name: "Off the road: the Greywood", from: "bf-t-off-road" });

// =====================================================================================
// Brackenford: one 5 ft grid for the village and every building in it
// =====================================================================================
system("village", false);
loc("bf-village", "Brackenford", "bf-fields", {
  description: read("Thirty houses of grey stone and thatch along a single street, a green with a well, the squat tower of a chapel, and behind its walls the slate roofs of Bracken Hall."),
  notes: "About 150 people: farmers, shepherds, a smith, the miller up the river. The manor's guards keep the peace.",
  grid: { size: 5, unit: "ft" },
}, "village");
inside("bf-village", { id: "bf-market-day", type: "event", name: "Market day", trigger: "Every seventh day, from dawn to noon", repeat: "each",
  effect: "Stalls on the green: farmers, the tinker, a pie seller. Prices at Hobb's drop by a tenth, and every rumour in the vale is for sale." });

const street = loc("bf-street", "Main Street", "bf-village", {
  description: "A cobbled street, muddy at the edges, running east to west through the village. Houses lean over it on both sides.",
}, "village");
region("bf-street", "village", rect(0, 13, 43, 15), { base: "_" });
loc("bf-green", "The Green", "bf-village", {
  description: read("A square of cropped grass with a stone well in the middle and an old oak at the north end. Geese wander between the market posts."),
}, "village");
region("bf-green", "village", rect(14, 3, 27, 12));
loc("bf-lane", "Mill Lane", "bf-village", {
  description: "A narrow lane going north between cottages toward the river path and the mill.",
}, "village");
region("bf-lane", "village", rect(39, 0, 41, 12), { base: "_" });

link("bf-p-green-street", "The green", "bf-green", "bf-street", { nature: "opening" }, { width: 10 });
link("bf-p-lane-street", "Mill Lane", "bf-lane", "bf-street", { nature: "opening" }, { width: 3 });
inside("bf-green", { id: "bf-well", type: "fixture", name: "The well", description: "A round stone well with a slate roof and a bucket on a chain.",
  interactions: "The water is cold and good. A coin dropped in takes a long time to land." });
mark("bf-green", "bf-well", [20, 8]);
inside("bf-green", { id: "bf-oak", type: "fixture", name: "The Moot Oak", description: "A vast oak where the village meets to settle disputes. Ribbons hang from its lower branches." });
mark("bf-green", "bf-oak", [20, 5]);
inside("bf-green", { id: "bf-notice-board", type: "fixture", name: "Notice board", description: "A board under a little roof, by the well, covered in notices." });
mark("bf-green", "bf-notice-board", [22, 8]);
inside("bf-notice-board", { id: "bf-notice-wolves", type: "document", name: "Notice: wolves", form: "notice",
  text: "BY ORDER OF THE LADY OF BRACKEN HALL. A bounty of 2 gold pieces is paid for every wolf's tail brought to the Steward. Shepherds are to fold their flocks by nightfall." });
inside("bf-notice-board", { id: "bf-notice-help", type: "document", name: "Notice: help wanted", form: "notice",
  text: "Strong backs wanted for digging work in the hills. Good pay, paid weekly. Ask at the Ford & Lantern for Master Orr's man." });

// houses of Mill Lane: no plans
loc("bf-house-tamsin", "Widow Tamsin's cottage", "bf-lane", { description: "A tidy cottage with herbs drying under the eaves and a cat on the step." }, "village");
inside("bf-house-tamsin", { id: "bf-tamsin", type: "npc", name: "Widow Tamsin", role: "herbalist and midwife", catalog: srd("Commoner"), attitude: "friendly",
  personality: "Brisk, kind, sees everything from her window.", goals: "Find out why her nephew stopped writing after he went digging in the hills." });
inside("bf-house-tamsin", { id: "bf-tamsin-herbs", type: "service", name: "Remedies", offers: [{ name: "Healer's kit", price: "5 gp", catalog: srd("Healer's Kit") }, { name: "Antitoxin", price: "50 gp", catalog: srd("Antitoxin") }] });
loc("bf-house-forge", "The forge", "bf-lane", { description: "An open-fronted smithy, hot and loud, with horseshoes nailed in rows along the beam." }, "village");
inside("bf-house-forge", { id: "bf-garrick", type: "npc", name: "Garrick the smith", role: "blacksmith", catalog: srd("Commoner"), attitude: "neutral",
  personality: "Huge, slow-spoken, proud of his work.", goals: "Get paid by the manor for the iron he sent up to the hills last month." });
inside("bf-house-forge", { id: "bf-forge-work", type: "service", name: "Smithing", offers: [{ name: "Shoe a horse", price: "1 gp" }, { name: "Repair armour", price: "a tenth of its price" }, { name: "Iron spikes (10)", price: "1 gp", catalog: srd("Iron Spike") }] });
loc("bf-house-pollard", "The Pollards' house", "bf-lane", { description: "A crowded farmhouse with a muddy yard full of children, hens and a goat." }, "village");
inside("bf-house-pollard", { id: "bf-pollards", type: "npc", name: "Ned and Mary Pollard", role: "farmers", catalog: srd("Commoner"), attitude: "friendly",
  goals: "Their eldest, Jory, went to work in the hills and came back once, pale and silent, then left again." });

// ---------- the inn ----------
loc("bf-inn", "The Ford & Lantern", "bf-village", {
  access: "passages",
  description: read("A long two-storey inn of stone and black timber, its sign a lantern hanging over painted water. Warm light and loud voices spill from the door."),
}, "village/inn");
region("bf-inn", "village", rect(2, 2, 13, 12));
loc("bf-inn-ground", "Ground floor", "bf-inn", { access: "passages" }, "village/inn");
loc("bf-inn-upper", "Upper floor", "bf-inn", { access: "passages" }, "village/inn");
const INN = [2, 2];
const innRoom = (id, name, parent, extra) => loc(id, name, parent, extra, "village/inn");
innRoom("bf-inn-common", "Common room", "bf-inn-ground", { description: read("A low smoky hall with a great hearth, long tables scarred by knives, and a bar of dark oak along one wall. A dozen locals look up as you come in, then back to their ale.") });
innRoom("bf-inn-kitchen", "Kitchen", "bf-inn-ground", { description: "Hot and steamy: a bread oven, a spit, copper pots, and Ma Petch shouting at a boy." });
innRoom("bf-inn-pantry", "Pantry", "bf-inn-ground", { description: "Shelves of cheeses, a ham, sacks of flour and barrels of small beer." });
innRoom("bf-inn-hall", "Back hall", "bf-inn-ground", { description: "A narrow hall with a wooden stair to the upper floor and a side door onto the green." });
innRoom("bf-inn-snug", "The snug", "bf-inn-ground", { description: "A small panelled room with one table and a curtain for a door, for those who want to talk quietly." });
innRoom("bf-inn-stable", "Stable", "bf-inn-ground", { description: "Four stalls, a hayloft, and the inn's old grey mare. Double doors open onto the street." });
innRoom("bf-inn-landing", "Landing", "bf-inn-upper", { description: "The top of the stair, with a window over the green." });
innRoom("bf-inn-corridor", "Upper corridor", "bf-inn-upper", { description: "A creaking corridor with a runner of faded carpet." });
innRoom("bf-inn-bryn", "Bryn's room", "bf-inn-upper", { description: "The innkeeper's own room: a big bed, a strongbox, a portrait of a stern woman." });
innRoom("bf-inn-room-1", "Guest room 1", "bf-inn-upper", { description: "Two narrow beds, a washstand, a window on the street." });
innRoom("bf-inn-room-2", "Guest room 2", "bf-inn-upper", { description: "A good bed with a feather mattress, for those who pay for it." });
innRoom("bf-inn-room-3", "Guest room 3", "bf-inn-upper", { description: "A small room over the stable, smelling of hay. Cheap." });
rooms("village", INN, [
  ["bf-inn-kitchen", 0, 0, 4, 3], ["bf-inn-pantry", 5, 0, 7, 3], ["bf-inn-hall", 8, 0, 11, 3],
  ["bf-inn-common", 0, 4, 7, 10], ["bf-inn-snug", 8, 4, 11, 6], ["bf-inn-stable", 8, 7, 11, 10],
  ["bf-inn-bryn", 0, 0, 7, 3], ["bf-inn-landing", 8, 0, 11, 3], ["bf-inn-corridor", 0, 4, 11, 5],
  ["bf-inn-room-1", 0, 6, 3, 10], ["bf-inn-room-2", 4, 6, 7, 10], ["bf-inn-room-3", 8, 6, 11, 10],
]);
link("bf-p-inn-door", "Front door", "bf-street", "bf-inn-common", { nature: "door", closure: "open" }, { near: [6, 13] });
link("bf-p-inn-stable-doors", "Stable doors", "bf-street", "bf-inn-stable", { nature: "door" }, { width: 2 });
link("bf-p-inn-side-door", "Side door", "bf-inn-hall", "bf-green", { nature: "door" }, { near: [11, 2] });
link("bf-p-inn-kitchen", "Kitchen door", "bf-inn-common", "bf-inn-kitchen", { nature: "door", closure: "open" });
link("bf-p-inn-pantry", "Pantry door", "bf-inn-kitchen", "bf-inn-pantry", { nature: "door" });
link("bf-p-inn-snug", "Curtain", "bf-inn-common", "bf-inn-snug", { nature: "opening", description: "A heavy curtain, usually drawn." });
link("bf-p-inn-snug-hall", "Back hall door", "bf-inn-snug", "bf-inn-hall", { nature: "door" });
link("bf-p-inn-stable-door", "Stable door", "bf-inn-common", "bf-inn-stable", { nature: "door" });
xlink("bf-p-inn-stair", "Stair", "bf-inn-hall", [10, 1], "bf-inn-landing", [10, 1], { nature: "stairs", side_a: { direction: "up" }, side_b: { direction: "down" } });
link("bf-p-inn-landing", "Landing", "bf-inn-landing", "bf-inn-corridor", { nature: "opening" }, { width: 4 });
link("bf-p-inn-bryn", "Bryn's door", "bf-inn-corridor", "bf-inn-bryn", { nature: "door", closure: "locked", lock: chk("Dexterity (Thieves' Tools)", 15), key: ["bf-bryn-keys"] }, { near: [3, 4] });
link("bf-p-inn-room-1", "Door 1", "bf-inn-corridor", "bf-inn-room-1", { nature: "door" });
link("bf-p-inn-room-2", "Door 2", "bf-inn-corridor", "bf-inn-room-2", { nature: "door" });
link("bf-p-inn-room-3", "Door 3", "bf-inn-corridor", "bf-inn-room-3", { nature: "door" });

inside("bf-inn-common", { id: "bf-bryn", type: "npc", name: "Bryn Halloway", role: "innkeeper", catalog: srd("Commoner"), attitude: "friendly",
  description: "A broad, bald man with a leather apron and a voice that carries over any noise.",
  personality: "Cheerful, nosy, generous with credit to people he likes.", goals: "Keep the inn full. He has not been paid for a month of meals by Master Orr's diggers." });
mark("bf-inn-common", "bf-bryn", [6, 5]);
inside("bf-bryn", { id: "bf-bryn-keys", type: "loot", items: [{ name: "Bryn's key ring", notes: "Opens his room and the strongbox in it." }] });
inside("bf-inn-common", { id: "bf-inn-service", type: "service", name: "The Ford & Lantern", hours: "dawn to midnight",
  offers: [{ name: "Ale, a mug", price: "4 cp" }, { name: "Hot meal", price: "3 sp" }, { name: "Bed for the night", price: "5 sp" }, { name: "Good room, with breakfast", price: "1 gp" }, { name: "Stabling and feed", price: "5 sp" }] });
inside("bf-inn-common", { id: "bf-inn-regulars", type: "npc", name: "The regulars", role: "villagers", catalog: srd("Commoner"), attitude: "neutral",
  description: "Farmers and drovers at the long tables, arguing about sheep prices." });
mark("bf-inn-common", "bf-inn-regulars", [2, 7]);
inside("bf-inn-common", { id: "bf-hearth", type: "fixture", name: "The great hearth", description: "Big enough to roast an ox. Two dogs sleep in front of it." });
mark("bf-inn-common", "bf-hearth", [0, 7]);
inside("bf-inn-kitchen", { id: "bf-ma-petch", type: "npc", name: "Ma Petch", role: "cook", catalog: srd("Commoner"), attitude: "neutral", personality: "Fierce, flour to the elbows, soft on stray children." });
mark("bf-inn-kitchen", "bf-ma-petch", [2, 1]);
inside("bf-inn-snug", { id: "bf-orrs-man", type: "npc", name: "Silas Crane", role: "labour broker", catalog: srd("Bandit"), attitude: "neutral",
  description: "A thin man in a good coat, a ledger under his hand and a knife in his boot.",
  personality: "Smooth, evasive about where exactly the work is.", goals: "Hire diggers for Master Orr, and keep them from talking.", presence: "evenings" });
mark("bf-inn-snug", "bf-orrs-man", [9, 5]);
inside("bf-orrs-man", { id: "bf-crane-ledger", type: "document", name: "Crane's ledger", form: "ledger",
  text: "Names, dates and sums: eleven men hired in two months, at 3 sp a day. Against six of the names, a small cross." });
inside("bf-inn-bryn", { id: "bf-strongbox", type: "loot", container: "an iron strongbox under the bed", coins: { gp: 62, sp: 140 }, items: [{ name: "Silver locket", value: "25 gp" }] });
mark("bf-inn-bryn", "bf-strongbox", [1, 1]);
inside("bf-inn-stable", { id: "bf-mare", type: "fixture", name: "Old Meg", description: "The inn's grey mare. Bryn rents her out for 5 sp a day." });
mark("bf-inn-stable", "bf-mare", [10, 9]);

// ---------- the shop ----------
loc("bf-shop", "Hobb's Sundries", "bf-village", {
  access: "passages",
  description: read("A narrow shop with a bow window crammed with lanterns, rope and boots. A bell rings over the door."),
}, "village/shop");
region("bf-shop", "village", rect(30, 6, 36, 12));
const SHOP = [30, 6];
loc("bf-shop-floor", "Shop floor", "bf-shop", { description: "Shelves to the ceiling, a counter with brass scales, and a smell of tallow and leather." }, "village/shop");
loc("bf-shop-store", "Storeroom", "bf-shop", { description: "Crates, sacks and barrels, a ladder to the loft." }, "village/shop");
loc("bf-shop-hobb", "Hobb's parlour", "bf-shop", { description: "A tiny parlour with a fire, an armchair and a cage with a talking jackdaw." }, "village/shop");
rooms("village", SHOP, [["bf-shop-store", 0, 0, 3, 2], ["bf-shop-hobb", 4, 0, 6, 2], ["bf-shop-floor", 0, 3, 6, 6]]);
link("bf-p-shop-door", "Shop door", "bf-street", "bf-shop-floor", { nature: "door", closure: "open"});
link("bf-p-shop-store", "Storeroom door", "bf-shop-floor", "bf-shop-store", { nature: "door" });
link("bf-p-shop-hobb", "Parlour door", "bf-shop-floor", "bf-shop-hobb", { nature: "door" });
inside("bf-shop-floor", { id: "bf-hobb", type: "npc", name: "Hobb Teasel", role: "shopkeeper", catalog: srd("Commoner"), attitude: "friendly",
  description: "A small man with spectacles on a ribbon and ink on his fingers.",
  personality: "Haggles for the joy of it.", goals: "Sell the crate of picks and lanterns Master Orr ordered and never collected." });
mark("bf-shop-floor", "bf-hobb", [3, 3]);
inside("bf-shop-floor", { id: "bf-shop-service", type: "service", name: "Sundries", hours: "dawn to dusk",
  offers: [
    { name: "Rope, hempen (50 ft)", price: "1 gp", catalog: srd("Rope") }, { name: "Torch", price: "1 cp", catalog: srd("Torch") },
    { name: "Lantern, hooded", price: "5 gp", catalog: srd("Lantern, Hooded") }, { name: "Oil (flask)", price: "1 sp", catalog: srd("Oil") },
    { name: "Rations (1 day)", price: "5 sp", catalog: srd("Rations") }, { name: "Crowbar", price: "2 gp", catalog: srd("Crowbar") },
    { name: "Potion of Healing", price: "50 gp", catalog: srd("Potion of Healing") },
  ] });
inside("bf-shop-store", { id: "bf-orr-crate", type: "loot", name: "Master Orr's order", container: "a crate marked ORR — HILLS",
  items: [{ name: "Miner's pick", quantity: 4, catalog: srd("Miner's Pick") }, { name: "Lantern, hooded", quantity: 2, catalog: srd("Lantern, Hooded") }] });
mark("bf-shop-store", "bf-orr-crate", [1, 1]);
inside("bf-shop-hobb", { id: "bf-jackdaw", type: "fixture", name: "Pip the jackdaw", description: "A jackdaw in a wicker cage.",
  interactions: "Repeats the last thing said in the room, and sometimes one thing said long ago: \"Down the stair, down the stair.\"" });
mark("bf-shop-hobb", "bf-jackdaw", [6, 0]);

// ---------- the church ----------
loc("bf-church", "Chapel of the Dawn", "bf-village", {
  access: "passages",
  description: read("A squat chapel of pale stone with a square bell tower. Over the door, a carved sun rises from a carved sea."),
}, "village/church");
region("bf-church", "village", rect(3, 16, 12, 26));
const CH = [3, 16];
loc("bf-church-nave", "Nave", "bf-church", { description: read("Rows of worn benches face an archway and the altar beyond. Light falls through a round window of yellow glass, so the chapel always seems to be at sunrise.") }, "village/church");
loc("bf-church-apse", "Sanctuary", "bf-church", { description: "A raised apse with a stone altar, a brass sun on the wall and candles in iron stands." }, "village/church");
loc("bf-church-vestry", "Vestry", "bf-church", { description: "Robes on pegs, a chest of candles, a shelf of hymn books." }, "village/church");
loc("bf-church-tower", "Bell tower", "bf-church", { description: "A ladder climbs into darkness and the slow creak of the bell rope." }, "village/church");
rooms("village", CH, [["bf-church-nave", 0, 0, 9, 7], ["bf-church-vestry", 0, 8, 1, 10], ["bf-church-apse", 2, 8, 7, 10], ["bf-church-tower", 8, 8, 9, 10]]);
loc("bf-churchyard", "Churchyard", "bf-village", { description: "Leaning headstones in long grass, a yew tree, and a lych-gate onto the street." }, "village");
region("bf-churchyard", "village", rect(13, 16, 19, 26));
link("bf-p-church-doors", "Great doors", "bf-street", "bf-church-nave", { nature: "door", closure: "open" }, { width: 2 });
link("bf-p-church-arch", "Archway", "bf-church-nave", "bf-church-apse", { nature: "opening" }, { width: 4 });
link("bf-p-church-vestry", "Vestry door", "bf-church-apse", "bf-church-vestry", { nature: "door" });
link("bf-p-church-tower", "Tower door", "bf-church-nave", "bf-church-tower", { nature: "door" });
link("bf-p-church-yard-door", "Side door", "bf-church-nave", "bf-churchyard", { nature: "door" });
link("bf-p-lychgate", "Lych-gate", "bf-churchyard", "bf-street", { nature: "gate" });
inside("bf-church-apse", { id: "bf-ilsabet", type: "npc", name: "Mother Ilsabet", role: "priest of the Dawn", catalog: srd("Priest"), attitude: "friendly",
  description: "A tall old woman with a sunburst pendant and a limp.",
  personality: "Patient, dry-humoured, stubborn as stone.", goals: "Bury the miners whose bodies were never brought home." });
mark("bf-church-apse", "bf-ilsabet", [4, 9]);
inside("bf-church-apse", { id: "bf-church-service", type: "service", name: "The Dawn's blessings",
  offers: [{ name: "Cure Wounds (a donation)", price: "10 gp" }, { name: "Lesser Restoration", price: "40 gp" }, { name: "Holy water (flask)", price: "25 gp", catalog: srd("Holy Water") }] });
inside("bf-church-apse", { id: "bf-altar", type: "fixture", name: "Altar of the Dawn", description: "A block of white stone carved with waves." });
mark("bf-church-apse", "bf-altar", [4, 10], [5, 10]);
inside("bf-church-vestry", { id: "bf-alms", type: "loot", container: "an alms box, padlocked", coins: { sp: 43, cp: 210 } });
mark("bf-church-vestry", "bf-alms", [0, 9]);
inside("bf-church-tower", { id: "bf-bell", type: "fixture", name: "The bell", description: "An old bronze bell named Morning.", interactions: "Rung in alarm, it brings the manor's guards in 1d4 minutes." });
mark("bf-church-tower", "bf-bell", [9, 9]);
inside("bf-churchyard", { id: "bf-gravedigger", type: "npc", name: "Dunstan", role: "gravedigger", catalog: srd("Commoner"), attitude: "neutral", personality: "Silent, digs slowly, misses nothing." });
mark("bf-churchyard", "bf-gravedigger", [16, 20]);
inside("bf-churchyard", { id: "bf-empty-graves", type: "fixture", name: "Six new headstones", description: "Six fresh headstones in a row, with names and no bodies beneath.",
  interactions: "A DC 10 Intelligence (Investigation) check: the earth was never dug." });
mark("bf-churchyard", "bf-empty-graves", [15, 24], [16, 24], [17, 24]);
inside("bf-churchyard", { id: "bf-yew", type: "fixture", name: "The yew", description: "A yew older than the chapel, its trunk split in three." });
mark("bf-churchyard", "bf-yew", [18, 18]);

// ---------- the manor ----------
loc("bf-manor", "Bracken Hall", "bf-village", {
  access: "passages",
  description: read("A grey manor house behind a wall and a pair of iron gates: two storeys of mullioned windows, tall chimneys, and a forecourt of raked gravel."),
}, "village/manor");
region("bf-manor", "village", rect(24, 16, 41, 29));
const MN = [24, 16];
loc("bf-manor-ground", "Ground floor", "bf-manor", { access: "passages" }, "village/manor");
loc("bf-manor-upper", "Upper floor", "bf-manor", { access: "passages" }, "village/manor");
loc("bf-manor-cellar", "Cellars", "bf-manor", { access: "passages" }, "village/manor");
const mRoom = (id, name, parent, extra) => loc(id, name, parent, extra, "village/manor");
mRoom("bf-manor-forecourt", "Forecourt", "bf-manor-ground", { description: "Raked gravel between the gates and the front steps, with a mounting block and two clipped yews." });
mRoom("bf-manor-entrance", "Entrance hall", "bf-manor-ground", { description: read("A cold hall of chequered stone with antlers on the walls and a portrait of a woman in armour over the cold fireplace.") });
mRoom("bf-manor-great-hall", "Great hall", "bf-manor-ground", { description: "A long hall with a hammer-beam roof, a high table and faded banners of a green boar." });
mRoom("bf-manor-study", "Steward's study", "bf-manor-ground", { description: "Ledgers, maps, a desk under a window, and a smell of sealing wax." });
mRoom("bf-manor-kitchen", "Manor kitchen", "bf-manor-ground", { description: "A big kitchen with two hearths, copper pans, and a scullery maid scrubbing." });
mRoom("bf-manor-servants", "Servants' hall", "bf-manor-ground", { description: "A plain room with a long table, benches and a row of bells on springs." });
mRoom("bf-manor-back", "Back passage", "bf-manor-ground", { description: "A stone passage with a stair going up and another going down to the cellars." });
mRoom("bf-manor-gallery", "Gallery", "bf-manor-upper", { description: "A long gallery lined with portraits, the floorboards creaking." });
mRoom("bf-manor-chamber", "Lady's chamber", "bf-manor-upper", { description: "A great curtained bed, a writing desk, a sword on the wall above the fireplace." });
mRoom("bf-manor-guest", "Guest chamber", "bf-manor-upper", { description: "A guest bed, aired and ready, and a window over the forecourt." });
mRoom("bf-manor-library", "Library", "bf-manor-upper", { description: "Three walls of books, a globe, a telescope at the window pointed at the hills." });
mRoom("bf-manor-steward-room", "Steward's chamber", "bf-manor-upper", { description: "A narrow room kept very neat: one chair, one bed, a locked chest." });
mRoom("bf-manor-stairfoot", "Cellar stair", "bf-manor-cellar", { description: "The foot of the stair, damp and cold, a lamp on a hook." });
mRoom("bf-manor-wine", "Wine cellar", "bf-manor-cellar", { description: "Racks of dusty bottles and three great casks." });
mRoom("bf-manor-storeroom", "Cellar storeroom", "bf-manor-cellar", { description: "Sacks, salt meat on hooks, broken furniture." });
mRoom("bf-manor-vault", "Old vault", "bf-manor-cellar", { description: "A vaulted room forgotten behind the stair: the old family's strongroom, its iron-bound chests furred with dust." });
rooms("village", MN, [
  ["bf-manor-forecourt", 0, 0, 17, 2], ["bf-manor-great-hall", 0, 3, 5, 9], ["bf-manor-entrance", 6, 3, 11, 8], ["bf-manor-study", 12, 3, 17, 7],
  ["bf-manor-servants", 0, 10, 5, 13], ["bf-manor-back", 6, 9, 11, 13], ["bf-manor-kitchen", 12, 8, 17, 13],
  ["bf-manor-chamber", 0, 3, 5, 8], ["bf-manor-guest", 0, 9, 5, 13], ["bf-manor-gallery", 6, 3, 11, 13], ["bf-manor-library", 12, 3, 17, 8], ["bf-manor-steward-room", 12, 9, 17, 13],
  ["bf-manor-vault", 6, 3, 11, 8], ["bf-manor-wine", 0, 9, 5, 13], ["bf-manor-stairfoot", 6, 9, 11, 13], ["bf-manor-storeroom", 12, 9, 17, 13],
]);
link("bf-p-manor-gates", "Iron gates", "bf-street", "bf-manor-forecourt", { nature: "gate", closure: "open", description: "Wrought-iron gates with a green boar on each; shut at sunset." }, { width: 2, near: [32, 15] });
link("bf-p-manor-door", "Front door", "bf-manor-forecourt", "bf-manor-entrance", { nature: "door" }, { width: 2 });
link("bf-p-manor-hall", "Hall doors", "bf-manor-entrance", "bf-manor-great-hall", { nature: "door", closure: "open" }, { width: 2 });
link("bf-p-manor-study", "Study door", "bf-manor-entrance", "bf-manor-study", { nature: "door", closure: "locked", lock: chk("Dexterity (Thieves' Tools)", 15), key: ["bf-steward-keys"] });
link("bf-p-manor-back", "Back passage", "bf-manor-entrance", "bf-manor-back", { nature: "opening" }, { width: 4 });
link("bf-p-manor-kitchen", "Kitchen door", "bf-manor-back", "bf-manor-kitchen", { nature: "door" });
link("bf-p-manor-servants", "Servants' door", "bf-manor-back", "bf-manor-servants", { nature: "door" });
link("bf-p-manor-hall-servants", "Service door", "bf-manor-great-hall", "bf-manor-servants", { nature: "door" });
xlink("bf-p-manor-stair-up", "Main stair", "bf-manor-back", [8, 11], "bf-manor-gallery", [8, 11], { nature: "stairs", side_a: { direction: "up" }, side_b: { direction: "down" } });
xlink("bf-p-manor-stair-down", "Cellar stair", "bf-manor-back", [10, 12], "bf-manor-stairfoot", [10, 12], { nature: "stairs", side_a: { direction: "down" }, side_b: { direction: "up" } });
link("bf-p-manor-chamber", "Chamber door", "bf-manor-gallery", "bf-manor-chamber", { nature: "door" }, { near: [6, 5] });
link("bf-p-manor-guest", "Guest door", "bf-manor-gallery", "bf-manor-guest", { nature: "door" }, { near: [6, 11] });
link("bf-p-manor-library", "Library door", "bf-manor-gallery", "bf-manor-library", { nature: "door" }, { near: [11, 5] });
link("bf-p-manor-steward", "Steward's door", "bf-manor-gallery", "bf-manor-steward-room", { nature: "door", closure: "locked", lock: chk("Dexterity (Thieves' Tools)", 12), key: ["bf-steward-keys"] }, { near: [11, 11] });
link("bf-p-manor-wine", "Wine cellar", "bf-manor-stairfoot", "bf-manor-wine", { nature: "opening" }, { width: 2 });
link("bf-p-manor-storeroom", "Storeroom door", "bf-manor-stairfoot", "bf-manor-storeroom", { nature: "door" });
link("bf-p-manor-vault", "Hidden door", "bf-manor-stairfoot", "bf-manor-vault", { nature: "door",
  side_a: { visibility: "hidden", discovery: chk("Wisdom (Perception)", 15), label: "behind a rack of empty bottles" },
  description: "A plain oak door behind a wine rack that swings out on hidden hinges." }, { width: 1 });

inside("bf-manor-forecourt", { id: "bf-manor-guards", type: "mob", name: "Manor guards", creatures: [cre("Guard", 2)],
  behavior: "Polite, bored, and loyal to the Lady. They turn away anyone without business at the Hall." });
mark("bf-manor-forecourt", "bf-manor-guards", [8, 1], [10, 1]);
inside("bf-manor-great-hall", { id: "bf-lady-corva", type: "npc", name: "Lady Corva Bracken", role: "lady of the manor", catalog: srd("Noble"), attitude: "neutral",
  description: "A grey-haired woman in a riding coat, with a soldier's back and a cane she does not lean on.",
  personality: "Proud, direct, impatient with flattery.", goals: "Keep her lands safe and her family's name clean; she has signed papers she did not read." });
mark("bf-manor-great-hall", "bf-lady-corva", [2, 4]);
inside("bf-manor-study", { id: "bf-steward", type: "npc", name: "Aldous Venn", role: "steward", catalog: srd("Noble"), attitude: "neutral",
  description: "A neat man in black with silver buttons and a careful smile.",
  personality: "Courteous, exact, afraid of something.", goals: "Keep the Lady from looking too closely at the accounts." });
mark("bf-manor-study", "bf-steward", [14, 5]);
inside("bf-steward", { id: "bf-steward-keys", type: "loot", items: [{ name: "Steward's keys", notes: "Open the study and the steward's chamber." }] });
inside("bf-manor-study", { id: "bf-mining-lease", type: "document", name: "A mining lease", form: "contract",
  text: "Lease of the mineral rights under the north-east hills of the Bracken Vale to Master M. Orr, for ten years, at a rent of one tenth of the yield. Signed: Corva Bracken. Witnessed: A. Venn." });
mark("bf-manor-study", "bf-mining-lease", [16, 3]);
inside("bf-manor-kitchen", { id: "bf-manor-cook", type: "npc", name: "Hester", role: "cook", catalog: srd("Commoner"), attitude: "friendly", personality: "Gossips about everyone above stairs." });
mark("bf-manor-kitchen", "bf-manor-cook", [14, 10]);
inside("bf-manor-chamber", { id: "bf-corva-sword", type: "loot", name: "Lady Corva's sword", items: [{ name: "Longsword", catalog: srd("Longsword"), notes: "Her late husband's; she would never part with it." }] });
mark("bf-manor-chamber", "bf-corva-sword", [0, 3]);
inside("bf-manor-library", { id: "bf-telescope", type: "fixture", name: "Telescope", description: "A brass telescope on a tripod, pointed at the north-east hills.",
  interactions: "Through it, on a clear night, a light can be seen moving on a hillside where no one lives." });
mark("bf-manor-library", "bf-telescope", [17, 3]);
inside("bf-manor-steward-room", { id: "bf-venn-chest", type: "loot", container: "a locked chest at the foot of the bed", coins: { gp: 180 },
  items: [{ name: "Letter of credit on a city bank", value: "300 gp" }] });
mark("bf-manor-steward-room", "bf-venn-chest", [17, 13]);
inside("bf-venn-chest", { id: "bf-venn-letter", type: "document", name: "A letter to the steward", form: "letter",
  text: "Venn — your share for the month, as agreed. Keep the Lady at her horses and away from my hill. The work goes well; we are nearly through. — O." });
inside("bf-manor-vault", { id: "bf-vault-chests", type: "loot", container: "three iron-bound chests", coins: { gp: 240, pp: 12 },
  items: [{ name: "Silver candelabra", quantity: 2, value: "50 gp" }, { name: "Family signet ring", value: "100 gp" }] });
mark("bf-manor-vault", "bf-vault-chests", [6, 3], [7, 3], [8, 3]);
inside("bf-manor-wine", { id: "bf-casks", type: "fixture", name: "Three great casks", description: "One of them sounds hollow when knocked." });
mark("bf-manor-wine", "bf-casks", [0, 12], [1, 12], [2, 12]);

// the street, the green and the road meet at the west end of the village
xlink("bf-p-village-road", "West end of Main Street", "bf-road", [7, 9], "bf-street", [0, 14], { nature: "road",
  side_a: { direction: "in", label: "Brackenford, at the ford" }, side_b: { direction: "w" } });

// =====================================================================================
// the caves: level 1 is natural (hexes of 10 ft), level 2 was cut by miners (5 ft squares)
// =====================================================================================
loc("bf-caves", "The Bracken Caves", "bf-fields", {
  access: "passages",
  description: "A cave in the north-east hills, hidden by bracken, that goes further down than anyone in the village knows.",
}, "caves");
system("cave1", true);
loc("bf-caves-1", "Upper caves", "bf-caves", {
  access: "passages",
  description: "Natural caverns of wet limestone, joined by low openings.",
  grid: { size: 10, unit: "ft" }, conditions: ["darkness"],
}, "caves/upper");
const CAVE1 = [
  "    AAA         ",
  "   AAAAA        ",
  "   AAAABBBB     ",
  "    AA BBBBB    ",
  "       BBBBBCCC ",
  "   DDD BBB CCCC ",
  "  DDDDDD   CCC  ",
  "  DDDDDDEE      ",
  "   DDD EEEEE    ",
  "       EEEEEFF  ",
  "        EEE FFF ",
  "            FF  ",
];
const CAVE1_ROOMS = { A: "bf-cave-mouth", B: "bf-cave-bats", C: "bf-cave-spiders", D: "bf-cave-pool", E: "bf-cave-grotto", F: "bf-cave-dig" };
const c1 = (id, name, extra) => loc(id, name, "bf-caves-1", extra, "caves/upper");
c1("bf-cave-mouth", "Cave mouth", { description: read("Behind a curtain of bracken the hillside opens into a low cave. Daylight reaches a few yards in; beyond, the floor slopes down into the dark and the air smells of wet stone.") });
c1("bf-cave-bats", "Bat roost", { description: "A high cavern whose ceiling moves: thousands of bats. The floor is deep in guano." });
c1("bf-cave-spiders", "Spider gallery", { description: "A dry side cavern hung with old webs, thick as sailcloth, and the husks of things caught in them." });
c1("bf-cave-pool", "The black pool", { description: read("The cavern floor drops into still black water. Your light does not reach the bottom.") });
c1("bf-cave-grotto", "Fungus grotto", { description: "A low grotto where fallen rock is furred with pale fungus that glows faintly." });
c1("bf-cave-dig", "The dig", { description: read("Here the cave changes: the walls are cut square, there are pick marks on the rock, and a stair of dressed stone goes down into a black doorway.") });
const cave1Cells = {};
CAVE1.forEach((row, y) => [...row].forEach((ch, x) => { if (CAVE1_ROOMS[ch]) (cave1Cells[ch] ||= []).push([x, y]); }));
for (const [ch, id] of Object.entries(CAVE1_ROOMS)) region(id, "cave1", cave1Cells[ch]);
link("bf-p-c1-mouth-bats", "Into the dark", "bf-cave-mouth", "bf-cave-bats", { nature: "opening" });
link("bf-p-c1-bats-spiders", "Dry crawl", "bf-cave-bats", "bf-cave-spiders", { nature: "opening" });
link("bf-p-c1-bats-pool", "Slope down", "bf-cave-bats", "bf-cave-pool", { nature: "opening" });
link("bf-p-c1-pool-grotto", "Ledge", "bf-cave-pool", "bf-cave-grotto", { nature: "opening" });
link("bf-p-c1-grotto-dig", "Low arch", "bf-cave-grotto", "bf-cave-dig", { nature: "opening" });
xlink("bf-p-cave-mouth", "Cave mouth", "bf-brake", [20, 4], "bf-cave-mouth", [4, 1], { nature: "path",
  side_a: { direction: "down", visibility: "hidden", discovery: chk("Wisdom (Survival)", 13, "or following the cart tracks from the road"), label: "a cleft hidden by bracken" },
  side_b: { direction: "up", label: "out into the daylight" } });
terrain("bf-cave-pool", [[4, 6], [5, 6], [4, 7], [5, 7], [6, 7], [3, 7], [4, 8]], "shallow-water");
terrain("bf-cave-pool", [[4, 7], [5, 7]], "deep-water");
terrain("bf-cave-grotto", [[9, 8], [10, 8], [8, 9], [9, 9]], "difficult");
inside("bf-cave-bats", { id: "bf-bats", type: "mob", name: "Bat swarm", creatures: [cre("Swarm of Bats", 2)], behavior: "Erupts at any bright light or loud noise, then scatters." });
mark("bf-cave-bats", "bf-bats", [9, 3]);
inside("bf-cave-spiders", { id: "bf-cave-spiders-mob", type: "mob", name: "Giant spiders", creatures: [cre("Giant Spider", 2)], behavior: "Hide in the webs above the crawl and drop on whoever comes through." });
mark("bf-cave-spiders", "bf-cave-spiders-mob", [13, 5]);
inside("bf-cave-spiders", { id: "bf-web-husk", type: "loot", container: "a husk in the webs: a digger who wandered", coins: { sp: 9 }, items: [{ name: "Miner's pick", catalog: srd("Miner's Pick") }] });
mark("bf-cave-spiders", "bf-web-husk", [14, 4]);
inside("bf-web-husk", { id: "bf-husk-token", type: "document", name: "A wage token", form: "token", text: "A lead token stamped O and a number: 7." });
inside("bf-cave-pool", { id: "bf-pool-ooze", type: "mob", name: "Gray ooze", creatures: [cre("Gray Ooze")], behavior: "Lies on the ledge looking like wet rock." });
mark("bf-cave-pool", "bf-pool-ooze", [3, 6]);
inside("bf-cave-pool", { id: "bf-pool-trap", type: "trap", name: "Slick ledge", trigger: "crossing the pool's edge without care",
  detect: chk("Wisdom (Perception)", 12), save: chk("Dexterity", 12), effect: "The creature slides into the deep water and must swim." });
mark("bf-cave-pool", "bf-pool-trap", [6, 6]);
inside("bf-cave-grotto", { id: "bf-grotto-rats", type: "mob", name: "Giant rats", creatures: [cre("Giant Rat", 5)], behavior: "Swarm whatever is weakest; flee from fire." });
mark("bf-cave-grotto", "bf-grotto-rats", [8, 10]);
inside("bf-cave-dig", { id: "bf-dig-goblins", type: "mob", name: "Hired goblins", creatures: [cre("Goblin Warrior", 3)],
  behavior: "Paid to guard the stair. They demand a password (\"Deeper\") and fight if they don't hear it." });
mark("bf-cave-dig", "bf-dig-goblins", [12, 9]);
inside("bf-dig-goblins", { id: "bf-goblin-pay", type: "loot", coins: { sp: 18 }, items: [{ name: "Lead wage tokens stamped O", quantity: 3 }] });

system("cave2", false);
loc("bf-caves-2", "The workings", "bf-caves", {
  access: "passages",
  description: "Galleries and rooms cut square into the rock by miners: someone has been digging here for months.",
  grid: { size: 5, unit: "ft" }, conditions: ["darkness"],
}, "caves/workings");
const c2 = (id, name, extra) => loc(id, name, "bf-caves-2", extra, "caves/workings");
c2("bf-w-stairhead", "Stair foot", { description: "The stair from the caves above ends in a square room with a rack of lanterns." });
c2("bf-w-gallery", "Long gallery", { description: read("A straight gallery cut square through the rock, propped with new timber. Rails for ore carts run along the floor.") });
c2("bf-w-ore", "Ore store", { description: "Heaps of broken grey rock flecked with silver, and empty sacks." });
c2("bf-w-collapse", "Collapsed drift", { description: "A drift where the roof came down. Rubble fills it, and under the rubble, boots." });
c2("bf-w-guardroom", "Guard room", { description: "A table, stools, dice, a brazier and a rack of spears." });
c2("bf-w-cross", "Cross passage", { description: "A narrow passage going south, cut more carefully than the rest, toward an iron door." });
c2("bf-w-barracks", "Barracks", { description: "Twenty bunks in rows, most of them empty. Those that are not hold men who do not wake." });
c2("bf-w-hall", "The master's hall", { description: read("A long hall cut smooth as glass, lit by cold blue lamps. At the far end, beneath a ring of carved symbols, someone is waiting for you.") });
c2("bf-w-study", "Hidden study", { description: "A small cell with a desk, a cot, a locked coffer and shelves of notebooks." });
rooms("cave2", [0, 0], [
  ["bf-w-stairhead", 2, 0, 5, 3], ["bf-w-ore", 8, 0, 13, 3], ["bf-w-collapse", 20, 0, 27, 3], ["bf-w-gallery", 0, 4, 27, 6],
  ["bf-w-guardroom", 0, 7, 7, 12], ["bf-w-cross", 10, 7, 12, 15], ["bf-w-barracks", 16, 7, 25, 12],
  ["bf-w-hall", 4, 16, 21, 21], ["bf-w-study", 22, 16, 27, 21],
]);
xlink("bf-p-cave-stair", "Cut stair", "bf-cave-dig", [13, 10], "bf-w-stairhead", [3, 1], { nature: "stairs", side_a: { direction: "down" }, side_b: { direction: "up" } });
link("bf-p-w-stairhead", "Stair room", "bf-w-stairhead", "bf-w-gallery", { nature: "opening" }, { width: 4 });
link("bf-p-w-ore", "Ore store door", "bf-w-gallery", "bf-w-ore", { nature: "door" });
link("bf-p-w-collapse", "Collapsed drift", "bf-w-gallery", "bf-w-collapse", { nature: "opening" }, { width: 3, near: [23, 4] });
link("bf-p-w-guardroom", "Guard room door", "bf-w-gallery", "bf-w-guardroom", { nature: "door", closure: "open" }, { near: [4, 6] });
link("bf-p-w-cross", "Cross passage", "bf-w-gallery", "bf-w-cross", { nature: "opening" }, { width: 3 });
link("bf-p-w-barracks", "Barracks door", "bf-w-gallery", "bf-w-barracks", { nature: "door" }, { near: [20, 6] });
link("bf-p-w-iron-door", "Iron door", "bf-w-cross", "bf-w-hall", { nature: "door", closure: "barred",
  description: "An iron door barred from the far side. It opens to the right knock: three, then one." });
link("bf-p-w-study", "Secret door", "bf-w-hall", "bf-w-study", { nature: "door",
  side_a: { visibility: "hidden", discovery: chk("Intelligence (Investigation)", 15), label: "one of the carved panels" } });
terrain("bf-w-collapse", rect(20, 0, 27, 3), "difficult");
inside("bf-w-stairhead", { id: "bf-lantern-rack", type: "fixture", name: "Lantern rack", description: "Six hooded lanterns, two of them filled." });
mark("bf-w-stairhead", "bf-lantern-rack", [2, 0]);
inside("bf-w-ore", { id: "bf-ore-ooze", type: "mob", name: "Ochre jelly in the ore", creatures: [cre("Gray Ooze", 2)], behavior: "Seeps out of the heaps of rock when disturbed." });
mark("bf-w-ore", "bf-ore-ooze", [11, 1]);
inside("bf-w-ore", { id: "bf-silver-ore", type: "loot", name: "Silver ore", container: "sacks by the door", items: [{ name: "Sack of silver ore", quantity: 6, value: "20 gp each" }] });
mark("bf-w-ore", "bf-silver-ore", [8, 3]);
inside("bf-w-collapse", { id: "bf-collapse-dead", type: "mob", name: "The buried", creatures: [cre("Zombie", 3)], behavior: "Claw their way out of the rubble when anyone walks over it." });
mark("bf-w-collapse", "bf-collapse-dead", [24, 1]);
inside("bf-w-guardroom", { id: "bf-w-guards", type: "mob", name: "Orr's guards", creatures: [cre("Bandit", 3), cre("Bandit Captain")],
  behavior: "Dicing. One runs to warn the master at the first sign of trouble." });
mark("bf-w-guardroom", "bf-w-guards", [3, 9]);
inside("bf-w-guards", { id: "bf-guards-purse", type: "loot", coins: { gp: 24, sp: 66 }, items: [{ name: "Key to Silas Crane's room at the inn" }] });
inside("bf-w-cross", { id: "bf-w-pit", type: "trap", name: "Pit", trigger: "the third flagstone from the iron door", detect: chk("Wisdom (Perception)", 13),
  disarm: chk("Dexterity (Thieves' Tools)", 13), save: chk("Dexterity", 13), effect: "A 20 ft pit: 2d6 bludgeoning damage.", armed: true, resets: true });
mark("bf-w-cross", "bf-w-pit", [11, 13]);
inside("bf-w-barracks", { id: "bf-w-sleepers", type: "mob", name: "The diggers who do not wake", creatures: [cre("Zombie", 4)],
  behavior: "Lie in their bunks until the master calls, then rise all at once." });
mark("bf-w-barracks", "bf-w-sleepers", [18, 8], [22, 8]);
inside("bf-w-barracks", { id: "bf-jory", type: "npc", name: "Jory Pollard", role: "digger", catalog: srd("Commoner"), attitude: "friendly",
  description: "A young man chained to the last bunk, grey with dust, still alive.", goals: "Go home." });
mark("bf-w-barracks", "bf-jory", [25, 12]);
inside("bf-w-hall", { id: "bf-orr", type: "npc", name: "Master Maelis Orr", role: "the master of the workings", catalog: srd("Mage"), attitude: "hostile",
  description: "A tall, hollow-cheeked figure in a miner's leather coat over silk, with rings on every finger and blue fire in their eyes.",
  personality: "Courteous to the point of insult; never raises their voice.", goals: "Finish the dig and open what lies beneath the hill." });
mark("bf-w-hall", "bf-orr", [17, 18]);
inside("bf-w-hall", { id: "bf-orr-acolytes", type: "mob", name: "Orr's acolytes", creatures: [cre("Cultist", 2), cre("Cultist Fanatic")],
  behavior: "Stand between the party and their master; the fanatic casts from the back." });
mark("bf-w-hall", "bf-orr-acolytes", [12, 17], [12, 20]);
inside("bf-w-hall", { id: "bf-sigil-ring", type: "fixture", name: "Ring of carved symbols", description: "A ring of symbols cut into the far wall, around a smooth patch of rock that is warm to the touch." });
mark("bf-w-hall", "bf-sigil-ring", [21, 18], [21, 19]);
inside("bf-w-study", { id: "bf-orr-coffer", type: "loot", container: "a locked iron coffer", coins: { gp: 310, pp: 20 },
  items: [{ name: "Spellbook", notes: "Orr's: Burning Hands, Detect Magic, Mage Armor, Misty Step, Hold Person, Animate Dead." }, { name: "Wand of Magic Missiles", catalog: srd("Wand of Magic Missiles"), rarity: "uncommon" }] });
mark("bf-w-study", "bf-orr-coffer", [27, 16]);
inside("bf-w-study", { id: "bf-orr-journal", type: "document", name: "Orr's journal", form: "journal",
  text: "The hill is hollow, as the old maps said. Below the silver, the stone sings. Six diggers spent this month; the steward wants more gold, the smith more iron. Patience: three more yards." });
mark("bf-w-study", "bf-orr-journal", [23, 16]);

// =====================================================================================
// write
// =====================================================================================
emitShapes();
// a place's file holds its contained objects; rooms go in their building's folder
for (const { obj, dir } of locations.values()) put(dir, obj);
for (const p of passages) put("passages", p);
fs.rmSync(OUT, { recursive: true, force: true });
for (const [rel, obj] of files) {
  const p = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  const depth = rel.split("/").length - 1;
  const schema = `${"../".repeat(depth + 2)}schema/file.schema.json`;
  // ids of the contents' parents are implied by nesting (§14.2)
  const clean = JSON.parse(JSON.stringify(obj, (k, v) => (v === undefined ? undefined : v)));
  fs.writeFileSync(p, `# yaml-language-server: $schema=${schema}\n${YAML.stringify(clean, { lineWidth: 0 })}`);
}
fs.writeFileSync(path.join(OUT, "LICENSE.md"), `# Licence

**Brackenford** is an original example world written for the OpenWorld Format, released under the [Creative Commons Attribution 4.0 International License](https://creativecommons.org/licenses/by/4.0/) (CC BY 4.0).

This work includes material from the System Reference Document 5.2 ("SRD 5.2") by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode. Only names of creatures and items are used here, as catalog references.
`);
console.log(`${files.length} files written to ${OUT}`);
