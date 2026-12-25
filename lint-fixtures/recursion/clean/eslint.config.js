import { fileURLToPath } from "node:url"
import { buildConfig } from "../../../.claude/skills/effect-v4/lint/eslint.rules.js"

export default buildConfig({
  tsconfigRootDir: fileURLToPath(new URL(".", import.meta.url)),
  layers: { domain: [], features: ["domain"] },
  coreLayers: ["domain"],
})
