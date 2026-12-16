// The Bracken Vale, grown rather than drawn: a hex map of half-mile hexes from a seed.
//
//   height and wetness come from smooth noise, with the land rising toward the edges of the map,
//   so the vale is a green bowl whose rim breaks up into hills, mountains and old forest;
//   the river runs downhill from the northern hills to the southern edge;
//   the road is routed, west edge -> village -> east edge, along the cheapest ground, so it winds
//   round hills and woods and crosses the river once;
//   the ground is then cut into named parts of very different sizes, each of one kind of ground.
//
// Pure: no files. generateVale(seed, options) -> { W, H, cells, river, road, village, caves, parts }
// Rows are pointy-top hex rows, odd rows shifted half a hex right (SPEC Appendix B).

const K = (x, y) => `${x},${y}`;
const XY = (k) => k.split(",").map(Number);
// hex neighbours on rows where odd rows are shifted right
const HEX_N = { even: [[0, -1], [1, 0], [0, 1], [-1, 1], [-1, 0], [-1, -1]], odd: [[1, -1], [1, 0], [1, 1], [0, 1], [-1, 0], [0, -1]] };
export const neighbours = (x, y) => HEX_N[Math.abs(y) % 2 ? "odd" : "even"].map(([dx, dy]) => [x + dx, y + dy]);
// centre of a hex, in hex widths, for distances and drawing
export const centre = (x, y) => [x + 0.5 + (y % 2 ? 0.5 : 0), y * Math.sqrt(3) / 2 + 0.577];

