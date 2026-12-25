import { readFileSync, readdirSync, writeFileSync } from "node:fs"
import { String as Str } from "effect"
import { checkFile, report } from "./report.ts"

const files = readdirSync("data/cwevent").filter((name) =>
  /^(201[0-9]|2023).*\.EV[AN]\.csv$/u.test(name))
const results = files.flatMap((name) => {
  const original = name.replace(/\.csv$/u, Str.empty)
  const year = Number(name.slice(0, 4))
  return checkFile(readFileSync(`data/retrosheet/${original}`, "utf8"),
    readFileSync(`data/cwevent/${name}`, "utf8"), year)
})
const seasons = [...new Set(files.map((name) => name.slice(0, 4)))]
  .sort().join(", ")
const version = readFileSync("data/cwevent/version.txt", "utf8").trim()
writeFileSync("data/cwevent/report.md", report(results, seasons, version))
