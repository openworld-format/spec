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
import { generateVale } from "./vale.mjs";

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
const TERRAIN_CHAR = { "shallow-water": "~", "deep-water": "=", difficult: ":", impassable: "^" };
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
    // a hex shape with no shifted row says so with an empty marked row after it (§8.1)
    if (hex && !rows.some((row) => row.startsWith(">"))) rows.push(">");
    o.shape = rows.join("\n") + "\n";
    if (Object.keys(r.legend).length) o.legend = Object.fromEntries(Object.entries(r.legend).sort());
    // only the kinds of terrain still drawn: a passage or an object may cover them
    const drawn = Object.entries(r.terrain).filter(([g]) => o.shape.includes(g));
    if (drawn.length) o.terrain = Object.fromEntries(drawn);
    if (r.placed) o.origin = { x: x0 - r.co[0], y: y0 - r.co[1] };
  }
}

// =====================================================================================
// the world
// =====================================================================================
files.push(["world.yaml", {
  format: "openworld",
  version: "0.15",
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
    // the vale's own kinds of ground (§7.6): the heart of the Greywood and the peaks of the fells
    kinds: {
      "deep-wood": { name: "Deep wood", moves: "impassable", color: "#1f3d26",
        description: "Old forest grown too close for anyone to pass: trunks, thorn and fallen timber knotted together.",
        notes: "No one goes in, on foot or mounted. Cutting a way through takes a day per hex and a crew with axes; whatever lives inside does not like it." },
      peaks: { name: "Peaks", moves: "impassable", color: "#6e655e",
        description: "Sheer rock and knife-edge ridges above the fells.",
        notes: "No path goes up. A climber with ropes and pitons might try, at the DM's ruling, but no one in the vale ever has." },
    },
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
tpl({ id: "bf-t-off-road", type: "encounter-table", name: "Off the road", die: "d8", travel: { hours: 4, chance: "2 in 6" },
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
// The map is a score of named regions (§7.7, from 0.12): the Greywood, the Bracken Brake, the
// Eastern Pastures… Each is a group of parts of a few hexes placed on the vale's grid, unnamed but for
// the places of note in them; the Vale Road is one too, in sections. The village covers three hexes
// (§7.4); the caves are under the fells, not on the map, and are entered from it by their mouth and
// by an old shaft.
loc("bf-vale", "The Bracken Vale", null, {
  light: "daylight",
  description: [
    "A green vale ringed by hills and old forest: pasture and bracken along a winding road, a quick river running down from the northern fells, too deep to wade except at the ford of Brackenford, and the Greywood closing in on every side.",
    "",
    "**The open vale.** Rolling pasture cropped short by sheep, stone walls half-swallowed by turf, and the river glinting between alders.",
    "",
    "**The bracken brake.** Bracken taller than a man, tangled with bramble and young birch, where the pasture gives up and the forest has not yet begun.",
    "",
    "**The Greywood.** Old oak and holly, grey with lichen, crowding the hills. The light comes down green and the ground is soft with a hundred years of leaves. In its heart the trees grow too close for anyone to pass.",
    "",
    "**The hills and the fells.** Sheep-walks and cairns on the hills; above them scree, crags and bare tops, and peaks no one climbs.",
  ].join("\n"),
  notes: "Hexes are half a mile across. On foot, the party crosses 2 hexes an hour on the road, in the open vale and on the hills, 1 hex an hour on difficult ground: the brake, the Greywood, the marsh and the fells. Impassable hexes (the deep wood, the peaks) cannot be entered. The river is deep and quick: it is crossed at the ford, or swum. Travel on the road is quick and fairly safe by day: roll on *On the road* once per 4 hours of travel; off the road, on the table of the part the party is in.",
  grid: { size: 0.5, unit: "mi" },
  bounded: false,
}, "vale");
system("vale", true);
// The map is grown by vale.mjs from seed 9 (picked among the candidates of vale-preview.mjs), with
// the village placed by hand on the west bank, beside the ford: ground from noise, a river running
// down from the northern hills, a road routed round the high ground, and areas of 2 to 15 hexes of
// one kind of ground each. Their names and everything in them are written here.
const V = generateVale(9, { village: "14,8" });
const VILLAGE_AT = XY(V.village), CAVES_AT = XY(V.caves), FORD = XY(V.bridge);
const isRiver = new Set(V.river);

const ZONES = {
  fields: {
    prefix: "bf-field-", tableName: "Off the road: the open vale",
    special: [
      [[7, 12], "Wenna's Fold", "Sheep-cropped turf around a shepherd's hut and a fold of drystone walls. Three dogs come out to look at you."],
      [[21, 5], "Maidens' Rise", "A low rise beyond the river where nine grey stones stand in a ring and nothing grazes."],
    ],
    names: [
      ["Long Acre", "A long strip of old ploughland gone back to grass, its ridges still showing."],
      ["Five Walls", "Five drystone walls meet here at odd angles, and nobody remembers why."],
      ["Hare's Furlong", "Short turf and hare runs; a buzzard hangs overhead."],
      ["Thistle Leys", "Pasture gone to thistle, purple in summer and loud with goldfinches."],
      ["Cowslip Bank", "A south-facing bank, yellow with cowslips in spring."],
      ["Gallow Knap", "A bare knoll where an old gibbet post still stands, crusted with lichen."],
      ["Middle Ground", "Open pasture in the middle of the vale, so flat a rider can be seen a mile off."],
      ["Ewe Close", "A walled close where the ewes are brought to lamb; the gate hangs on one hinge."],
      ["Lark Rise", "A gentle rise of short grass, with larks going up from it all day."],
      ["Barrow Field", "A long low mound in the middle of a field, never ploughed."],
      ["Crook's Pasture", "Sheep pasture with a lean-to shelter of hurdles."],
      ["Old Orchard", "A dozen ancient apple trees, unpruned, where a farm stood once."],
      ["Kiln Field", "The ruin of a lime kiln, a stone throat full of nettles."],
      ["Dewpond", "A round clay-lined pond that never quite dries, ringed with hoofprints."],
      ["Hayward's Strip", "Hay meadow, mown at midsummer, the ricks standing like loaves."],
      ["Foxearth", "A sandy bank riddled with fox earths."],
      ["Blackthorn Hedge", "A thick old hedge of blackthorn between two pastures, heavy with sloes in autumn."],
      ["Shepherd's Cross", "A worn stone cross where the shepherds meet to swap strays."],
      ["Coney Warren", "A rabbit warren, the turf pocked and nibbled short."],
      ["Brookside", "Water-meadow beside a quick brook, lush and soft underfoot."],
      ["Stony Leas", "Thin grass over stone; the plough gave up here long ago."],
      ["Peewit Flats", "Flat wet pasture where lapwings cry and tumble."],
      ["Twelve Oaks", "A line of field oaks along an old boundary; three have fallen."],
      ["Drovers' Green", "A wide grass verge where drovers rest their herds."],
      ["Alder Carr", "Alders and wet ground along a ditch, full of midges."],
    ],
  },
  farm: {
    prefix: "bf-field-", tableName: "Off the road: the open vale",
    special: [
      [[13, 6], "The Mill Meadows", "Water-meadows along the river above the village, cut by the mill race; the slow knock of the wheel carries a long way. Mill Lane comes up here from Brackenford."],
    ],
    names: [
      ["Ford Field", "The village's open field by the ford, in long strips of barley and beans."],
      ["Hall Fields", "The manor's wheat, behind a ditch and a quickset hedge."],
      ["Church Acre", "Strips of oats belonging to the chapel, the boundary stones carved with a sun."],
      ["The Assart", "Fields cleared from the Greywood within living memory, still full of stumps."],
    ],
  },
  brake: {
    prefix: "bf-brake-", tableName: "Off the road: the brake",
    special: [
      [[8, 10], "Tusker's Wallow", "Churned mud and flattened bracken around a wallow. The bark of the birches is scored at the height of a man's hip."],
      [[10, 12], "Bone Brake", "Bracken grown over a hollow where crows gather and something smells of old death."],
    ],
    names: [
      ["Bramble Bank", "Bramble over everything, hooking at cloaks; blackberries in season."],
      ["Birch Scrub", "Young birches crowding up through the bracken, white as bone."],
      ["Adder's Slope", "A sunny slope of dead bracken where adders bask."],
      ["Gorse Knoll", "A knoll of gorse, yellow and coconut-scented, hard going in places."],
      ["The Tangle", "Bracken, bramble and honeysuckle knotted chest-high."],
      ["Fernhollow", "A dip where the bracken grows taller than a rider."],
      ["Nightjar Heath", "Open heath among the bracken; at dusk, the churr of nightjars."],
      ["Rowan Scrub", "Rowans with red berries among the ferns, a charm against witches."],
      ["Hollow Lane", "The sunken trace of an old lane, overgrown and roofed with briar."],
      ["Foxglove Bank", "Foxgloves taller than a child on a bank of loose stone."],
      ["Bracken Sea", "Unbroken bracken in every direction, rustling like surf."],
      ["Burnt Brake", "A patch burnt last summer: black stalks and new green shoots."],
      ["Thornyhurst", "A thicket of hawthorn and sloe, hung with tufts of sheep's wool."],
      ["Broom Hill", "Broom and bracken on a stony hill, crackling in the heat."],
      ["Wether's Loss", "Where sheep stray and do not come back. The shepherds go round it."],
      ["Elder Bottom", "A damp bottom of elder bushes, smelling of cat."],
      ["Whin Moor", "Whin and heather on poor ground, crossed by sheep tracks."],
    ],
  },
  forest: {
    prefix: "bf-greywood-", tableName: "Off the road: the Greywood", conditions: ["lightly obscured"],
    special: [
      [[3, 7], "Burners' Clearing", "A clearing of stumps and turf mounds under the oaks, the air blue with charcoal smoke."],
      [[22, 16], "Wolf Hollow", "A hollow under the roots of a fallen oak, the ground trodden bare and littered with bones."],
      [[13, 16], "Hollytangle", "Holly trees so close their crowns touch, grey sheets of web strung between them."],
    ],
    names: [
      ["Mossy Bottom", "A valley floor of moss over boulders, every sound soft."],
      ["The Grey Holt", "Lichen-grey oaks in close ranks, the oldest part of the wood that can still be walked."],
      ["Owl Wood", "Ivy-choked oaks where owls call by day as well as night."],
      ["Stag's Ride", "A long green ride kept open by deer, straight as a road."],
      ["Hangman's Oak", "A huge lone oak in a glade, one branch worn smooth by a rope long gone."],
      ["Deep Holly", "Holly understorey so thick the party goes in single file."],
      ["Ivy Wood", "Every trunk wrapped in ivy, the wood dark even at noon."],
      ["Badger Bank", "A steep bank of badger setts, the spoil heaps fresh."],
      ["Wych Hollow", "A damp hollow of wych elms, their roots in black water."],
      ["Fallen Oaks", "A storm-felled stand of oaks, trunks across trunks, a maze to climb through."],
      ["Bluebell Wood", "Beech and bluebells; in spring the ground is a blue haze."],
      ["The Green Chapel", "A ring of yews around a mossy stone, like a chapel without a roof."],
      ["Hart's Spring", "A spring under a rock, trampled by deer, the water very cold."],
      ["Lichen Hill", "A stony hilltop of stunted oaks bearded with lichen."],
      ["Old Coppice", "Hazel and ash coppice, long uncut, grown into crooked thickets."],
      ["Woodpecker Dell", "A dell of dead standing trees, drummed on all day."],
      ["Blackwater", "Peaty pools under alders; the water is the colour of tea."],
      ["Beech Hanger", "Beeches clinging to a steep slope, their roots like knuckles."],
      ["Ashgrove", "Tall ash trees and open ground beneath, the easiest going in the wood."],
      ["Jay's Thicket", "Hazel and holly, and jays screaming at anyone who comes."],
      ["Toadstool Ring", "A wide ring of red toadstools in a beech glade. The locals walk round it."],
      ["Hermit's Rock", "A grey crag with a cell cut into its foot, empty for a hundred years."],
      ["Thornwood", "Old hawthorns grown into trees, twisted and grey."],
      ["Rook Wood", "Tall elms full of rooks' nests, the ground white beneath."],
      ["Wildcat Crag", "Broken rocks among the oaks, and the musky smell of a wildcat's lair."],
      ["Mistle Wood", "Old apple and lime trees hung with mistletoe."],
      ["The Weeping Oak", "An oak whose bark oozes red sap. Woodcutters will not touch it."],
      ["Fox Covert", "Low scrub under the trees, full of fox runs."],
      ["Long Shade", "A dim stretch of oak and holly where the canopy never breaks."],
      ["Hob's Hollow", "A hollow where small shoes are sometimes left on a stone, and taken."],
      ["Cold Spring", "A clear spring in a fern-hung cleft, icy all year."],
      ["Barrow Wood", "Oaks growing over a row of grassy mounds."],
      ["Mire Wood", "Birch and willow on boggy ground; the path is laid with rotten logs."],
    ],
  },
  deepwood: {
    prefix: "bf-greywood-", tableName: null,
    special: [],
    names: [
      ["The Deepwood", "Oak and holly so old and so close that no one gets through; the daylight stops at the edge."],
      ["Blackthorn Wall", "Blackthorn and bramble grown into a wall of thorns twice a man's height."],
      ["The Tanglewood", "Fallen trees on fallen trees, roofed with ivy, rotten and treacherous."],
      ["Nightshade Thicket", "Yew and holly as dark as a cellar, where no bird sings."],
      ["The Wildwood", "Trees no axe has touched, roots knotted over boulders. The woodcutters' marks stop at its edge."],
      ["Witchwood", "A wood of crooked birches grown so thick that a hand cannot pass between the trunks."],
    ],
  },
  hills: {
    prefix: "bf-hill-", tableName: "Off the road: the hills",
    special: [
      [[3, 6], "Tower Hill", "A long green hill above the road, crowned by the stump of a ruined tower."],
      [[21, 2], "Stonechat Bank", "Rocky ground under the north-east fells, bracken to the shoulder; stonechats clack from the gorse tops."],
    ],
    names: [
      ["Windy Knowe", "A bald green hill where the wind never stops and the grass lies flat."],
      ["Sheepwalk", "Rolling hill pasture crossed by a hundred sheep paths, each going somewhere else."],
      ["Cairn Head", "A rounded summit with a great cairn, added to by every shepherd who passes."],
      ["The Saddle", "A dip between two hills, where the wind funnels through."],
      ["Grey Knoll", "A hill of grey outcrops and thin turf; ravens sit on the rocks."],
      ["Long Brow", "The long brow of a hill, looking down over the whole vale."],
      ["Hollin Rigg", "A ridge of hollies and grass, bent by the wind."],
      ["Stone Ends", "Hillside strewn with boulders, as if a wall had been kicked over."],
      ["Curlew Hill", "Rough grass and curlews calling over the slopes."],
      ["Beacon Hill", "A hilltop with the black ring of an old beacon fire."],
      ["Whinny Brow", "A hillside of whin and rabbit-cropped grass."],
      ["Lantern Knoll", "A knoll where lights are seen at night; nobody goes up to look."],
      ["Bield Hill", "A hill with a stone sheep shelter, a bield, on its lee side."],
    ],
  },
  fells: {
    prefix: "bf-fell-", tableName: "Off the road: the hills",
    special: [],
    names: [
      ["The Scree Slopes", "Loose scree that slides underfoot; every step up is half a step back."],
      ["Raven Crag", "A crag of black rock above the scree, white with the droppings of ravens."],
      ["Gable End", "A steep shoulder of the fells, shaped like the end of a house."],
      ["The Stairs", "Ledges of rock like giant steps, climbed with hands as well as feet."],
      ["Eagle Scar", "A cliff-girt slope where an eagle has nested for as long as anyone remembers."],
      ["Fell Gate", "A high pass of bare rock and cold wind, the only easy way over the tops."],
      ["Shivering Fell", "High, cold, bare ground where the snow lies into May."],
      ["Hag's Tooth", "A lone pinnacle of rock on the ridge, like a crooked tooth."],
    ],
  },
  peaks: {
    prefix: "bf-fell-", tableName: null,
    special: [],
    names: [
      ["The Grey Teeth", "Sheer pinnacles of grey rock. No path goes up them."],
      ["The Black Wall", "A cliff hundreds of feet high, wet and black, streaked with falling water."],
      ["Dragon's Back", "A knife-edge ridge of shattered rock that no one crosses."],
      ["The Cauldron", "A ring of cliffs around a dark tarn, with no way down to the water."],
      ["Broken Crags", "A chaos of fallen rock and sheer faces."],
    ],
  },
  marsh: {
    prefix: "bf-marsh-", tableName: "Off the road: the marsh",
    special: [],
    names: [
      ["Sedge Fen", "Sedge and black water at the river's edge; the ground quakes underfoot."],
      ["Bittern Mere", "Reeds round a shallow mere, and the boom of a bittern at dusk."],
    ],
  },
};
const ZONE_OF = (p) => p.impassable ? (p.ground === "forest" ? "deepwood" : "peaks")
  : { grassland: "fields", farmland: "farm", heath: "brake", forest: "forest", hills: "hills", mountains: "fells", marsh: "marsh" }[p.ground];

// ---------- the generator's map, adjusted by hand ----------
// the village covers its hex and the two below it (§7.4, from 0.12); the hex over the caves is fell
// like the ones beside it, since the caves are under it
if (VILLAGE_AT[1] % 2) throw new Error("the village's footprint is written for an even row");
const FOOTPRINT = [VILLAGE_AT, [VILLAGE_AT[0] - 1, VILLAGE_AT[1] + 1], [VILLAGE_AT[0], VILLAGE_AT[1] + 1]];
const onFoot = new Set(FOOTPRINT.map(([x, y]) => K(x, y)));
const hexNb = (k) => neighbours("vale", ...XY(k)).map(([x, y]) => K(x, y));
let vparts = V.parts.map((p) => ({ ...p, cells: p.cells.filter((k) => !onFoot.has(k)) }));
const fellBy = vparts.find((p) => p.ground === "mountains" && !p.impassable && p.cells.some((k) => hexNb(k).includes(V.caves)));
if (!fellBy) throw new Error("no fell beside the caves");
fellBy.cells.push(V.caves);
V.cells.get(V.caves).ground = "mountains";
const ownerMap = () => { const m = new Map(); vparts.forEach((p, i) => p.cells.forEach((k) => m.set(k, i))); return m; };
// a part left with one hex joins a neighbour, of the same ground if it can
for (const p of vparts) {
  if (p.cells.length !== 1) continue;
  const o = ownerMap(), [k] = p.cells;
  const ns = hexNb(k).map((n) => o.get(n)).filter((i) => i !== undefined && vparts[i] !== p && vparts[i].cells.length);
  const i = ns.find((j) => vparts[j].ground === p.ground && !!vparts[j].impassable === !!p.impassable) ?? ns.find((j) => !vparts[j].impassable) ?? ns[0];
  if (i === undefined) continue;
  vparts[i].cells.push(k);
  V.cells.get(k).ground = vparts[i].ground;
  p.cells = [];
}
vparts = vparts.filter((p) => p.cells.length);

// ---------- regions: the parts of one kind of country that touch, under one name ----------
const REGION_OF = (p) => ({ deepwood: "forest", peaks: "fells", farm: "fields" })[ZONE_OF(p)] || ZONE_OF(p);
const pOwner = ownerMap();
const rz = vparts.map(REGION_OF);
const up_ = vparts.map((_, i) => i);
const root_ = (i) => (up_[i] === i ? i : (up_[i] = root_(up_[i])));
vparts.forEach((p, i) => p.cells.forEach((k) => hexNb(k).forEach((n) => { const j = pOwner.get(n); if (j !== undefined && rz[j] === rz[i]) up_[root_(i)] = root_(j); })));
const clusters = new Map();
vparts.forEach((_, i) => { const r = root_(i); if (!clusters.has(r)) clusters.set(r, []); clusters.get(r).push(i); });
// a lone scrap of fewer than 7 hexes (a copse in the pasture, a bit of marsh in the wood) is part of
// the region it shares the most edges with, keeping its own ground
const hexCount = (ps) => ps.reduce((a, i) => a + vparts[i].cells.length, 0);
for (let changed = true; changed;) {
  changed = false;
  for (const [r, ps] of clusters) {
    if (ps.length > 1 || hexCount(ps) >= 7) continue;
    const edges = new Map();
    for (const i of ps) for (const k of vparts[i].cells) for (const n of hexNb(k)) {
      const j = pOwner.get(n);
      if (j === undefined) continue;
      const rr = [...clusters].find(([, q]) => q.includes(j))[0];
      if (rr !== r) edges.set(rr, (edges.get(rr) || 0) + 1);
    }
    const [best] = [...edges].sort((a, b) => b[1] - a[1] || hexCount(clusters.get(b[0])) - hexCount(clusters.get(a[0])));
    if (!best) continue;
    clusters.get(best[0]).push(...ps);
    clusters.delete(r);
    changed = true;
    break;
  }
}
// each region by the first of its hexes in reading order: [name, description]
const REGIONS = {
  "0,0": ["High Pastures", "Sheep-walk at the top of the vale, behind the western hills, where the flocks are brought up in summer and the larks never stop."],
  "0,1": ["Windy Knowe", "Bare round hills in the north-west of the vale, where the wind never stops and the grass lies flat."],
  "8,0": ["The Harrow Hills", "Grassy hills along the north of the vale, between the brake and the fells, crossed by sheep paths going everywhere."],
  "10,1": ["Fernside", "Bracken and young birch on the slopes north-west of the mill, where the hill pasture gives up."],
  "11,0": ["The Northwood", "Old forest on the slopes above the mill, darker than the Greywood. In its heart the trees grow too close for anyone to pass, and the miller's boys dare each other to touch the edge."],
  "15,0": ["The North Fells", "Scree, crags and bare tops along the north of the vale, where the river is born in a dozen falling streams. Something has been digging under them."],
  "24,0": ["The Cairn Hills", "Sheep-walks and cairns below the north-east fells. Cart tracks come up through them from the road, though no farm lies this way."],
  "25,0": ["Hagwood", "A knot of old wood in the vale's north-east corner, grown shut in its middle."],
  "1,4": ["Watch Fell", "A high fell at the west end of the vale, with Tower Hill on its shoulder above the road."],
  "4,6": ["Collier's Wood", "A strip of oak along the road in the west, coppiced by the charcoal burners for as long as anyone remembers."],
  "16,3": ["The Eastern Pastures", "Open pasture beyond the river, rolling up toward the hills: stone walls half-swallowed by turf, sheep everywhere, and the river glinting between alders."],
  "26,3": ["Raven Crags", "Black crags at the vale's north-east corner, where ravens nest and the fell drops sheer to the east."],
  "25,6": ["Gorse End", "A slope of gorse and bracken at the vale's eastern edge, yellow and loud with bees in spring."],
  "0,7": ["Westerleigh", "Pasture and old ploughland along the western edge of the vale, where the road comes in."],
  "8,6": ["The Greywood", "Old oak and holly, grey with lichen, crowding the south and east of the vale. The light comes down green and the ground is soft with a hundred years of leaves. In its heart the trees grow too close for anyone to pass."],
  "16,9": ["Brackenridge", "A ridge of bracken east of the river, between the pastures and the Greywood; the road skirts its northern edge."],
  "7,9": ["The Bracken Brake", "Bracken taller than a man, tangled with bramble and young birch, where the pasture gives up and the Greywood has not yet begun. The vale is named for it."],
  "6,11": ["The Sheepwalks", "Wide sheep pasture in the south-west of the vale, cropped short around Old Wenna's fold."],
  "23,11": ["Eastmead", "Meadows at the vale's eastern end, where the road turns south between hedges."],
  "0,15": ["Coldharbour Hills", "Low hills in the south-west corner, with copses and bracken in their folds."],
  "25,17": ["The Black Fells", "The south-east rim of the vale: fell and scree under black peaks no one climbs."],
  "8,18": ["The South Fells", "Bare fells along the southern rim of the vale, and above them peaks no one climbs."],
};
const TABLE_NAME = { fields: "Off the road: the open vale", brake: "Off the road: the brake", forest: "Off the road: the woods", hills: "Off the road: the hills", fells: "Off the road: the hills", marsh: "Off the road: the marsh" };
const slug = (name) => name.toLowerCase().replace(/'/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const groundName = (p) => (p.impassable ? (p.ground === "forest" ? "deep-wood" : "peaks") : p.ground);
const valeOwner = new Map(); // cell -> part id
const generic = Object.fromEntries(Object.entries(ZONES).map(([z, Z]) => [z, [...Z.names]]));
const usedRegions = new Set();
const sorted = (cells) => cells.map(XY).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
for (const ps of [...clusters.values()].sort((a, b) => { const [p, q] = [sorted(a.flatMap((i) => vparts[i].cells))[0], sorted(b.flatMap((i) => vparts[i].cells))[0]]; return p[1] - q[1] || p[0] - q[0]; })) {
  const all_ = sorted(ps.flatMap((i) => vparts[i].cells));
  const key = K(...all_[0]);
  if (!REGIONS[key]) throw new Error(`no region named for the one starting at ${key}`);
  usedRegions.add(key);
  const [rname, rdesc] = REGIONS[key];
  const rid = `bf-${slug(rname).replace(/^the-/, "")}`;
  // its ground: the one most of its hexes have
  const count = {};
  for (const i of ps) count[groundName(vparts[i])] = (count[groundName(vparts[i])] || 0) + vparts[i].cells.length;
  const rground = Object.entries(count).sort((a, b) => b[1] - a[1])[0][0];
  const main = REGION_OF(vparts[ps.find((i) => groundName(vparts[i]) === rground)]);
  const tableName = rname === "The Greywood" ? "Off the road: the Greywood" : TABLE_NAME[main];
  const lone = ps.length === 1;
  if (!lone) loc(rid, rname, "bf-vale", { group: true, ground: rground, description: rdesc }, `vale/${rid.slice(3)}`);
  let n = 0;
  for (const i of ps.sort((a, b) => { const [p, q] = [sorted(vparts[a].cells)[0], sorted(vparts[b].cells)[0]]; return p[1] - q[1] || p[0] - q[0]; })) {
    const part = vparts[i], cells = sorted(part.cells), zone = ZONE_OF(part), Z = ZONES[zone];
    const has = (x, y) => cells.some(([cx, cy]) => cx === x && cy === y);
    const sp = Z.special.find(([[x, y]]) => has(x, y)) || Object.values(ZONES).flatMap((z) => z.special).find(([[x, y]]) => has(x, y));
    // a place of note keeps its name; so do the deep wood, the peaks and the marshes, which differ
    // from the land round them; the rest of a region's parts go by its name (§13.9)
    const named = lone ? [rname, rdesc] : sp ? sp.slice(1) : ["deepwood", "peaks", "marsh"].includes(zone) ? generic[zone].shift() : null;
    if (named && !named[0]) throw new Error(`not enough names for ${zone}`);
    const id = lone ? rid : named ? `bf-${slug(named[0]).replace(/^the-/, "")}` : `${rid}-${++n}`;
    const ground = groundName(part);
    loc(id, named?.[0], lone ? "bf-vale" : rid, {
      ...(named ? { description: named[1] } : {}),
      ...(lone || ground !== rground ? { ground } : {}),
      ...(Z.conditions ? { conditions: Z.conditions } : {}),
    }, `vale/${rid.slice(3)}`);
    if (!named) delete all.get(id).name;
    region(id, "vale", cells);
    terrain(id, cells.filter(([x, y]) => isRiver.has(K(x, y))), "deep-water");
    for (const [x, y] of cells) valeOwner.set(K(x, y), id);
  }
  // the random encounters off the road, once for the whole region
  if (tableName) inside(rid, { id: `${rid}-encounters`, type: "encounter-table", name: tableName, from: "bf-t-off-road" });
}
for (const k of Object.keys(REGIONS)) if (!usedRegions.has(k)) throw new Error(`region ${k} (${REGIONS[k][0]}) is not on the map`);
const partAt = (x, y) => valeOwner.get(K(x, y)) ?? (() => { throw new Error(`no part of the vale at ${x},${y}`); })();

// the road, in sections of 2 to 4 hexes
tpl({ id: "bf-t-on-road", type: "encounter-table", name: "On the road", die: "d8", travel: { hours: 4, chance: "1 in 6" },
  entries: [
    { range: "1-2", text: "A tinker's cart going to Brackenford, pots clanking. The tinker trades gossip for news." },
    { range: 3, text: "Pilgrims bound for the Chapel of the Dawn, singing badly." },
    { range: 4, text: "Two of the manor's guards on patrol. They ask the party's business, politely the first time." },
    { range: 5, text: "Bandits with a felled tree across the road.", mob: "bf-t-bandits" },
    { range: 6, text: "A broken wagon wheel and no wagon: the tracks leave the road toward the hills." },
    { range: 7, text: "A wolf pack crossing the road at dusk.", mob: "bf-t-wolves" },
    { range: 8, text: "A messenger on a lathered horse, riding for the manor, who will not stop." },
  ] });
const ROAD_SECTIONS = [
  ["The Vale Road, west end", "The road comes into the vale from the west over open pasture, rutted and puddled, with grass down the middle."],
  ["The Vale Road, the western pastures", "Open pasture on both sides, stone walls running off from the road, sheep watching you go."],
  ["The Vale Road, by Wenna's Fold", "The road bends north past a shepherd's fold; dogs bark from behind the walls, and the bracken begins."],
  ["The Vale Road, into the bracken", "The road cuts through bracken taller than a rider and into the first trees; the verges are trampled where something crossed."],
  ["The Vale Road, under Tower Hill", "The road climbs along the edge of the wood below a green hill crowned by the stump of a tower."],
  ["The Vale Road, the Greywood", "The road runs under oak and holly, rutted and dim; the wood presses in on both sides."],
  ["The Vale Road, the hollow way", "The road has worn itself deep between banks of roots here, and two carts cannot pass."],
  ["The Vale Road, down to the ford", "Out of the wood, the road runs down between the village's fields to the grey roofs of Brackenford and the river."],
  ["The Vale Road, at the ford", "The road goes down into the river at the ford, knee-deep over a paved bed between white posts, and comes out on the far bank among reeds and wet ground."],
  ["The Vale Road, beyond the river", "On the far bank the road runs over open pasture, a broken wall beside it."],
  ["The Vale Road, the turn south", "The road swings south round the foot of the hills, between hedges, dusty in summer."],
  ["The Vale Road, the milestone", "A grassy stretch of road with a stone post at the verge."],
  ["The Vale Road, east end", "The road runs out of the vale to the east, toward the world beyond."],
];
if (ROAD_SECTIONS.length !== V.sections.length) throw new Error(`${V.sections.length} road sections, ${ROAD_SECTIONS.length} names`);
// the road is one place, a group of sections (§7.7): only the ford has a name of its own
loc("bf-road", "The Vale Road", "bf-vale", { group: true,
  description: "The road through the vale, from the west to the east: rutted and puddled, grass down the middle, winding round the high ground. It crosses the river only at the ford of Brackenford.",
  notes: "On foot, 2 hexes an hour whatever the ground beside it. Roll on *On the road* once per 4 hours of travel." }, "vale/road");
inside("bf-road", { id: "bf-road-table", type: "encounter-table", name: "On the road", from: "bf-t-on-road" });
const roads = [];
const majority = (ks) => { const n = {}; for (const k of ks) { const g = V.cells.get(k).ground; n[g] = (n[g] || 0) + 1; } return Object.entries(n).sort((a, b) => b[1] - a[1])[0][0]; };
const roadAt = (x, y) => roads[V.sections.findIndex((s) => s.includes(K(x, y)))];
ROAD_SECTIONS.forEach(([name, description], i) => {
  const id = `bf-road-${i + 1}`;
  const cells = V.sections[i];
  const ford = cells.includes(K(...FORD));
  loc(id, ford ? "The Ford" : undefined, "bf-road", { description, ground: majority(cells.filter((k) => !isRiver.has(k))) }, "vale/road");
  if (!ford) delete all.get(id).name;
  region(id, "vale", cells.map(XY), { base: "_" });
  roads.push(id);
});
const fordRoad = roadAt(...FORD);
// the sections are neighbours on open ground (§7.5): the road runs on through them with no passage,
// except at the village, which it goes through

// points of interest
const at = (x, y, o) => { const sector = partAt(x, y); const r = inside(sector, o); mark(sector, o.id, [x, y]); return r; };
inside(fordRoad, { id: "bf-ford", type: "fixture", name: "The ford",
  description: "A paved ford, knee-deep in summer, between two lines of white-painted posts. The village takes its name from it. Above and below, the river runs deep and quick.",
  interactions: "After heavy rain the river runs in spate: crossing then takes a DC 12 Strength (Athletics) check, or the current carries the one who fails 20 yards downstream." });
inside(roadAt(23, 10), { id: "bf-milestone", type: "fixture", name: "Milestone",
  description: "A stone post: BRACKENFORD III on one face, a weathered sun on the other." });

at(7, 12, { id: "bf-wenna", type: "npc", name: "Old Wenna", role: "shepherd", catalog: srd("Commoner"), attitude: "friendly",
  description: "A small, weathered woman in a sheepskin coat, with a crook taller than herself and three black-and-white dogs.",
  personality: "Talks to her dogs more than to people. Knows every hex of the vale and every rumour in it.",
  goals: "Keep her flock out of the brake, where things have been taking sheep." });
inside("bf-wenna", { id: "bf-wenna-hut", type: "fixture", name: "Wenna's hut", description: "A turf-roofed hut with a fold of drystone walls. A pot of mutton stew is always on." });
at(13, 6, { id: "bf-mill", type: "fixture", name: "Fenwick's mill",
  description: "A timber watermill on the river above the village, its wheel turning slowly. Flour dust hangs in the doorway.",
  interactions: "The miller sells flour and lets travellers sleep in the loft for a copper." });
inside(partAt(13, 6), { id: "bf-fenwick", type: "npc", name: "Tobias Fenwick", role: "miller", catalog: srd("Commoner"), attitude: "neutral", where: "at the mill",
  personality: "Floury, suspicious, fair in his dealings.", goals: "Have the river cleared of the drowned tree jamming his race." });
at(3, 6, { id: "bf-watchtower", type: "fixture", name: "Ruined watchtower",
  description: "The stump of a round tower, two storeys left of four, ivy to the top. It overlooks the road for miles in both directions.",
  interactions: "A DC 12 Wisdom (Survival) check finds a recent campfire and boot prints on the upper floor." });
inside("bf-watchtower", { id: "bf-lookouts", type: "mob", name: "Bandit lookouts", creatures: [cre("Bandit", 2)],
  behavior: "Watch the road and signal the band with a mirror. They run rather than fight.", presence: "by day" });
inside("bf-lookouts", { id: "bf-lookout-purse", type: "loot", coins: { sp: 14, cp: 30 }, items: [{ name: "Signal mirror", value: "5 gp" }] });
at(21, 5, { id: "bf-stones", type: "fixture", name: "The Nine Maidens",
  description: "A ring of nine standing stones on a low rise, each leaning a little toward the centre.",
  interactions: "At dawn, the shadow of the tallest stone points north, across the ruined winding house to the fells and the caves." });

at(8, 10, { id: "bf-boar", type: "mob", name: "Old Tusker", from: "bf-t-boar",
  description: "A huge grey boar with a torn ear, known to every farmer in the vale." });
at(10, 12, { id: "bf-dead-traveller", type: "loot", name: "A dead traveller's pack", container: "a torn leather pack, half-hidden in the bracken",
  coins: { gp: 3, sp: 11 }, items: [{ name: "Waterskin" }, { name: "Rations", quantity: 3 }, { name: "Dagger", catalog: srd("Dagger") }],
  description: "Bones picked clean, in rags of a good grey cloak.", visibility: "hidden", discovery: chk("Wisdom (Perception)", 12) });

at(22, 16, { id: "bf-wolf-den", type: "mob", name: "The Greywood pack", from: "bf-t-wolves",
  description: "A den under the roots of a fallen oak, littered with bones." });
at(13, 16, { id: "bf-webbed-hollow", type: "mob", name: "Webbed hollow", from: "bf-t-spiders",
  description: "Grey sheets of web between the holly trees; something wrapped hangs in the middle." });
inside("bf-webbed-hollow", { id: "bf-web-cocoon", type: "loot", container: "a wrapped bundle in the web", items: [{ name: "Silvered shortsword", value: "110 gp", catalog: srd("Shortsword") }, { name: "Potion of Healing", catalog: srd("Potion of Healing") }] });
at(3, 7, { id: "bf-charcoal", type: "npc", name: "The charcoal burners", role: "woodcutters", catalog: srd("Commoner"), attitude: "neutral",
  description: "A family of four around a smoking turf mound, black to the elbows.",
  goals: "Sell charcoal at the shop and be left alone. They have heard digging under the hills at night." });

// Open ground (§7.5, from 0.10): the vale and the village's yards, lanes and greens are unbounded,
// so the party walks from one to the next anywhere along the edge they share. A passage between two
// such neighbours that only stood for that (an opening, a gap, a plain gate) says nothing more, and
// is taken off the map once everything is placed (openGround, below).
const isBounded = (id) => { for (let o = all.get(id); o; o = all.get(o.parent)) if (o.bounded !== undefined) return o.bounded; return true; };
const touches = (a, b) => {
  const ra = regions.get(a), rb = regions.get(b);
  if (!ra || !rb || ra.sys !== rb.sys) return false;
  for (const k of ra.cells.keys()) for (const [x, y] of neighbours(ra.sys, ...XY(k))) if (rb.cells.has(K(x, y))) return true;
  return false;
};
function openGround() {
  for (const p of [...passages]) {
    if (isBounded(p.a) || isBounded(p.b) || !touches(p.a, p.b)) continue;
    if (!["opening", "path", "gate", "road"].includes(p.nature) || p.lock || p.description || p.side_a?.visibility || p.side_b?.visibility) continue;
    passages.splice(passages.indexOf(p), 1);
    all.delete(p.id);
    for (const id of [p.a, p.b]) {
      const r = regions.get(id);
      for (const [k, v] of [...r.glyphs]) if (v === p.id) r.glyphs.delete(k);
      for (const [g, v] of Object.entries(r.legend)) if (v === p.id) delete r.legend[g];
    }
  }
}

// =====================================================================================
// Brackenford: one 5 ft grid for the village and every building in it
// =====================================================================================
system("village", false);
// on the map of the vale, the village covers three hexes, its footprint (§7.4, from 0.12); its
// streets keep a grid of their own
const footprintOf = (cells) => {
  const x0 = Math.min(...cells.map(([x]) => x)), y0 = Math.min(...cells.map(([, y]) => y)), y1 = Math.max(...cells.map(([, y]) => y));
  const rows = [];
  for (let y = y0; y <= y1; y++) {
    const xs = cells.filter(([, cy]) => cy === y).map(([x]) => x - x0);
    const row = Array.from({ length: Math.max(-1, ...xs) + 1 }, (_, x) => (xs.includes(x) ? "." : " ")).join("");
    rows.push(`${y % 2 ? ">" : ""}${row}`);
  }
  return { origin: { x: x0, y: y0 }, footprint: rows.join("\n") + "\n" };
};
loc("bf-village", "Brackenford", "bf-vale", {
  site: "village", ...footprintOf(FOOTPRINT), entry: "bf-street", bounded: true,
  description: read("Thirty houses of grey stone and thatch along a single street, a green with a well, the squat tower of a chapel, and behind its walls the slate roofs of Bracken Hall."),
  notes: "About 150 people: farmers, shepherds, a smith, the miller up the river. The manor's guards keep the peace.",
  grid: { size: 5, unit: "ft" },
}, "village");
inside("bf-village", { id: "bf-market-day", type: "event", name: "Market day", trigger: "Every seventh day, from dawn to noon", repeat: "each",
  effect: "Stalls on the green: farmers, the tinker, a pie seller. Prices at Hobb's drop by a tenth, and every rumour in the vale is for sale." });

// the street, the lanes and the open yards and greens are open ground (§7.5); houses, walled and
// fenced gardens and the churchyard stay bounded, entered by their doors and gates
const OPEN = { bounded: false };
const street = loc("bf-street", "Main Street", "bf-village", { ...OPEN, ground: "paved",
  description: "A cobbled street, muddy at the edges, running east to west through the village. Houses lean over it on both sides.",
}, "village");
region("bf-street", "village", rect(0, 13, 49, 15), { base: "_" });
loc("bf-green", "The Green", "bf-village", { ...OPEN, ground: "grassland",
  description: read("A square of cropped grass with a stone well in the middle and an old oak at the north end. Geese wander between the market posts."),
}, "village");
region("bf-green", "village", rect(14, 3, 27, 12));
loc("bf-lane", "Mill Lane", "bf-village", { ...OPEN, ground: "paved",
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
  access: "passages", entry: "bf-inn-common",
  // its two floors are stacked on the inn's own grid (§8.6)
  levels: [{ key: "ground", name: "Ground floor" }, { key: "upper", name: "Upper floor" }],
  description: read("A long two-storey inn of stone and black timber, its sign a lantern hanging over painted water. Warm light and loud voices spill from the door."),
}, "village/inn");
region("bf-inn", "village", rect(2, 2, 13, 12));
const INN = [2, 2];
const innRoom = (id, name, level, extra) => loc(id, name, "bf-inn", { level, ...extra }, "village/inn");
innRoom("bf-inn-common", "Common room", "ground", { description: read("A low smoky hall with a great hearth, long tables scarred by knives, and a bar of dark oak along one wall. A dozen locals look up as you come in, then back to their ale.") });
innRoom("bf-inn-kitchen", "Kitchen", "ground", { description: "Hot and steamy: a bread oven, a spit, copper pots, and Ma Petch shouting at a boy." });
innRoom("bf-inn-pantry", "Pantry", "ground", { description: "Shelves of cheeses, a ham, sacks of flour and barrels of small beer." });
innRoom("bf-inn-hall", "Back hall", "ground", { description: "A narrow hall with a wooden stair to the upper floor and a side door onto the green." });
innRoom("bf-inn-snug", "The snug", "ground", { description: "A small panelled room with one table and a curtain for a door, for those who want to talk quietly." });
innRoom("bf-inn-stable", "Stable", "ground", { description: "Four stalls, a hayloft, and the inn's old grey mare. Double doors open onto the street." });
innRoom("bf-inn-landing", "Landing", "upper", { description: "The top of the stair, with a window over the green." });
innRoom("bf-inn-corridor", "Upper corridor", "upper", { description: "A creaking corridor with a runner of faded carpet." });
innRoom("bf-inn-bryn", "Bryn's room", "upper", { description: "The innkeeper's own room: a big bed, a strongbox, a portrait of a stern woman." });
innRoom("bf-inn-room-1", "Guest room 1", "upper", { description: "Two narrow beds, a washstand, a window on the street." });
innRoom("bf-inn-room-2", "Guest room 2", "upper", { description: "A good bed with a feather mattress, for those who pay for it." });
innRoom("bf-inn-room-3", "Guest room 3", "upper", { description: "A small room over the stable, smelling of hay. Cheap." });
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
inside("bf-inn-common", { id: "bf-hearth", type: "fixture", name: "The great hearth", light: { source: "fireplace" }, description: "Big enough to roast an ox. Two dogs sleep in front of it." });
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
  access: "passages", entry: "bf-shop-floor",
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
  access: "passages", entry: "bf-church-nave",
  description: read("A squat chapel of pale stone with a square bell tower. Over the door, a carved sun rises from a carved sea."),
}, "village/church");
region("bf-church", "village", rect(3, 16, 12, 26));
const CH = [3, 16];
loc("bf-church-nave", "Nave", "bf-church", { description: read("Rows of worn benches face an archway and the altar beyond. Light falls through a round window of yellow glass, so the chapel always seems to be at sunrise.") }, "village/church");
loc("bf-church-apse", "Sanctuary", "bf-church", { description: "A raised apse with a stone altar, a brass sun on the wall and candles in iron stands." }, "village/church");
loc("bf-church-vestry", "Vestry", "bf-church", { description: "Robes on pegs, a chest of candles, a shelf of hymn books." }, "village/church");
loc("bf-church-tower", "Bell tower", "bf-church", { description: "A ladder climbs into darkness and the slow creak of the bell rope." }, "village/church");
rooms("village", CH, [["bf-church-nave", 0, 0, 9, 7], ["bf-church-vestry", 0, 8, 1, 10], ["bf-church-apse", 2, 8, 7, 10], ["bf-church-tower", 8, 8, 9, 10]]);
loc("bf-churchyard", "Churchyard", "bf-village", { ground: "grassland", description: "Leaning headstones in long grass, a yew tree, and a lych-gate onto the street." }, "village");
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
  access: "passages", entry: "bf-manor-entrance",
  // its three floors are stacked on the manor's own grid (§8.6, from 0.8)
  levels: [{ key: "cellar", name: "Cellars" }, { key: "ground", name: "Ground floor" }, { key: "upper", name: "Upper floor" }],
  description: read("A grey manor house behind a wall and a pair of iron gates: two storeys of mullioned windows, tall chimneys, and a forecourt of raked gravel."),
}, "village/manor");
region("bf-manor", "village", rect(24, 16, 41, 29));
const MN = [24, 16];
const mRoom = (id, name, level, extra) => loc(id, name, "bf-manor", { level, ...(level === "cellar" ? { light: "dark" } : {}), ...extra }, "village/manor");
mRoom("bf-manor-forecourt", "Forecourt", "ground", { description: "Raked gravel between the gates and the front steps, with a mounting block and two clipped yews." });
mRoom("bf-manor-entrance", "Entrance hall", "ground", { description: read("A cold hall of chequered stone with antlers on the walls and a portrait of a woman in armour over the cold fireplace.") });
mRoom("bf-manor-great-hall", "Great hall", "ground", { description: "A long hall with a hammer-beam roof, a high table and faded banners of a green boar." });
mRoom("bf-manor-study", "Steward's study", "ground", { description: "Ledgers, maps, a desk under a window, and a smell of sealing wax." });
mRoom("bf-manor-kitchen", "Manor kitchen", "ground", { description: "A big kitchen with two hearths, copper pans, and a scullery maid scrubbing." });
mRoom("bf-manor-servants", "Servants' hall", "ground", { description: "A plain room with a long table, benches and a row of bells on springs." });
mRoom("bf-manor-back", "Back passage", "ground", { description: "A stone passage with a stair going up and another going down to the cellars." });
mRoom("bf-manor-gallery", "Gallery", "upper", { description: "A long gallery lined with portraits, the floorboards creaking." });
mRoom("bf-manor-chamber", "Lady's chamber", "upper", { description: "A great curtained bed, a writing desk, a sword on the wall above the fireplace." });
mRoom("bf-manor-guest", "Guest chamber", "upper", { description: "A guest bed, aired and ready, and a window over the forecourt." });
mRoom("bf-manor-library", "Library", "upper", { description: "Three walls of books, a globe, a telescope at the window pointed at the hills." });
mRoom("bf-manor-steward-room", "Steward's chamber", "upper", { description: "A narrow room kept very neat: one chair, one bed, a locked chest." });
mRoom("bf-manor-stairfoot", "Cellar stair", "cellar", { description: "The foot of the stair, damp and cold, a lamp on a hook." });
mRoom("bf-manor-wine", "Wine cellar", "cellar", { description: "Racks of dusty bottles and three great casks." });
mRoom("bf-manor-storeroom", "Cellar storeroom", "cellar", { description: "Sacks, salt meat on hooks, broken furniture." });
mRoom("bf-manor-vault", "Old vault", "cellar", { description: "A vaulted room forgotten behind the stair: the old family's strongroom, its iron-bound chests furred with dust." });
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
inside("bf-manor-stairfoot", { id: "bf-manor-stair-lamp", type: "fixture", name: "Lamp on a hook", light: { source: "lamp" }, description: "A small oil lamp hung from an iron hook." });
mark("bf-manor-stairfoot", "bf-manor-stair-lamp", [8, 10]);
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

// ---------- yards, gardens and lanes: the rest of the village, filled to its walls ----------
const space = (id, name, cells, extra) => { loc(id, name, "bf-village", extra, "village"); region(id, "village", cells); };
space("bf-inn-yard", "The inn yard", [...rect(0, 0, 13, 1), ...rect(0, 2, 1, 12)], { ground: "paved",
  description: "A cobbled yard wrapped round the back and side of the Ford & Lantern: a woodpile, a pump, a dung heap steaming in the cold, and barrels waiting to be rolled in." });
space("bf-duck-pond", "The duck pond", rect(14, 0, 20, 2), { ...OPEN, ground: "grassland",
  description: read("A muddy pond fringed with reeds, a willow leaning over it, and a dozen ducks who clearly own the place.") });
terrain("bf-duck-pond", [[16, 0], [17, 0], [18, 0], [15, 1], [16, 1], [17, 1], [18, 1]], "shallow-water");
space("bf-washing-green", "The washing green", rect(21, 0, 27, 2), { ...OPEN, ground: "grassland",
  description: "A strip of grass criss-crossed with washing lines, where the village's sheets flap like sails on a good day." });
space("bf-kitchen-gardens", "The kitchen gardens", rect(28, 0, 38, 3), { ground: "farmland",
  description: "Rows of cabbages, beans and leeks behind wattle fences, each family's plot marked with a painted stake. A scarecrow wears an old hat of the steward's." });
space("bf-tallow-alley", "Tallow Alley", [...rect(28, 4, 38, 5), ...rect(28, 6, 29, 12), ...rect(37, 6, 38, 12)], { ...OPEN, ground: "paved",
  description: read("A narrow alley round the back of Hobb's shop, smelling of tallow and cats, choked with empty crates and a rain barrel.") });
space("bf-paddock", "The paddock", rect(42, 0, 49, 12), { ...OPEN, ground: "grassland",
  description: "A railed paddock east of Mill Lane where the village's ponies graze, and the horses waiting for the smith." });
space("bf-sawpit", "The sawpit", rect(0, 16, 2, 26), { ...OPEN,
  description: "A long pit under a lean-to roof beside the chapel, where two men saw planks, one on top and one below in the sawdust." });
space("bf-glebe", "The glebe", rect(0, 27, 12, 35), { ground: "grassland",
  description: "The chapel's field: rough grass, three goats on tethers, and a hayrick behind a hurdle fence." });
space("bf-bee-garden", "The bee garden", rect(13, 27, 19, 35), { ground: "farmland",
  description: read("Behind the churchyard wall, a garden of lavender and thyme humming with bees. A row of straw hives stands on a stone bench.") });
space("bf-midden-lane", "Midden Lane", rect(20, 16, 23, 35), { ...OPEN, ground: "paved",
  description: read("A muddy back lane between the churchyard and the wall of the Hall, where the village throws what it does not want. Rats scatter at your step.") });
space("bf-hall-garden", "The Hall's back garden", rect(24, 30, 37, 35), { ground: "grassland",
  description: read("Gravel walks, box hedges and a sundial behind Bracken Hall, gone wild at the edges. Ivy covers the back wall of the house like a pelt.") });
space("bf-hall-orchard", "The Hall orchard", rect(42, 16, 49, 25), { ...OPEN, ground: "farmland",
  description: "Old pear and apple trees in long grass beside the Hall, with a dovecote at the far end." });
space("bf-kennel-yard", "The kennel yard", [...rect(42, 26, 49, 29), ...rect(38, 30, 49, 35)], { ...OPEN,
  description: "Kennels for the Hall's hounds round a muddy yard. The hounds bay at anyone they do not know." });

link("bf-p-inn-yard-gate", "Yard gate", "bf-inn-yard", "bf-street", { nature: "gate", closure: "open" });
link("bf-p-inn-back-door", "Back door", "bf-inn-kitchen", "bf-inn-yard", { nature: "door" }, { near: [2, 0] });
link("bf-p-inn-yard-pond", "Yard wall", "bf-inn-yard", "bf-duck-pond", { nature: "path", side_a: { label: "a gap in the wall" } });
link("bf-p-pond-washing", "Pond bank", "bf-duck-pond", "bf-washing-green", { nature: "opening" });
link("bf-p-pond-green", "North end of the green", "bf-duck-pond", "bf-green", { nature: "opening" }, { width: 3 });
link("bf-p-washing-green", "Hedge gap", "bf-washing-green", "bf-green", { nature: "path", side_a: { label: "a gap in the hedge" } });
link("bf-p-washing-gardens", "Wicket gate", "bf-washing-green", "bf-kitchen-gardens", { nature: "gate" });
link("bf-p-gardens-lane", "Garden gate", "bf-kitchen-gardens", "bf-lane", { nature: "gate" }, { near: [38, 2] });
link("bf-p-gardens-alley", "Fence gate", "bf-kitchen-gardens", "bf-tallow-alley", { nature: "gate" });
link("bf-p-alley-west", "West end of Tallow Alley", "bf-tallow-alley", "bf-street", { nature: "opening" }, { width: 2, near: [28, 12] });
link("bf-p-alley-east", "East end of Tallow Alley", "bf-tallow-alley", "bf-street", { nature: "opening" }, { width: 2, near: [38, 12] });
link("bf-p-shop-back", "Back door", "bf-shop-store", "bf-tallow-alley", { nature: "door", closure: "locked", lock: chk("Dexterity (Thieves' Tools)", 12) }, { near: [2, 0] });
link("bf-p-paddock-lane", "Paddock gate", "bf-lane", "bf-paddock", { nature: "gate" }, { near: [41, 6] });
link("bf-p-paddock-street", "Field gate", "bf-paddock", "bf-street", { nature: "gate" });
link("bf-p-sawpit-street", "Sawpit", "bf-sawpit", "bf-street", { nature: "opening" }, { width: 3 });
link("bf-p-sawpit-glebe", "Glebe", "bf-sawpit", "bf-glebe", { nature: "opening" }, { width: 3 });
link("bf-p-glebe-stile", "Stile", "bf-glebe", "bf-bee-garden", { nature: "path", side_a: { label: "a stile" }, side_b: { label: "a stile" } });
link("bf-p-bees-churchyard", "Churchyard gate", "bf-churchyard", "bf-bee-garden", { nature: "gate" });
link("bf-p-bees-midden", "Garden door", "bf-bee-garden", "bf-midden-lane", { nature: "gate" });
link("bf-p-midden-street", "Midden Lane", "bf-midden-lane", "bf-street", { nature: "opening" }, { width: 4 });
link("bf-p-midden-hall-garden", "Garden gate", "bf-midden-lane", "bf-hall-garden", { nature: "gate", closure: "locked", lock: chk("Dexterity (Thieves' Tools)", 13), key: ["bf-steward-keys"],
  description: "A green-painted door in the Hall's garden wall." });
link("bf-p-hall-garden-kennels", "Kennel gate", "bf-hall-garden", "bf-kennel-yard", { nature: "gate" });
link("bf-p-kennels-orchard", "Orchard gate", "bf-kennel-yard", "bf-hall-orchard", { nature: "gate" });
link("bf-p-orchard-street", "Orchard wicket", "bf-hall-orchard", "bf-street", { nature: "gate" });
// the way into the Hall that nobody watches
link("bf-p-hall-ivy-door", "Ivy door", "bf-hall-garden", "bf-manor-back", { nature: "door",
  description: "An old servants' door, long out of use, its outer face lost under a curtain of ivy. From inside it is a plain door with a rusty bolt.",
  side_a: { visibility: "hidden", discovery: chk("Wisdom (Perception)", 14, "or Intelligence (Investigation) DC 12 when searching the ivy"), label: "under the ivy on the back wall of the Hall" },
  side_b: { label: "at the end of the back passage, behind a stack of firewood" } });

// the ways out of the village, from the hexes beside its own (§7.4): the road comes in at the west end
// of the street and leaves at the east end; Mill Lane runs out into the pasture east of the village
const [vx, vy] = VILLAGE_AT, odd = vy % 2;
const WEST = [vx - 1, vy], EAST = [vx + 1, vy], NORTH = [vx - 1 + odd, vy - 1]; // the hexes west, east and north-west of the village
if (K(...EAST) !== K(...FORD)) throw new Error("the ford is not beside the village");
xlink("bf-p-village-road", "West end of Main Street", roadAt(...WEST), WEST, "bf-street", [0, 14], { nature: "road",
  side_a: { direction: "e", label: "Brackenford" }, side_b: { direction: "w" } });
xlink("bf-p-village-road-east", "East end of Main Street", roadAt(...EAST), EAST, "bf-street", [49, 14], { nature: "road",
  side_a: { direction: "w", label: "Brackenford, across the ford" }, side_b: { direction: "e", label: "the road down to the ford" } });
xlink("bf-p-mill-lane-exit", "Top of Mill Lane", partAt(...NORTH), NORTH, "bf-lane", [40, 0], { nature: "path",
  description: "Mill Lane runs out of the village between hedges and becomes a track along the river, up to the mill.",
  side_a: { direction: "se", label: "Mill Lane, into Brackenford" }, side_b: { direction: "n", label: "the track up to the mill" } });

// =====================================================================================
// the caves: level 1 is natural (hexes of 10 ft), level 2 was cut by miners (5 ft squares)
// =====================================================================================
// the caves are under the North Fells, not on the map of the vale: they are entered from it, by
// their mouth in the side of a hex of fell, and by an old shaft further south
loc("bf-caves", "The Bracken Caves", "bf-vale", {
  access: "passages", site: "cave", entry: "bf-cave-mouth", bounded: true, light: "dark",
  description: "A cave under the north-east fells, hidden by bracken, that goes further down than anyone in the village knows.",
}, "caves");
system("cave1", true);
// caverns that open into one another (§7.5): no walls between them, and no passages needed
loc("bf-caves-1", "Upper caves", "bf-caves", {
  access: "passages", bounded: false,
  description: "Natural caverns of wet limestone that open into one another.",
  grid: { size: 10, unit: "ft" },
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
c1("bf-cave-mouth", "Cave mouth", { light: "dim", description: read("Behind a curtain of bracken the hillside opens into a low cave. Daylight reaches a few yards in; beyond, the floor slopes down into the dark and the air smells of wet stone.") });
c1("bf-cave-bats", "Bat roost", { description: "A high cavern whose ceiling moves: thousands of bats. The floor is deep in guano." });
c1("bf-cave-spiders", "Spider gallery", { description: "A dry side cavern hung with old webs, thick as sailcloth, and the husks of things caught in them." });
c1("bf-cave-pool", "The black pool", { description: read("The cavern floor drops into still black water. Your light does not reach the bottom.") });
c1("bf-cave-grotto", "Fungus grotto", { light: "dim", description: "A low grotto where fallen rock is furred with pale fungus that glows faintly." });
c1("bf-cave-dig", "The dig", { description: read("Here the cave changes: the walls are cut square, there are pick marks on the rock, and a stair of dressed stone goes down into a black doorway.") });
const cave1Cells = {};
CAVE1.forEach((row, y) => [...row].forEach((ch, x) => { if (CAVE1_ROOMS[ch]) (cave1Cells[ch] ||= []).push([x, y]); }));
for (const [ch, id] of Object.entries(CAVE1_ROOMS)) region(id, "cave1", cave1Cells[ch]);
// the mouth is in the side of the fell, on the edge between its hex and the slope below it (§8.7,
// from 0.12): the hex below is on an even row, so the fell is up and to the right of it
if (CAVES_AT[1] % 2 !== 1) throw new Error("the cave mouth is written for a hex of fell on an odd row");
const CAVE_DOOR = [CAVES_AT[0], CAVES_AT[1] + 1];
xlink("bf-p-cave-mouth", "Cave mouth", partAt(...CAVE_DOOR), CAVE_DOOR, "bf-cave-mouth", [4, 1], { nature: "path",
  side_a: { direction: "ne", visibility: "hidden", discovery: chk("Wisdom (Survival)", 13, "or following the cart tracks from the road"), label: "a cleft in the side of the fell, hidden by bracken" },
  side_b: { direction: "up", label: "out into the daylight" } });
terrain("bf-cave-pool", [[4, 6], [5, 6], [4, 7], [5, 7], [6, 7], [3, 7], [4, 8]], "shallow-water");
terrain("bf-cave-pool", [[4, 7], [5, 7]], "deep-water");
terrain("bf-cave-grotto", [[9, 8], [10, 8], [8, 9], [9, 9]], "difficult");
inside("bf-cave-bats", { id: "bf-bats", type: "mob", name: "Bat swarm", creatures: [cre("Swarm of Bats", 2)], behavior: "Erupts at any bright light or loud noise, then scatters." });
mark("bf-cave-bats", "bf-bats", [9, 3]);
inside("bf-cave-spiders", { id: "bf-cave-spiders-mob", type: "mob", name: "Giant spiders", creatures: [cre("Giant Spider", 2)], behavior: "Hide in the webs above the way in and drop on whoever comes through." });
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
  grid: { size: 5, unit: "ft" },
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
inside("bf-w-stairhead", { id: "bf-lantern-rack", type: "fixture", name: "Lantern rack", light: { source: "lantern", lit: false }, description: "Six hooded lanterns, two of them filled." });
mark("bf-w-stairhead", "bf-lantern-rack", [2, 0]);
inside("bf-w-guardroom", { id: "bf-w-brazier", type: "fixture", name: "Brazier", light: { source: "brazier" }, description: "A basin of glowing coals on three legs." });
mark("bf-w-guardroom", "bf-w-brazier", [3, 9]);
inside("bf-w-hall", { id: "bf-w-hall-lamps", type: "fixture", name: "Cold blue lamps", light: { source: "lamp", fixed: true }, description: "Lamps of pale blue glass set in the walls, burning without oil and without a flicker." });
mark("bf-w-hall", "bf-w-hall-lamps", [7, 17], [13, 17], [19, 17], [7, 20], [13, 20], [19, 20]);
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

// ---------- the deep workings: further south under the hills, and the old shaft ----------
c2("bf-w-east-drift", "East drift", { description: "A drift cut east and then south from the long gallery, lower and rougher than the rest, its timbers black with age: the miners found it here, and only cleared it." });
c2("bf-w-chutes", "Ore chutes", { description: "A chamber under a row of square holes in the roof: chutes from older workings above, choked with fallen ore. Rubble lies knee-deep." });
c2("bf-w-stope", "Flooded stope", { description: read("The drift opens on a great cavity where a vein was taken out, floor and all. Black water fills it; a ledge runs round the edge, and something pale floats in the middle.") });
c2("bf-w-old", "The old workings", { description: read("These tunnels are not the miners'. They are narrow, rounded, cut with tools that left no marks, and they wind as if whoever made them followed something in the stone.") });
c2("bf-w-shrine", "Miners' shrine", { description: "A side chamber where the miners set up a shrine: a niche cut in the rock, candle stubs, offerings, and names scratched on the walls." });
c2("bf-w-shaft-foot", "Shaft foot", { description: read("A square chamber at the foot of a shaft. Far above, a square of daylight; around you, the wreck of a winch, coils of rotten rope and a cage smashed flat.") });
rooms("cave2", [0, 0], [
  ["bf-w-east-drift", 28, 4, 30, 26], ["bf-w-chutes", 31, 8, 37, 13], ["bf-w-stope", 31, 17, 40, 27],
  ["bf-w-old", 14, 24, 27, 30], ["bf-w-shrine", 8, 24, 13, 29], ["bf-w-shaft-foot", 26, 34, 33, 39],
]);
link("bf-p-w-east-drift", "East drift", "bf-w-gallery", "bf-w-east-drift", { nature: "opening" }, { width: 3 });
link("bf-p-w-chutes", "Chute chamber", "bf-w-east-drift", "bf-w-chutes", { nature: "opening" }, { width: 2 });
link("bf-p-w-stope", "Stope edge", "bf-w-east-drift", "bf-w-stope", { nature: "opening" }, { width: 2, near: [30, 20] });
link("bf-p-w-old", "Low crawl", "bf-w-east-drift", "bf-w-old", { nature: "tunnel",
  description: "A crawl knocked through from the drift into the old tunnels: the miners broke into them by chance, and boarded the hole up again. The boards have been pulled away.",
  side_a: { label: "behind loose boards" } });
link("bf-p-w-shrine", "Shrine door", "bf-w-old", "bf-w-shrine", { nature: "door", closure: "open" });
xlink("bf-p-w-long-drift", "The long drift", "bf-w-east-drift", [29, 26], "bf-w-shaft-foot", [29, 34], { nature: "tunnel", length: "1½ miles",
  description: "The drift runs on south under the hills for the best part of a mile and a half, straight and low, propped with old black timber: an hour's walk, bent double, with water to the ankles in the dips.",
  side_a: { direction: "s", label: "the long drift, south" }, side_b: { direction: "n", label: "the long drift, north to the workings" } });
terrain("bf-w-chutes", rect(31, 8, 37, 13), "difficult");
terrain("bf-w-stope", [...rect(33, 19, 38, 25)], "shallow-water");
terrain("bf-w-stope", [...rect(34, 20, 37, 24)], "deep-water");
inside("bf-w-chutes", { id: "bf-chute-rats", type: "mob", name: "Rats in the ore", creatures: [cre("Giant Rat", 6)], behavior: "Nest in the fallen ore; pour out of the chutes when the rubble is disturbed." });
mark("bf-w-chutes", "bf-chute-rats", [35, 10]);
inside("bf-w-chutes", { id: "bf-chute-trap", type: "trap", name: "Hanging ore", trigger: "noise or a blow under the chutes", detect: chk("Wisdom (Perception)", 13),
  save: chk("Dexterity", 13), effect: "A chute empties: 3d6 bludgeoning damage to everyone under it, half on a success.", armed: true });
mark("bf-w-chutes", "bf-chute-trap", [33, 9]);
inside("bf-w-stope", { id: "bf-stope-drowned", type: "mob", name: "The drowned", creatures: [cre("Zombie", 2)], behavior: "Lie under the black water and rise when anyone wades in." });
mark("bf-w-stope", "bf-stope-drowned", [35, 22]);
inside("bf-w-stope", { id: "bf-stope-float", type: "loot", name: "The floating thing", container: "a dead miner's leather jerkin, buoyed up by the air in it",
  coins: { sp: 12 }, items: [{ name: "Lead wage tokens stamped O", quantity: 2 }, { name: "Tinderbox" }] });
mark("bf-w-stope", "bf-stope-float", [36, 22]);
inside("bf-w-old", { id: "bf-old-ghouls", type: "mob", name: "Things in the old tunnels", creatures: [cre("Ghoul", 3)],
  behavior: "Followed the miners' noise up from somewhere deeper. They hunt by smell, and come round behind." });
mark("bf-w-old", "bf-old-ghouls", [22, 27]);
inside("bf-w-old", { id: "bf-old-carving", type: "fixture", name: "Carved ring", description: "A ring of symbols cut into the tunnel wall, the same as the ones in the master's hall, worn almost smooth." });
mark("bf-w-old", "bf-old-carving", [16, 25]);
inside("bf-w-shrine", { id: "bf-shrine-niche", type: "fixture", name: "The shrine", light: { source: "candle", lit: false }, description: "A niche with a crude stone figure of a woman holding a lamp, candle stubs and a bowl of copper coins.",
  interactions: "Whoever leaves a coin and lights a candle has advantage on their next saving throw underground, until they next see daylight. Taking the coins brings nothing but bad luck." });
mark("bf-w-shrine", "bf-shrine-niche", [8, 26]);
inside("bf-w-shrine", { id: "bf-shrine-names", type: "document", name: "Names on the wall", form: "inscription",
  text: "Names scratched on the wall, with marks beside them: thirty-one names, the last six crossed through. Jory Pollard is near the end, not crossed through." });
mark("bf-w-shrine", "bf-shrine-names", [12, 24]);
inside("bf-w-shaft-foot", { id: "bf-shaft-winch", type: "fixture", name: "Wrecked winch", description: "An iron winch, rusted solid, and a cage crushed flat by its own fall.",
  interactions: "The iron rungs set in the shaft wall are still there: climbing the 120 feet takes a DC 12 Strength (Athletics) check halfway up, where three rungs are missing." });
mark("bf-w-shaft-foot", "bf-shaft-winch", [30, 37]);

// the old shaft: from a hex of the vale south of the caves, straight down to the deep workings, in
// the middle of the hex like a trapdoor (§8.7)
const SHAFT_AT = [21, 4];
if (isRiver.has(K(...SHAFT_AT)) || V.road.includes(K(...SHAFT_AT))) throw new Error("the shaft is on the river or the road");
xlink("bf-p-shaft", "Old shaft", partAt(...SHAFT_AT), SHAFT_AT, "bf-w-shaft-foot", [29, 36], { nature: "shaft",
  description: "A square shaft lined with rotten timber, 120 feet deep, from the days when the hill was mined for silver. Iron rungs go down one side.",
  side_a: { direction: "down", label: "an old shaft under a ruined winding house" },
  side_b: { direction: "up", label: "up the shaft to the daylight" } });
at(SHAFT_AT[0], SHAFT_AT[1], { id: "bf-winding-house", type: "fixture", name: "Ruined winding house",
  description: "Four roofless stone walls around a shaft fenced with rotten rails, and spoil heaps grown over with grass. The shepherds keep their sheep away from it.",
  interactions: "A DC 12 Wisdom (Survival) check finds fresh rope marks on the rails, and boot prints going in and none coming out." });

// =====================================================================================
// write
// =====================================================================================
openGround();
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
