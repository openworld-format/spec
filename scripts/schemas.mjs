// The schemas in schema/ are the spec's; openworld-validator carries a copy of them.
// Fails when the two differ, so that a schema change here is not forgotten there.
import fs from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
let differ = 0;
for (const f of ["world.schema.json", "file.schema.json"]) {
  const ours = fs.readFileSync(new URL(`../schema/${f}`, import.meta.url), "utf8");
  const theirs = fs.readFileSync(require.resolve(`openworld-validator/schema/${f}`), "utf8");
  if (JSON.stringify(JSON.parse(ours)) !== JSON.stringify(JSON.parse(theirs))) {
    console.error(`schema/${f} differs from openworld-validator's copy: release the validator with it`);
    differ++;
  }
}
if (!differ) console.log("schemas match openworld-validator's");
process.exit(differ ? 1 : 0);
