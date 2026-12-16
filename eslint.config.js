// House lint rules. The rules themselves are the reference config vendored
// with the effect-v4 skill (.claude/skills/effect-v4/lint/eslint.rules.js,
// pinned by hash in .claude/skills/VENDORED.json); only the parameters below
// belong to this project. Change a rule in the skills repository and
// re-vendor; never edit the vendored copy or switch a rule off in place.
import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { buildConfig } from "./.claude/skills/effect-v4/lint/eslint.rules.js"

// The layer table lives in eslint.layers.json so that the architecture
// diagram's drift test (test/docs/onion.test.ts) can read the same table.
const layers = JSON.parse(readFileSync(new URL("./eslint.layers.json", import.meta.url), "utf8"))

export default buildConfig({
  tsconfigRootDir: fileURLToPath(new URL(".", import.meta.url)),
  layers,
  coreLayers: ["domain", "features", "format"],
  aliases: { Array: ["Arr"], Record: ["Rec"] },
  vocabularies: [
    { constant: "EntryKinds", module: "src/domain/ledger.ts", names: ["setup", "record", "correct", "retract"] },
    { constant: "RetractionCauses", module: "src/domain/ledger.ts", names: ["scorer", "undo"] },
    { constant: "ReferenceRoles", module: "src/domain/ledger.ts", names: ["parent", "anchor", "target"] },
  ],
  ignores: ["lint-fixtures/**", ".claude/skills/**", "tools/**"],
})
