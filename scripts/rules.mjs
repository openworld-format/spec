// Checks the structure a program runs (SPEC.md §10.12 to §10.19, from 0.19) in the example worlds that use it:
// they pass schema/world.schema.json, and the rules the schema cannot check (§15.2, rules 27 to 29): the ids of
// conditions, effects, triggers and targets exist and are of the right type, states fit their object, a `fail` has
// its check, a `target` is in the place, action names are unique. A few documents that must NOT pass keep the schema honest.
// It does not resolve `from` (the example has no template that carries such structure).
import fs from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const Ajv2020 = require(require.resolve("ajv/dist/2020.js", { paths: [require.resolve("openworld-validator")] }));
const read = (f) => JSON.parse(fs.readFileSync(new URL(`../${f}`, import.meta.url), "utf8"));
const ajv = new Ajv2020({ strict: false, allErrors: true });
const validate = ajv.compile(read("schema/world.schema.json"));

let failed = 0;
const fail = (file, msg) => { console.error(`${file}: ${msg}`); failed++; };

// documents that must not pass
const wrap = (...objects) => ({ format: "openworld", version: "0.19", world: { title: "t" }, objects });
const room = { id: "r", type: "location" };
const bad = [
  ["a fail without a check", wrap({ ...room, on: { rest: [{ fail: [{ do: "show", text: "x" }] }] } })],
  ["a reaction with nothing to do", wrap({ ...room, on: { rest: [{ if: { night: true } }] } })],
  ["a key of on that is not a generic action", wrap({ ...room, on: { dance: [{ then: [{ do: "show", text: "x" }] }] } })],
  ["an effect that is not allowed (add)", wrap({ ...room, on: { rest: [{ then: [{ do: "add", object: {} }] }] } })],
  ["an effect with a field of another action", wrap({ ...room, on: { rest: [{ then: [{ do: "open", loot: "x" }] }] } })],
  ["a condition with two keys", wrap({ ...room, variants: [{ when: { night: true, known: "x" }, text: "t" }] })],
  ["a state that does not exist", wrap({ ...room, variants: [{ when: { object: "x", is: "sleepy" }, text: "t" }] })],
  ["a variant without text", wrap({ ...room, variants: [{ when: { night: true } }] })],
  ["a knows entry with a fact and a clue", wrap({ id: "n", type: "npc", knows: [{ fact: "f", clue: "c" }] })],
  ["a trigger that is not an action", wrap({ id: "e", type: "event", when: { do: "teleport" } })],
];
for (const [what, doc] of bad) if (validate(doc)) fail("schema/world.schema.json", `accepts ${what}`);

// the types an id must have, by the key that names it in a condition, an effect or a trigger
const TYPES = {
  passage: ["passage"], loot: ["loot"], trap: ["trap"], event: ["event"], document: ["document"], table: ["encounter-table"],
  place: ["location"], first_visit: ["location"], at: ["location"], to: ["location"], clue: ["clue"],
};
const CREATURE_TARGETS = new Set(["kill", "revive", "knock-out", "wake", "capture", "release", "remove", "set-attitude"]);
const STATES = {
  passage: ["open", "closed", "locked", "barred"],
  mob: ["alive", "dead", "conscious", "unconscious", "captured", "defeated", "hostile", "wary", "neutral", "friendly", "allied"],
  trap: ["armed", "disarmed"], fixture: ["lit", "unlit"], loot: ["taken", "lit", "unlit"], event: ["happened"],
};
STATES.npc = STATES.mob;

