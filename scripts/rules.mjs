// Checks the structure a program runs (SPEC.md §10.12 to §10.19, from 0.19) in the example worlds that use it:
// they pass schema/world.schema.json, and the rules the schema cannot check (§15.2, rules 27 to 29): the ids of
// conditions, effects, triggers and targets exist and are of the right type, states fit their object, a `fail` has
// its check, a `target` is in the place, action names are unique. A few documents that must NOT pass keep the schema honest.
// It does not resolve `from` (the example has no template that carries such structure).
import fs from "node:fs";
import YAML from "yaml";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const Ajv2020 = require(require.resolve("ajv/dist/2020.js", { paths: [require.resolve("openworld-validator")] }));
const read = (f) => JSON.parse(fs.readFileSync(new URL(`../${f}`, import.meta.url), "utf8"));
const ajv = new Ajv2020({ strict: false, allErrors: true });
const validate = ajv.compile(read("schema/world.schema.json"));

// the minor version as an integer: "0.19" is 19, "0.20" is 20 (not the number 0.2)
const minor = (v) => Number(String(v).split(".")[1]);
let failed = 0;
const fail = (file, msg) => { console.error(`${file}: ${msg}`); failed++; };

// The test worlds are written as YAML text and parsed, as a world arrives. `good` is a small world that follows
// every rule; a case is that world with one thing changed (`patch`, or `add` for new objects).
const good = YAML.parse(`
- { id: r, type: location }
- { id: s, type: location, parent: r }
- { id: door, type: passage, a: r, b: s, nature: door }
- { id: arch, type: passage, a: r, b: s, nature: opening }
- { id: ogre, type: mob, parent: s, creatures: [{ name: Ogre }], visibility: hidden }
- { id: key, type: loot, parent: r }
- { id: lamp, type: fixture, parent: r, light: { source: lamp, fixed: true } }
- { id: tick, type: event, parent: r, repeat: each, trigger: t }
- { id: snare, type: trap, parent: r, save: { skill: Dexterity, dc: 10 } }
`);
const worldOf = (objects, version = "0.19") => ({ format: "openworld", version, world: { title: "t" }, objects });
const patch = (id, text, version) => worldOf(good.map((g) => (g.id === id ? { ...g, ...YAML.parse(text) } : g)), version);
const add = (text, version) => worldOf([...good, ...YAML.parse(text)], version);

// documents that must not pass the schema
const bad = [
  ["a fail without a check", patch("r", "on: { rest: [{ fail: [{ do: show, text: x }] }] }")],
  ["a reaction with nothing to do", patch("r", "on: { rest: [{ if: { night: true } }] }")],
  ["a key of on that is not a generic action", patch("r", "on: { dance: [{ then: [{ do: show, text: x }] }] }")],
  ["an effect that is not allowed (add)", patch("r", "on: { rest: [{ then: [{ do: add, object: {} }] }] }")],
  ["an effect with a field of another action", patch("r", "on: { rest: [{ then: [{ do: open, loot: x }] }] }")],
  ["a condition with two keys", patch("r", "variants: [{ if: { night: true, known: x }, text: t }]")],
  ["a variant with when instead of if", patch("r", "variants: [{ when: { night: true }, text: t }]")],
  ["on.enter, which no longer exists", patch("r", "on: { enter: [{ then: [{ do: show, text: x }] }] }")],
  ["has_item, which no longer exists", patch("r", "variants: [{ if: { has_item: Lantern }, text: t }]")],
  ["remove with target", patch("r", "on: { rest: [{ then: [{ do: remove, target: x }] }] }")],
  ["a trigger with a key that is not its action's", add("- { id: e1, type: event, when: { do: open, loot: x } }")],
  ["the old is word list", patch("r", "variants: [{ if: { object: x, is: dead }, text: t }]")],
  ["an object condition with no attribute", patch("r", "variants: [{ if: { object: x }, text: t }]")],
  ["an attribute that does not exist", patch("r", "variants: [{ if: { object: x, sleepy: true }, text: t }]")],
  ["alive as a word", patch("r", "variants: [{ if: { object: x, alive: yes-sir }, text: t }]")],
  ["a light with a half that is not a level", patch("r", "light: { day: blazing }")],
  ["an empty light object", patch("r", "light: {}")],
  ["a variant without text", patch("r", "variants: [{ if: { night: true } }]")],
  ["a knows entry with a fact and a clue", add("- { id: n1, type: npc, knows: [{ fact: f, clue: c }] }")],
  ["a trigger that is not an action", add("- { id: e1, type: event, when: { do: teleport } }")],
  ["a fail without a check in an event", add("- { id: e1, type: event, when: { do: enter, place: r }, fail: [{ do: show, text: x }] }")],
  ["a fail without a save in a trap", add("- { id: snare2, type: trap, parent: r, fail: [{ do: show, text: x }] }")],
];
for (const [what, doc] of bad) if (validate(doc)) fail("schema/world.schema.json", `accepts ${what}`);