function rng(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

// value noise on a lattice, smoothed, in octaves
function noise2(rand) {
  const P = 64, table = Array.from({ length: P * P }, rand);
  const at = (i, j) => table[((j % P + P) % P) * P + ((i % P + P) % P)];
  const fade = (t) => t * t * (3 - 2 * t);
  const one = (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), u = fade(x - i), v = fade(y - j);
    const a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  return (x, y, octaves = 4) => {
    let sum = 0, amp = 1, f = 1, norm = 0;
    for (let o = 0; o < octaves; o++) { sum += one(x * f, y * f) * amp; norm += amp; amp /= 2; f *= 2; }
    return sum / norm;
  };
}

export const DEFAULTS = {
  W: 28, H: 20,
  rim: 0.62, // how strongly the land rises toward the edges
  wet: 0.5, // overall wetness: more forest and marsh
  roughness: 0.11, // the scale of the noise: higher, smaller features
  winding: 1.6, // how much the road wanders from the straightest way
};

export function generateVale(seed, opts = {}) {
  const o = { ...DEFAULTS, ...opts };
  const { W, H } = o;
  const rand = rng(seed * 7919 + 17);
  const hN = noise2(rand), mN = noise2(rand), wN = noise2(rand);
  const inside = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
  const cells = new Map();
  const [cxMid, cyMid] = centre(W / 2, H / 2);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const [cx, cy] = centre(x, y);
    // the rim: 0 in the middle of the vale, 1 at the edges, a little uneven
    const dx = (cx - cxMid) / (W / 2), dy = (cy - cyMid) / (H * 0.433);
    const rim = Math.min(1, Math.hypot(dx * 0.9, dy * 1.1) + (wN(cx * 0.3, cy * 0.3, 2) - 0.5) * 0.35);
    const h = hN(cx * o.roughness, cy * o.roughness) * (1 - o.rim) + rim ** 2 * o.rim;
    const m = mN(cx * o.roughness * 1.3 + 40, cy * o.roughness * 1.3 + 40) + (o.wet - 0.5) * 0.4;
    cells.set(K(x, y), { x, y, h, m, rim });
  }
  const C = (x, y) => cells.get(K(x, y));

  // ---------- the river: from the northern hills down to the southern edge ----------
  const river = [];
  {
    const starts = [...cells.values()].filter((c) => c.y === 0 && c.x > W * 0.35 && c.x < W * 0.7).sort((a, b) => b.h - a.h);
    let cur = starts[Math.floor(rand() * Math.min(3, starts.length))];
    const seen = new Set();
    while (cur) {
      river.push(K(cur.x, cur.y));
      seen.add(K(cur.x, cur.y));
      if (cur.y === H - 1) break;
      // downhill, but always on toward the south, and not too far from the middle
      const next = neighbours(cur.x, cur.y).filter(([x, y]) => inside(x, y) && y >= cur.y && !seen.has(K(x, y)))
        .map(([x, y]) => C(x, y))
        .map((c) => [c, c.h + (c.y > cur.y ? -0.04 : 0.02) + Math.abs(c.x - W / 2) * 0.006 + rand() * 0.05])
        .sort((a, b) => a[1] - b[1]);
      cur = next[0]?.[0];
    }
  }
  const isRiver = new Set(river);

  // ---------- kinds of ground ----------
  const all = [...cells.values()];
  const q = (arr, f) => { const s = arr.slice().sort((a, b) => a - b); return s[Math.floor(f * (s.length - 1))]; };
  const hs = all.map((c) => c.h), ms = all.map((c) => c.m);
  const H_MOUNT = q(hs, 0.9), H_PEAK = q(hs, 0.965), H_HILL = q(hs, 0.74);
  const M_FOREST = q(ms, 0.68), M_DEEP = q(ms, 0.9), M_HEATH = q(ms, 0.38);
  const riverDist = new Map();
  {
    const queue = river.map((k) => [k, 0]);
    for (const [k] of queue) riverDist.set(k, 0);
    while (queue.length) {
      const [k, d] = queue.shift();
      for (const [x, y] of neighbours(...XY(k))) if (inside(x, y) && !riverDist.has(K(x, y))) { riverDist.set(K(x, y), d + 1); queue.push([K(x, y), d + 1]); }
    }
  }
  for (const c of all) {
    const k = K(c.x, c.y), rd = riverDist.get(k);
    if (c.h >= H_PEAK) { c.ground = "mountains"; c.terrain = "impassable"; }
    else if (c.h >= H_MOUNT) { c.ground = "mountains"; c.terrain = "difficult"; }
    else if (c.m >= M_DEEP && c.rim > 0.45) { c.ground = "forest"; c.terrain = "impassable"; c.deep = true; }
    else if (c.m + c.rim * 0.12 >= M_FOREST + 0.06) { c.ground = "forest"; c.terrain = "difficult"; }
    else if (c.h >= H_HILL) { c.ground = "hills"; }
    else if (rd <= 1 && c.m >= q(ms, 0.5) && c.h < q(hs, 0.4)) { c.ground = "marsh"; c.terrain = "difficult"; }
    else if (c.m >= M_HEATH) { c.ground = "heath"; c.terrain = "difficult"; }
    else c.ground = "grassland";
    if (isRiver.has(k)) c.water = "shallow-water";
  }
  // the river keeps its banks crossable
  for (const k of river) { const c = cells.get(k); if (c.terrain === "impassable") c.terrain = "difficult"; }

  // ---------- the village: on the river's west bank, near the middle ----------
  const mid = river.slice(Math.floor(river.length * 0.3), Math.ceil(river.length * 0.7));
  let village = null, best = Infinity;
  for (const k of mid) {
    const [rx, ry] = XY(k);
    for (const [x, y] of neighbours(rx, ry)) {
      if (!inside(x, y) || isRiver.has(K(x, y)) || x >= rx) continue;
      const c = C(x, y);
      if (c.terrain === "impassable" || c.ground === "mountains") continue;
      const score = c.h + Math.abs(y - H / 2) * 0.02 + rand() * 0.02;
      if (score < best) { best = score; village = K(x, y); }
    }
  }
  // a village placed by hand (after the search, so that the rest of the vale stays as the seed made it)
  if (o.village) village = o.village;
  // fields round the village
  for (const c of all) {
    const k = K(c.x, c.y);
    if (k === village || isRiver.has(k) || c.terrain === "impassable") continue;
    const [vx, vy] = centre(...XY(village)), [cx, cy] = centre(c.x, c.y);
    const d = Math.hypot(cx - vx, cy - vy);
    // the village has cleared the woods and the bracken around it for its fields
    if (d < 2.6 && ["grassland", "heath", "forest", "scrub"].includes(c.ground) && !c.deep) { c.ground = "farmland"; delete c.terrain; }
  }
  const vc = cells.get(village);
  vc.ground = "farmland"; delete vc.terrain;

  // ---------- the road: west edge -> village -> east edge, the cheapest way ----------
  const COST = { grassland: 1, farmland: 1, heath: 2.2, hills: 3.2, marsh: 5, forest: 3.5, mountains: 14 };
  // the road's own whims: smooth, so it bends in long curves rather than zigzags
  const jitter = new Map(all.map((c) => { const [cx, cy] = centre(c.x, c.y); return [K(c.x, c.y), Math.max(0.25, 1 + (wN(cx * 0.22 + 9, cy * 0.22 + 9, 2) - 0.5) * o.winding * 2)]; }));
  const cost = (k) => {
    const c = cells.get(k);
    if (c.terrain === "impassable") return Infinity;
    return COST[c.ground] * jitter.get(k) + (isRiver.has(k) ? 8 : 0);
  };
  function path(from, goalFn) {
    const dist = new Map([[from, 0]]), prev = new Map(), open = [[0, from]], done = new Set();
    while (open.length) {
      open.sort((a, b) => a[0] - b[0]);
      const [d, k] = open.shift();
      if (done.has(k)) continue;
      done.add(k);
      if (goalFn(k)) { const out = [k]; for (let p = prev.get(k); p; p = prev.get(p)) out.unshift(p); return out; }
      for (const [x, y] of neighbours(...XY(k))) {
        const n = K(x, y);
        if (!inside(x, y) || done.has(n)) continue;
        // climbing or dropping costs: the road keeps to the level, and so bends round the hills
        const nd = d + cost(n) + Math.abs(cells.get(n).h - cells.get(k).h) * 40;
        if (nd < (dist.get(n) ?? Infinity)) { dist.set(n, nd); prev.set(n, k); open.push([nd, n]); }
      }
    }
    return null;
  }
  // the road enters on the west edge and leaves on the east, each at its cheapest crossing of the rim
  const edgeStart = (x) => [...Array(H).keys()].filter((y) => y > 2 && y < H - 3).map((y) => K(x, y))
    .filter((k) => cost(k) < 6).sort((a, b) => cost(a) - cost(b) + Math.abs(XY(a)[1] - H / 2) * 0.15 - Math.abs(XY(b)[1] - H / 2) * 0.15)[0];
  // through a waypoint or two on each side, off the straight line, so it wanders as old roads do
  const waypoint = (fx) => {
    const x = Math.round(W * fx), off = (rand() < 0.5 ? -1 : 1) * (2 + Math.floor(rand() * 4));
    const y = Math.max(3, Math.min(H - 4, Math.round(XY(village)[1] + off)));
    // the passable cell nearest to (x, y)
    return all.filter((c) => cost(K(c.x, c.y)) < 6 && !isRiver.has(K(c.x, c.y)))
      .sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
  };
  const via = (from, stops, goalFn) => {
    let out = [from];
    for (const s of stops) { const leg = s ? path(out.at(-1), (k) => k === K(s.x, s.y)) : null; if (leg) out.push(...leg.slice(1)); }
    const last = path(out.at(-1), goalFn);
    if (last) out.push(...last.slice(1));
    // a road that comes back on itself drops the loop
    const seen = new Map();
    for (let i = 0; i < out.length; i++) {
      if (seen.has(out[i])) { out.splice(seen.get(out[i]) + 1, i - seen.get(out[i])); i = seen.get(out[i]); }
      seen.set(out[i], i);
    }
    return out;
  };
  const vx = XY(village)[0];
  const west = via(edgeStart(0) ?? K(0, Math.floor(H / 2)), vx > W * 0.4 ? [waypoint(0.18)] : [], (k) => k === village);
  const east = via(village, [waypoint(Math.min(0.85, vx / W + 0.3))], (k) => XY(k)[0] === W - 1);
  const road = [...west, ...east.slice(1)];
  const onRoad = new Set(road);
  const bridge = road.find((k) => isRiver.has(k)) || null;

  // ---------- the caves: a foot of the hills in the north-east ----------
  let caves = null, cbest = Infinity;
  for (const c of all) {
    const k = K(c.x, c.y);
    if (c.x < W * 0.55 || c.y > H * 0.5 || onRoad.has(k) || isRiver.has(k) || k === village || c.terrain === "impassable") continue;
    if (!["hills", "mountains", "heath", "forest"].includes(c.ground)) continue;
    const rough = neighbours(c.x, c.y).filter(([x, y]) => inside(x, y) && ["mountains", "hills"].includes(C(x, y).ground)).length;
    const score = -rough + Math.abs(c.x - W * 0.78) * 0.2 + Math.abs(c.y - H * 0.25) * 0.2 + rand() * 0.5;
    if (score < cbest) { cbest = score; caves = k; }
  }

  // ---------- parts: each one kind of ground, of very different sizes ----------
  const owner = new Map(), parts = [];
  const taken = (k) => owner.has(k) || onRoad.has(k) || k === village || k === caves;
  // a size from 2 to 16, mostly small or middling, some large
  const sizeOf = (ground, deep) => {
    const r = rand();
    if (deep || ground === "mountains") return 8 + Math.floor(r * 8);
    return r < 0.2 ? 3 + Math.floor(rand() * 2) : r < 0.65 ? 5 + Math.floor(rand() * 5) : 10 + Math.floor(rand() * 6);
  };
  const order = all.map((c) => K(c.x, c.y)).sort(() => rand() - 0.5);
  const same = (a, b) => { const A = cells.get(a), B = cells.get(b); return A.ground === B.ground && !!A.deep === !!B.deep && (A.terrain === "impassable") === (B.terrain === "impassable"); };
  for (const start of order) {
    if (taken(start)) continue;
    const c0 = cells.get(start);
    const target = sizeOf(c0.ground, c0.deep || c0.terrain === "impassable");
    const part = { id: parts.length, ground: c0.ground, impassable: c0.terrain === "impassable", cells: [start] };
    owner.set(start, part.id);
    while (part.cells.length < target) {
      const front = [];
      for (const k of part.cells) for (const [x, y] of neighbours(...XY(k))) {
        const n = K(x, y);
        if (inside(x, y) && !taken(n) && same(n, start) && !front.includes(n)) front.push(n);
      }
      if (!front.length) break;
      // compact: prefer the cell touching most of the part
      const touch = (n) => neighbours(...XY(n)).filter(([x, y]) => owner.get(K(x, y)) === part.id).length;
      front.sort((a, b) => touch(b) - touch(a) || rand() - 0.5);
      owner.set(front[0], part.id);
      part.cells.push(front[0]);
    }
    parts.push(part);
  }
  // a single hex joins a neighbouring part, of the same kind if there is one, else taking that
  // part's kind of ground: no part is smaller than 2 hexes
  for (const p of parts) {
    if (p.cells.length > 1) continue;
    const [k] = p.cells;
    const ns = neighbours(...XY(k)).map(([x, y]) => owner.get(K(x, y))).filter((id) => id !== undefined && id !== p.id && parts[id].cells.length && parts[id].cells.length < 15);
    if (!ns.length) continue;
    const pick = ns.find((id) => same(parts[id].cells[0], k)) ?? ns.find((id) => !parts[id].impassable) ?? ns[0];
    const into = parts[pick], from = cells.get(into.cells[0]), c = cells.get(k);
    c.ground = from.ground; c.deep = from.deep;
    if (from.terrain) c.terrain = from.terrain; else delete c.terrain;
    into.cells.push(k);
    owner.set(k, pick);
    p.cells = [];
  }
  const kept = parts.filter((p) => p.cells.length);

  // the road in sections of 2 to 4 hexes, split at the village
  const sections = [];
  for (const leg of [west.slice(0, -1), east.slice(1)]) {
    let i = 0;
    while (i < leg.length) {
      const n = Math.min(leg.length - i, 2 + Math.floor(rand() * 3));
      const rest = leg.length - i - n;
      const take = rest === 1 ? n + 1 : n;
      sections.push(leg.slice(i, i + take));
      i += take;
    }
  }

  return { seed, W, H, cells, river, road, bridge, village, caves, parts: kept, owner, sections };
}