function checkWorld(file, world) {
  const byId = new Map(world.objects.map((o) => [o.id, o]));
  const err = (o, m) => fail(file, `${o.id}: ${m}`);
  const need = (o, id, types, what) => {
    const t = byId.get(id);
    if (!t) return err(o, `${what} names ${id}, which does not exist`);
    if (!types.includes(t.type)) err(o, `${what} names ${id}, a ${t.type}, where a ${types.join(" or ")} is needed`);
  };
  const within = (id, place) => { for (let o = byId.get(id); o; o = byId.get(o.parent)) if (o.id === place) return true; return false; };

  const condition = (o, c) => {
    for (const [k, v] of Object.entries(c)) {
      if (k === "all" || k === "any") v.forEach((x) => condition(o, x));
      else if (k === "not") condition(o, v);
      else if (k === "object") {
        const t = byId.get(v);
        if (!t) err(o, `condition names ${v}, which does not exist`);
        else for (const s of [].concat(c.is)) {
          if (!(STATES[t.type] ?? []).includes(s)) err(o, `${v} is a ${t.type}, which is never ${s}`);
          if (s === "happened" && (t.repeat ?? "once") !== "once") err(o, `${v} can happen again: it is never "happened"`);
          if ((s === "lit" || s === "unlit") && !t.light) err(o, `${v} gives no light`);
        }
      } else if (TYPES[k]) need(o, v, TYPES[k], `condition ${k}`);
      else if (k === "known" && !byId.has(v)) err(o, `condition names ${v}, which does not exist`);
    }
  };
  const effect = (o, e) => {
    for (const [k, v] of Object.entries(e)) {
      if (k === "do" || k === "text" || k === "minutes" || k === "side" || k === "attitude" || k === "ext") continue;
      if (k === "source") { need(o, v, ["fixture", "loot"], "effect source"); if (!byId.get(v)?.light) err(o, `effect source ${v} gives no light`); }
      else if (k === "target") need(o, v, CREATURE_TARGETS.has(e.do) ? ["mob", "npc"] : e.do === "see" ? ["clue", "location"] : ["mob", "npc", "loot", "clue", "document", "fixture", "trap", "passage", "event"], `effect ${e.do}`);
      else if (k === "object") need(o, v, ["mob", "npc"], "effect place");
      else if (k === "parent") need(o, v, ["location", "passage", "npc", "fixture", "loot", "event"], "effect place");
      else if (TYPES[k]) need(o, v, TYPES[k], `effect ${k}`);
    }
  };
  const reaction = (o, r, where) => {
    if (r.if) condition(o, r.if);
    for (const e of [...(r.then ?? []), ...(r.fail ?? [])]) effect(o, e);
    if (r.check && typeof r.check === "object" && !("skill" in r.check)) condition(o, r.check);
    if (r.fail && !r.check && !(o.type === "trap" && o.save)) err(o, `${where}: a fail without a check`);
  };
  const names = (o, list, what) => {
    const seen = new Set();
    for (const a of list ?? []) { if (seen.has(a.name)) err(o, `two ${what} named ${a.name}`); seen.add(a.name); }
  };

  for (const o of world.objects) {
    for (const f of ["discovery", "detect", "disarm", "save", "lock"]) if (o[f] && typeof o[f] === "object" && !("skill" in o[f])) condition(o, o[f]);
    for (const v of o.variants ?? []) condition(o, v.when);
    for (const s of [o.side_a, o.side_b]) for (const v of s?.variants ?? []) condition(o, v.when);
    if (o.when && typeof o.when === "object") { // the `when` of an encounter table is a text
      for (const [k, v] of Object.entries(o.when)) { if (TYPES[k]) need(o, v, TYPES[k], `trigger ${k}`); else if (!["do", "after", "attitude"].includes(k)) if (!byId.has(v)) err(o, `trigger names ${v}, which does not exist`); }
    }
    if (o.type === "event" || o.type === "trap") reaction(o, o, "reaction");
    for (const [key, list] of Object.entries(o.on ?? {})) {
      for (const r of list) {
        reaction(o, r, `on.${key}`);
        if (r.target) {
          const t = byId.get(r.target);
          if (key === "enter" || key === "rest") err(o, `on.${key} has no target`);
          else if (!t) err(o, `target ${r.target} does not exist`);
          else if (!(within(r.target, o.id) || (t.type === "passage" && (t.a === o.id || t.b === o.id)))) err(o, `target ${r.target} is not in the place`);
        }
      }
    }
    for (const a of [...(o.actions ?? []), ...(o.may ?? [])]) reaction(o, a, `action ${a.name}`);
    names(o, o.actions, "actions"); names(o, o.may, "may actions");
    for (const k of o.knows ?? []) { if (k.clue) need(o, k.clue, ["clue"], "knows"); if (k.if) condition(o, k.if); }
  }
}

const dir = new URL("../examples/", import.meta.url);
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".owf"))) {
  const world = read(`examples/${f}`);
  if (Number(world.version) < 0.19) continue; // the structure is from 0.19
  const file = `examples/${f}`;
  if (!validate(world)) { fail(file, validate.errors.map((e) => `${e.instancePath} ${e.message}`).join("; ")); continue; }
  checkWorld(file, world);
}
if (!failed) console.log("structure of 0.19 ok in the examples that use it");
process.exit(failed ? 1 : 0);