// the types an id must have, by the key that names it in a condition, an effect or a trigger
const TYPES = {
  passage: ["passage"], loot: ["loot"], has: ["loot"], trap: ["trap"], event: ["event"], document: ["document"], table: ["encounter-table"],
  place: ["location"], first_visit: ["location"], at: ["location"], to: ["location"], clue: ["clue"],
};
const CREATURE_TARGETS = new Set(["kill", "revive", "knock-out", "wake", "capture", "release", "set-attitude"]);
const CONTAINED = ["mob", "loot", "clue", "npc", "trap", "fixture", "event", "encounter-table", "service", "document"];
// the attributes a condition may test, by type of object
const ATTRS = {
  passage: ["closure"], mob: ["alive", "conscious", "captured", "attitude", "defeated"], npc: ["alive", "conscious", "captured", "attitude", "defeated"],
  trap: ["armed"], fixture: ["lit"], loot: ["taken", "lit"], event: ["happened"],
};


// returns { errors, warnings } for the rules of §15.2 (26 to 29) and the warning 11 of §15.3
function checkWorld(world) {
  const errors = [], warnings = [];
  const byId = new Map(world.objects.map((o) => [o.id, o]));
  const err = (o, m) => errors.push(`${o.id}: ${m}`);
  const need = (o, id, types, what) => {
    const t = byId.get(id);
    if (!t) return err(o, `${what} names ${id}, which does not exist`);
    if (!types.includes(t.type)) err(o, `${what} names ${id}, a ${t.type}, where a ${types.join(" or ")} is needed`);
  };
  const within = (id, place) => { for (let o = byId.get(id); o; o = byId.get(o.parent)) if (o.id === place) return true; return false; };
  const isCondition = (c) => c && typeof c === "object" && !("skill" in c);

  // rule 26: nothing of 0.19 under an earlier version
  const uses = (o) => ["on", "variants", "actions", "knows", "may"].some((k) => k in o)
    || ((o.type === "event" || o.type === "trap") && ["when", "if", "check", "then", "fail"].some((k) => typeof o[k] === "object"))
    || [o.side_a, o.side_b].some((s) => s?.variants)
    || (o.type === "location" && typeof o.light === "object")
    || ["discovery", "detect", "disarm", "save", "lock"].some((f) => isCondition(o[f]));
  if (minor(world.version) < 19) {
    for (const o of world.objects) if (uses(o)) err(o, `uses the structure of 0.19 under version ${world.version}`);
    return { errors, warnings };
  }

  const condition = (o, c) => {
    for (const [k, v] of Object.entries(c)) {
      if (k === "all" || k === "any") v.forEach((x) => condition(o, x));
      else if (k === "closure" || k === "attitude" || (k !== "object" && typeof v === "boolean" && "object" in c)) continue;
      else if (k === "not") condition(o, v);
      else if (k === "object") {
        const t = byId.get(v);
        if (!t) err(o, `condition names ${v}, which does not exist`);
        else for (const a of Object.keys(c).filter((k) => k !== "object")) {
          if (!(ATTRS[t.type] ?? []).includes(a)) err(o, `${v} is a ${t.type}, which has no ${a}`);
          if (a === "happened" && (t.repeat ?? "once") !== "once") err(o, `${v} can happen again: it is never "happened"`);
          if (a === "lit" && !t.light) err(o, `${v} gives no light`);
        }
      } else if (TYPES[k]) need(o, v, TYPES[k], `condition ${k}`);
      else if (k === "known" && !byId.has(v)) err(o, `condition names ${v}, which does not exist`);
    }
  };
  const effect = (o, e) => {
    for (const [k, v] of Object.entries(e)) {
      if (["do", "text", "minutes", "side", "attitude", "ext"].includes(k)) continue;
      if (k === "source") {
        need(o, v, ["fixture", "loot"], "effect source");
        const src = byId.get(v);
        if (src && ["fixture", "loot"].includes(src.type) && !src.light) err(o, `effect source ${v} gives no light`);
      }
      else if (k === "target") {
        const types = CREATURE_TARGETS.has(e.do) ? ["mob", "npc"] : e.do === "see" ? ["clue", "location"] : ["loot", "clue", "document", "fixture", "trap", "passage", "mob", "npc", "service", "event"];
        need(o, v, types, `effect ${e.do}`);
        const t = byId.get(v);
        if (e.do === "find" && t && t.type !== "passage" && t.type !== "trap" && t.visibility !== "hidden") err(o, `effect find names ${v}, which is not hidden`);
      }
      else if (k === "object") need(o, v, e.do === "remove" ? ["mob", "npc", "loot"] : CONTAINED, `effect ${e.do}`);
      else if (k === "parent") need(o, v, ["location", "passage", "npc", "fixture", "loot", "event", "mob"], "effect place");
      else if (TYPES[k]) need(o, v, TYPES[k], `effect ${k}`);
    }
    // warning 11: an effect that can never apply
    const t = byId.get(e.passage ?? e.source);
    if ((e.do === "lock" || e.do === "close") && t?.nature === "opening") warnings.push(`${o.id}: ${e.do} of ${t.id}, an opening, can never apply`);
    if ((e.do === "light" || e.do === "put-out") && t?.light?.fixed) warnings.push(`${o.id}: ${e.do} of ${t.id}, a fixed source, can never apply`);
  };
  const reaction = (o, r, where) => {
    if (r.if) condition(o, r.if);
    for (const e of [...(r.then ?? []), ...(r.fail ?? [])]) effect(o, e);
    if (isCondition(r.check)) condition(o, r.check);
    if (r.fail && !r.check && !(o.type === "trap" && o.save)) err(o, `${where}: a fail without a check`);
  };
  const names = (o, list, what) => {
    const seen = new Set();
    for (const a of list ?? []) { if (seen.has(a.name)) err(o, `two ${what} named ${a.name}`); seen.add(a.name); }
  };

  for (const o of world.objects) {
    for (const f of ["discovery", "detect", "disarm", "save", "lock"]) if (isCondition(o[f])) condition(o, o[f]);
    for (const v of o.variants ?? []) condition(o, v.if);
    for (const s of [o.side_a, o.side_b]) for (const v of s?.variants ?? []) condition(o, v.if);
    if (o.when && typeof o.when === "object") { // the `when` of an encounter table is a text
      for (const [k, v] of Object.entries(o.when)) {
        if (TYPES[k]) need(o, v, TYPES[k], `trigger ${k}`);
        else if (!["do", "after", "attitude", "side"].includes(k) && !byId.has(v)) err(o, `trigger names ${v}, which does not exist`);
      }
    }
    if (o.type === "event" || o.type === "trap") reaction(o, o, "reaction");
    for (const [key, list] of Object.entries(o.on ?? {})) {
      for (const r of list) {
        reaction(o, r, `on.${key}`);
        if (r.target) {
          const t = byId.get(r.target);
          if (key === "rest") err(o, "on.rest has no target");
          else if (!t) err(o, `target ${r.target} does not exist`);
          else if (!(within(r.target, o.id) || (t.type === "passage" && (t.a === o.id || t.b === o.id)))) err(o, `target ${r.target} is not in the place`);
        }
      }
    }
    for (const a of [...(o.actions ?? []), ...(o.may ?? [])]) reaction(o, a, `action ${a.name}`);
    names(o, o.actions, "actions"); names(o, o.may, "may actions");
    for (const k of o.knows ?? []) { if (k.clue) need(o, k.clue, ["clue"], "knows"); if (k.if) condition(o, k.if); }
  }
  return { errors, warnings };
}

