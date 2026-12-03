// Pins for vendored code (skill dependency-intake, "Vendoring").
//
// Two directories hold third-party copies, each with a VENDORED.json that
// names its source and commit and the SHA-256 of every file:
//
// - .claude/skills: house skills from github.com/Ethan826/skills. Claude
//   Code launched by tarlatan reads only project and local settings, so the
//   skills reach a supervised agent only as copies in the repository.
// - vendor/tarlatan: a tagged tarlatan release, used until tarlatan 1.0.
// - tools/prose: the prose linter from the same skills repository. This
//   directory also holds the project's own gate script, so only the listed
//   files are held to their digests; an added file is not caught there.
//
// Fact: every file in each directory but the manifest (and, for tarlatan,
// its installed node_modules) is listed with its digest, and every listed
// file exists with that digest. Counterexamples it must fail: an edited
// copy, a file added beside them, a listed file removed. Blind spot: it
// cannot tell whether a manifest matches its source commit; refreshing a
// copy rewrites the manifest from `git archive` of the commit it names.
//
// Codex reads `.agents/skills`, not `.claude/skills`, so `.agents/skills`
// must be the relative link `../.claude/skills`, checked below.
import { describe, expect, it } from "@effect/vitest"
import { Array as Arr, Order as Ord, Record as Rec, String as Str } from "effect"
import { createHash } from "node:crypto"
import { lstatSync, readdirSync, readFileSync, readlinkSync } from "node:fs"
import skillsManifest from "../../.claude/skills/VENDORED.json"
import proseManifest from "../../tools/prose/VENDORED.json"
import tarlatanManifest from "../../vendor/tarlatan/VENDORED.json"

// vitest runs from the repository root; no @types/node is installed.
declare const process: { cwd: () => string }

/** The repository root. */
const root = process.cwd()

/** The manifest's file name inside each vendored directory. */
const manifestName = "VENDORED.json"

/** Entries inside a vendored directory that are installed, not vendored. */
const installed: ReadonlyArray<string> = ["node_modules"]

/** The SHA-256 of a file's bytes, in hex. */
const digestOf = (path: string): string => createHash("sha256").update(readFileSync(path)).digest("hex")

/** Whether the entry at `path` is a directory (a link is not followed). */
const isDirectory = (path: string): boolean => lstatSync(path).isDirectory()

/** Joins a directory-relative prefix and a name. */
const joined = (prefix: string, name: string): string => (Str.isEmpty(prefix) ? name : `${prefix}/${name}`)

/** Every file under `relative` of `base`, as paths relative to `base`. */
const filesUnder = (base: string, relative: string): ReadonlyArray<string> =>
  Arr.flatMap(readdirSync(`${base}/${relative}`), (name) => {
    const path = joined(relative, name)
    return isDirectory(`${base}/${path}`) ? filesUnder(base, path) : [path]
  })

/** Every vendored file under `base`: all but the manifest and installed entries. */
const presentFiles = (base: string): ReadonlyArray<string> =>
  Arr.filter(
    filesUnder(base, ""),
    (path) => path !== manifestName && !Arr.some(installed, (dir) => Str.startsWith(`${dir}/`)(path)),
  )

/** One vendored directory and its manifest's file table. */
interface Vendored {
  readonly name: string
  readonly base: string
  readonly files: Readonly<Record<string, string>>
}

/** The vendored directories this test pins. */
const vendored: ReadonlyArray<Vendored> = [
  { name: "skills", base: `${root}/.claude/skills`, files: skillsManifest.files },
  { name: "tarlatan", base: `${root}/vendor/tarlatan`, files: tarlatanManifest.files },
]

describe("vendored manifests", () => {
  it("name their sources and full commit ids", () => {
    expect(skillsManifest.source).toBe("https://github.com/Ethan826/skills")
    expect(skillsManifest.commit).toMatch(/^[0-9a-f]{40}$/)
    expect(tarlatanManifest.source).toBe("https://github.com/Ethan826/tarlatan")
    expect(tarlatanManifest.commit).toMatch(/^[0-9a-f]{40}$/)
    expect(tarlatanManifest.tag).toMatch(/^v0\.\d+\.\d+$/)
  })

  it.each(vendored)("$name lists exactly the files present, and never an empty list", ({ base, files }) => {
    const listed = Arr.sort(Rec.keys(files), Ord.String)
    expect(Arr.isReadonlyArrayNonEmpty(listed)).toBe(true)
    expect(Arr.sort(presentFiles(base), Ord.String)).toEqual(listed)
  })

  it.each(vendored)("$name holds every listed file to its recorded digest", ({ base, files }) => {
    expect(Rec.map(files, (_digest, path) => digestOf(`${base}/${path}`))).toEqual(files)
  })
})

describe("the copied prose linter", () => {
  it("names its source and holds its listed files to their digests", () => {
    expect(proseManifest.commit).toBe(skillsManifest.commit)
    expect(Arr.isReadonlyArrayNonEmpty(Rec.keys(proseManifest.files))).toBe(true)
    const base = `${root}/tools/prose`
    expect(Rec.map(proseManifest.files, (_digest, path) => digestOf(`${base}/${path}`))).toEqual(proseManifest.files)
  })
})

describe("the .agents/skills link", () => {
  it("is the relative symbolic link ../.claude/skills", () => {
    const link = `${root}/.agents/skills`
    expect(lstatSync(link).isSymbolicLink()).toBe(true)
    expect(readlinkSync(link)).toBe("../.claude/skills")
  })
})
