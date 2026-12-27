// Checks the play files of examples/ (*.play.json): they pass schema/play.schema.json, name the world
// they were written for (title, version, sha256 of its .owf file), and refer only to ids that exist
// in that world or that the log itself creates. `--write` rewrites the sha256 and version of each file
// after the example world was rebuilt (npm run example).
import fs from "node:fs";
import crypto from "node:crypto";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
// ajv comes with openworld-validator, which the spec's check already needs
const Ajv2020 = require(require.resolve("ajv/dist/2020.js", { paths: [require.resolve("openworld-validator")] }));
const read = (f) => JSON.parse(fs.readFileSync(new URL(`../${f}`, import.meta.url), "utf8"));
const ajv = new Ajv2020({ strict: false, allErrors: true });
ajv.addSchema(read("schema/world.schema.json"), "world.schema.json");
const validate = ajv.compile(read("schema/play.schema.json"));

// fields of an action that name an id of the world, by action
const WORLD_IDS = {
  form: ["place"], go: ["to"], "split-group": ["group"], place: ["object", "parent"], remove: ["object"],
  open: ["passage"], close: ["passage"], lock: ["passage"], unlock: ["passage"], light: ["source"], "put-out": ["source"],
  take: ["loot"], trigger: ["trap"], arm: ["trap"], disarm: ["trap"], happen: ["event"], encounter: ["table", "parent"],
  kill: ["target"], revive: ["target"], "knock-out": ["target"], wake: ["target"], capture: ["target"], release: ["target"], "set-attitude": ["target"],
  find: ["target"], see: ["target"], give: ["document"], forget: ["target"],
};

const write = process.argv.includes("--write");
let failed = 0;
const fail = (file, msg) => { console.error(`${file}: ${msg}`); failed++; };

// a few documents that must NOT pass, so that the schema cannot quietly accept anything
const bad = [
  ["an action that does not exist", { do: "teleport", party: "p" }],
  ["go with travel and minutes", { do: "go", party: "p", to: "x", minutes: 5, travel: { pace: { size: 24, unit: "mi" }, day: 8 } }],
  ["an action without its party", { do: "open", passage: "x" }],
  ["forget without its target", { do: "forget", party: "p" }],
  ["add-character with a badly named ext namespace", { do: "add-character", character: "c", name: "C", ext: { "My Host": {} } }],
  ["a cause without its by", { do: "open", party: "p", passage: "x", cause: { chain: "c1" } }],
  ["a cause with a chain that is not an id", { do: "open", party: "p", passage: "x", cause: { chain: "Chain 1", by: "event:alarm" } }],
  ["an unknown attitude", { do: "set-attitude", party: "p", target: "x", attitude: "cross" }],
];
const base = { format: "openworld-play", play: "0.4", world: { title: "t", version: "0.17", sha256: "0".repeat(64) } };
for (const [what, action] of bad) if (validate({ ...base, log: [action] })) fail("schema/play.schema.json", `accepts ${what}`);
if (!validate({ ...base, log: [] })) fail("schema/play.schema.json", "refuses an empty log");

const dir = new URL("../examples/", import.meta.url);
const files = fs.readdirSync(dir).filter((f) => f.endsWith(".play.json"));
for (const f of files) {
  const file = `examples/${f}`;
  const owfName = f.replace(/\.play\.json$/, ".owf");
  const bytes = fs.readFileSync(new URL(owfName, dir));
  const world = JSON.parse(bytes);
  const play = read(file);
  const sha = crypto.createHash("sha256").update(bytes).digest("hex");
  if (write) { // only the "world" line changes, so the file keeps its layout
    const ref = `{ "title": ${JSON.stringify(world.world.title)}, "version": ${JSON.stringify(world.version)}, "sha256": "${sha}" }`;
    fs.writeFileSync(new URL(f, dir), fs.readFileSync(new URL(f, dir), "utf8").replace(/^(\s*"world": )\{.*\}/m, `$1${ref}`));
    Object.assign(play, JSON.parse(fs.readFileSync(new URL(f, dir), "utf8")));
  }
  if (!validate(play)) { fail(file, validate.errors.map((e) => `${e.instancePath} ${e.message}`).join("; ")); continue; }
  if (play.world.sha256 !== sha) fail(file, `sha256 is not that of ${owfName} (rewrite it with: node scripts/play.mjs --write)`);
  if (play.world.title !== world.world.title || play.world.version !== world.version) fail(file, `world says ${play.world.title} ${play.world.version}, ${owfName} is ${world.world.title} ${world.version}`);
  const known = new Set(world.objects.map((o) => o.id));
  const made = new Set(); // ids the log creates: a split group, an added object, an instance from an encounter
  const parties = new Set(), characters = new Set((play.characters ?? []).map((c) => c.id));
  play.log.forEach((a, i) => {
    const at = `log[${i}] (${a.do})`;
    for (const k of WORLD_IDS[a.do] ?? []) if (a[k] !== undefined && !known.has(a[k]) && !made.has(a[k])) fail(file, `${at}: ${k} "${a[k]}" is not in the world`);
    if (a.do === "split-group") made.add(a.new);
    if (a.do === "add") made.add(a.object.id);
    if (a.do === "encounter" && a.add) made.add(a.add);
    if (a.do === "add-character") { characters.add(a.character); if (a.party !== undefined && !parties.has(a.party)) fail(file, `${at}: party "${a.party}" is not formed`); }
    if (a.do === "remove-character") characters.delete(a.character);
    if (a.do === "form") { parties.add(a.party); for (const c of a.characters) if (!characters.has(c)) fail(file, `${at}: character "${c}" is not known`); }
    else if (a.do === "split") { for (const c of a.characters) if (!characters.has(c)) fail(file, `${at}: character "${c}" is not known`); if (!parties.has(a.party)) fail(file, `${at}: party "${a.party}" is not formed`); parties.add(a.new); }
    else if (a.party !== undefined && !["add-character", "remove-character", "set-characteristics"].includes(a.do) && !parties.has(a.party)) fail(file, `${at}: party "${a.party}" is not formed`);
  });
  if (!failed) console.log(`${file}: ${play.log.length} actions on ${world.world.title} ${world.version}`);
}
if (!files.length) fail("examples", "no *.play.json");
process.exit(failed ? 1 : 0);