// documents that break rules 26 to 29, and must be reported: each is the good world with one thing wrong
const wrongs = [
  ["rule 26: a light by day and night under 0.18", patch("r", "light: { night: dim }", "0.18")],
  ["rule 26: variants under 0.18", patch("r", "variants: [{ if: { night: true }, text: t }]", "0.18")],
  ["rule 26: a condition as a check under 0.18", patch("door", "lock: { has: key }", "0.18")],
  ["rule 27: an id that does not exist", patch("r", "on: { rest: [{ then: [{ do: unlock, passage: nowhere }] }] }")],
  ["rule 27: an id of the wrong type", patch("r", "on: { rest: [{ then: [{ do: unlock, passage: key }] }] }")],
  ["rule 27: a source that does not exist", patch("r", "on: { rest: [{ then: [{ do: light, source: nowhere }] }] }")],
  ["rule 27: has names something that is not loot", patch("r", "variants: [{ if: { has: ogre }, text: t }]")],
  ["rule 27: find of something not hidden", patch("r", "on: { search: [{ then: [{ do: find, target: key }] }] }")],
  ["rule 27: remove of a fixture", patch("r", "on: { rest: [{ then: [{ do: remove, object: lamp }] }] }")],
  ["rule 28: lit of something that gives no light", patch("r", "variants: [{ if: { object: key, lit: true }, text: t }]")],
  ["rule 28: an attribute that does not fit", patch("r", "variants: [{ if: { object: door, alive: true }, text: t }]")],
  ["rule 28: happened of an event that repeats", patch("r", "variants: [{ if: { object: tick, happened: true }, text: t }]")],
  ["rule 29: a target outside the place", patch("s", "on: { search: [{ target: key, then: [{ do: show, text: x }] }] }")],
  ["rule 29: a target of rest", patch("r", "on: { rest: [{ target: key, then: [{ do: show, text: x }] }] }")],
  ["rule 29: two actions of one name", patch("lamp", "actions: [{ name: a, then: [{ do: show, text: x }] }, { name: a, then: [{ do: show, text: x }] }]")],
];
for (const [what, w] of wrongs) {
  if (!validate(w)) { fail("scripts/rules.mjs", `the test "${what}" is not valid by the schema, so it tests nothing: ${validate.errors[0]?.message}`); continue; }
  if (!checkWorld(w).errors.length) fail("scripts/rules.mjs", `does not report ${what}`);
}
// an effect whose source is missing is reported once: no "gives no light" besides it
const missing = checkWorld(patch("r", "on: { rest: [{ then: [{ do: light, source: nowhere }] }] }")).errors;
if (missing.length !== 1) fail("scripts/rules.mjs", `reports ${missing.length} errors for a source that does not exist, not one`);
// a source of the wrong type is reported once, by the type, and not also for its light
const wrongType = checkWorld(patch("r", "on: { rest: [{ then: [{ do: light, source: ogre }] }] }")).errors;
if (wrongType.length !== 1) fail("scripts/rules.mjs", `reports ${wrongType.length} errors for a source of the wrong type, not one`);
// warning 11
const w11 = checkWorld(patch("r", "on: { rest: [{ then: [{ do: lock, passage: arch }, { do: put-out, source: lamp }] }] }"));
if (w11.warnings.length !== 2) fail("scripts/rules.mjs", "does not warn of an effect that can never apply (warning 11)");
if (checkWorld(worldOf(good)).errors.length) fail("scripts/rules.mjs", "reports an error in the good world used by the tests");

const dir = new URL("../examples/", import.meta.url);
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".owf"))) {
  const world = read(`examples/${f}`);
  const file = `examples/${f}`;
  if (minor(world.version) >= 19 && !validate(world)) { fail(file, validate.errors.map((e) => `${e.instancePath} ${e.message}`).join("; ")); continue; }
  const { errors, warnings } = checkWorld(world);
  for (const e of errors) fail(file, e);
  for (const w of warnings) console.warn(`${file}: warning ${w}`);
}
if (!failed) console.log("structure of 0.19 ok in the examples, and the tests of rules 26 to 29 pass");
process.exit(failed ? 1 : 0);
