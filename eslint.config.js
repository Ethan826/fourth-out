// House lint rules. The rules themselves are the reference config vendored
// with the effect-v4 skill (.claude/skills/effect-v4/lint/eslint.rules.js,
// pinned by hash in .claude/skills/VENDORED.json); only the parameters below
// belong to this project. Change a rule in the skills repository and
// re-vendor; never edit the vendored copy or switch a rule off in place.
import { fileURLToPath } from "node:url"
import { buildConfig } from "./.claude/skills/effect-v4/lint/eslint.rules.js"

export default buildConfig({
  tsconfigRootDir: fileURLToPath(new URL(".", import.meta.url)),
  layers: {
    domain: [],
    features: ["domain"],
    format: ["domain"],
    runtime: ["domain"],
    program: ["domain", "features", "format", "runtime"],
    facade: ["domain", "features", "format", "program"],
  },
  coreLayers: ["domain", "features", "format"],
  aliases: { Array: ["Arr"], Record: ["Rec"] },
  ignores: ["lint-fixtures/**", ".claude/skills/**", "vendor/**", "tools/**"],
})
