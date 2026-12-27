// The format's version is written in several places: SPEC.md (its header, §16 and its examples),
// the README, the top entry of CHANGELOG.md, package.json and the example worlds. Fails when one of
// them disagrees with the version SPEC.md declares (and likewise PLAY.md's own version), so that a new version is not forgotten anywhere.
import fs from "node:fs";

const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const spec = read("SPEC.md");
const declared = spec.match(/This document is version \*\*(\d+\.\d+)\*\*/)?.[1];
if (!declared) { console.error("SPEC.md does not say which version it is (\"This document is version **x.y**\")"); process.exit(1); }

const found = [
  ["SPEC.md, header", spec.match(/^Version (\d+\.\d+) \(draft\)/m)?.[1]],
  ...[...spec.matchAll(/^\s*"?version"?: "(\d+\.\d+)"/gm)].map((m, i) => [`SPEC.md, example ${i + 1}`, m[1]]),
  ["README.md", read("README.md").match(/the specification, version (\d+\.\d+)/)?.[1]],
  ["CHANGELOG.md, top entry", read("CHANGELOG.md").match(/^## (?:Unreleased \()?(\d+\.\d+)(?: —|\))/m)?.[1]],
  ["package.json", JSON.parse(read("package.json")).version.split(".").slice(0, 2).join(".")],
  ["examples/morgansfort/world.yaml", read("examples/morgansfort/world.yaml").match(/^version: "(\d+\.\d+)"/m)?.[1]],
  ["examples/brackenford/world.yaml", read("examples/brackenford/world.yaml").match(/^version: "(\d+\.\d+)"/m)?.[1]],
  ["scripts/examples/brackenford.mjs", read("scripts/examples/brackenford.mjs").match(/^\s*version: "(\d+\.\d+)"/m)?.[1]],
];

// play has its own version (PLAY.md), written in its header, its changelog and the play files of the examples
const playDeclared = read("PLAY.md").match(/^Version (\d+\.\d+)\.\d+ \(draft\)/m)?.[1];
if (!playDeclared) { console.error("PLAY.md does not say which version it is (\"Version x.y.z (draft)\")"); process.exit(1); }
const playFound = [
  ["CHANGELOG-PLAY.md, top entry", read("CHANGELOG-PLAY.md").match(/^## (?:Unreleased \()?(\d+\.\d+)\.\d+(?: —|\))/m)?.[1]],
  ...fs.readdirSync(new URL("../examples/", import.meta.url)).filter((f) => f.endsWith(".play.json"))
    .map((f) => [`examples/${f}`, JSON.parse(read(`examples/${f}`)).play]),
];
let playWrong = 0;
for (const [where, v] of playFound) if (v !== playDeclared) { console.error(`${where} says ${v ?? "no version"}, PLAY.md is ${playDeclared}`); playWrong++; }
if (!playWrong) console.log(`play version ${playDeclared} everywhere`);

const wrong = found.filter(([, v]) => v !== declared);
for (const [where, v] of wrong) console.error(`${where} says ${v ?? "no version"}, SPEC.md is ${declared}`);
if (!wrong.length) console.log(`version ${declared} everywhere`);
process.exit(wrong.length || playWrong ? 1 : 0);
