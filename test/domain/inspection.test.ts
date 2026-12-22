// Claims V2 and L1 as schema inspections (design section 14; coordinator
// ruling F8). A walk of the decoded side of `GameEvent`, `GameSetup` and
// the entry schema lists every player identifier, entry identifier,
// number and string with its path. V2: every field that holds a player
// is a `PlayerId`, and no other string is. L1: every field that names an
// entry is an `EntryId`, and every number is a batting slot, a count or
// an order, in both kinds of replacement. A schema form the walk does not
// know is reported, and fails the test.
import { describe, expect, it } from "@effect/vitest"
import { Array as Arr, Predicate, Record as Rec, Schema, SchemaAST } from "effect"
import { Base, RunnerOrigin } from "../../src/domain/bases.ts"
import { GameEvent, GameEventKind } from "../../src/domain/events.ts"
import { GameEntry } from "../../src/domain/game-ledger.ts"
import { GameSetup, Team } from "../../src/domain/game.ts"
import { EntryId } from "../../src/domain/ledger.ts"
import { PlayerId } from "../../src/domain/players.ts"
import { FieldingPosition } from "../../src/domain/positions.ts"

/** What the walk found at a path. */
type Kind = "player" | "entry" | "number" | "string" | "unrecognized"

/** One finding: its kind and its path, written with dots. */
type Found = `${Kind} ${string}`

/** The tag of a union member, if it has one, to name it in paths. */
const tagOf = (ast: SchemaAST.AST): string | undefined => {
  if (!SchemaAST.isObjects(ast)) return undefined
  const tag = ast.propertySignatures.find((field) => field.name === "_tag")
  return tag !== undefined && SchemaAST.isLiteral(tag.type)
    ? String(tag.type.literal)
    : undefined
}

/**
 * The declarations the inspected schemas use, by the representation id
 * Effect gives each: `Option`, whose one parameter is the value, and
 * `HashSet`, whose one parameter is the member. Any other declaration,
 * `Schema.Date` among them, is unrecognized (review mxq6fkan-how1ag, F8).
 */
const knownDeclarations: ReadonlyArray<string> = [
  "effect/schema/Option",
  "effect/schema/HashSet",
]

/** The representation id of a declaration, if it has one. */
const representationOf = (ast: SchemaAST.Declaration): string | undefined => {
  const representation: unknown = ast.annotations?.representation
  return Predicate.hasProperty(representation, "id") && Predicate.isString(representation.id)
    ? representation.id
    : undefined
}

/** Whether a declaration is one the walk knows, with one parameter. */
const isKnownDeclaration = (ast: SchemaAST.Declaration): boolean =>
  knownDeclarations.includes(representationOf(ast) ?? "") && ast.typeParameters.length === 1

/** Every player, entry, number and string in a schema, with its path. */
const walk = (ast: SchemaAST.AST, path: string): ReadonlyArray<Found> => {
  if (ast === PlayerId.ast) return [`player ${path}`]
  if (ast === EntryId.ast) return [`entry ${path}`]
  if (SchemaAST.isNumber(ast)) return [`number ${path}`]
  if (SchemaAST.isString(ast)) return [`string ${path}`]
  // A numeric literal is a number too, so a literal slot or count cannot
  // pass unseen; string and boolean literals are vocabulary or flags.
  if (SchemaAST.isLiteral(ast)) return typeof ast.literal === "number" ? [`number ${path}`] : []
  if (SchemaAST.isBoolean(ast)) return []
  if (SchemaAST.isEnum(ast)) {
    return ast.enums.flatMap(([, member]): ReadonlyArray<Found> =>
      typeof member === "number" ? [`number ${path}`] : [],
    )
  }
  if (SchemaAST.isObjects(ast)) {
    return [
      ...ast.propertySignatures
        .filter((field) => field.name !== "_tag")
        .flatMap((field) => walk(field.type, `${path}.${String(field.name)}`)),
      ...ast.indexSignatures.flatMap((index) => walk(index.type, `${path}.*`)),
    ]
  }
  if (SchemaAST.isArrays(ast)) {
    return [...ast.elements, ...ast.rest].flatMap((item) => walk(item, `${path}[]`))
  }
  if (SchemaAST.isUnion(ast)) {
    return ast.types.flatMap((member, index) =>
      walk(member, `${path}|${tagOf(member) ?? String(index)}`),
    )
  }
  if (SchemaAST.isDeclaration(ast) && isKnownDeclaration(ast)) {
    return ast.typeParameters.flatMap((parameter) => walk(parameter, path))
  }
  return [`unrecognized ${path}`]
}

/** The findings of one kind, without repeats, sorted. */
const findings = (schema: Schema.Top, kind: Kind): ReadonlyArray<string> =>
  Arr.sort(
    Arr.dedupe(
      walk(schema.ast, "")
        .filter((found) => found.startsWith(`${kind} `))
        .map((found) => found.slice(kind.length + 1)),
    ),
    (left: string, right: string) => (left < right ? -1 : left > right ? 1 : 0),
  )

/** Paths sorted as `findings` sorts them. */
const sorted = (paths: ReadonlyArray<string>) => [...new Set(paths)].sort()

/** A card's player paths, under `prefix`. */
const cardPlayers = (prefix: string) => [
  `${prefix}.slots[].id`,
  ...Rec.values(FieldingPosition.enums).map(
    (position) => `${prefix}.fielders.${position}.id`,
  ),
]

/** The player paths of a setup, under `prefix`. */
const setupPlayers = (prefix: string) =>
  Rec.values(Team.enums).flatMap((team) =>
    cardPlayers(`${prefix}.lineups.${team}`),
  )

/** The player paths of an event, under `prefix`. */
const eventPlayers = (prefix: string) => [
  `${prefix}|batterPlay.assertedBatter`,
  `${prefix}|substitution.player.id`,
  `${prefix}|responsibilityOverride.responsiblePitcher`,
  `${prefix}|${GameEventKind.enums.PlacedRunner}.player`,
]

/** The places a setup and an event sit in an entry. */
const setupsInEntry = [".act|setup.setup", ".act|correct.replacement|setup.setup"]
const eventsInEntry = [".act|record.events[]", ".act|correct.replacement|record.events[]"]

describe("the walk", () => {
  it("reports a schema form it does not know", () => {
    expect(walk(Schema.Struct({ size: Schema.BigInt }).ast, "")).toEqual(["unrecognized .size"])
    expect(walk(Schema.Unknown.ast, "")).toEqual(["unrecognized "])
  })

  it("reports a declaration it does not know, with or without parameters", () => {
    expect(walk(Schema.Struct({ when: Schema.Date }).ast, "")).toEqual(["unrecognized .when"])
    const pairs = Schema.HashMap(Schema.String, Schema.Number)
    expect(walk(Schema.Struct({ pairs }).ast, "")).toEqual(["unrecognized .pairs"])
  })

  it("walks into the declarations it knows", () => {
    const known = Schema.Struct({
      maybe: Schema.Option(Schema.Number),
      members: Schema.HashSet(Schema.String),
    })
    expect(walk(known.ast, "")).toEqual(["number .maybe", "string .members"])
  })

  it("counts a numeric literal as a number, and no other literal", () => {
    const literals = Schema.Struct({ size: Schema.Literal(1), flag: Schema.Literal(true), word: Schema.Literal("a") })
    expect(walk(literals.ast, "")).toEqual(["number .size"])
  })

  it("knows every form of the event, the setup and the entry", () => {
    expect(findings(GameEntry, "unrecognized")).toEqual([])
    expect(findings(GameEvent, "unrecognized")).toEqual([])
    expect(findings(GameSetup, "unrecognized")).toEqual([])
  })

  it("reports a numeric enum member and accepts string members", () => {
    const mixed = Schema.Enum({ Word: "a", Size: 1 })
    expect(walk(mixed.ast, ".enum")).toEqual(["number .enum"])
  })
})

describe("claim V2: one type identifies every player", () => {
  it("in an event: the asserted batter, the substitute, the responsible pitcher", () => {
    expect(findings(GameEvent, "player")).toEqual(sorted(eventPlayers("")))
  })

  it("in a setup: every batting slot and every position of both cards", () => {
    expect(findings(GameSetup, "player")).toEqual(sorted(setupPlayers("")))
  })

  it("in an entry, in its content and in both kinds of replacement", () => {
    expect(findings(GameEntry, "player")).toEqual(
      sorted([...setupsInEntry.flatMap(setupPlayers), ...eventsInEntry.flatMap(eventPlayers)]),
    )
  })

  it("no other string could hold a player: names, teams, a location, a comment", () => {
    expect(findings(GameEvent, "string")).toEqual(
      sorted([
        "|substitution.player.name",
        "|batterPlay.battedBall.location",
        "|comment.text",
      ]),
    )
    expect(findings(GameSetup, "string")).toEqual(
      sorted([
        ...Rec.values(Team.enums).flatMap((team) => [
          `.teams.${team}.id`,
          `.teams.${team}.name`,
          `.lineups.${team}.slots[].name`,
          ...Rec.values(FieldingPosition.enums).map(
            (position) => `.lineups.${team}.fielders.${position}.name`,
          ),
        ]),
      ]),
    )
  })
})

/** The numbers of an event: a slot, a count, and each order. */
const eventNumbers = (prefix: string) => [
  `${prefix}|substitution.slot`,
  `${prefix}|observedCount.balls`,
  `${prefix}|observedCount.strikes`,
  `${prefix}|pitch.divergence.umpireCount.balls`,
  `${prefix}|pitch.divergence.umpireCount.strikes`,
  ...Rec.values(Base.enums).flatMap((base) => [
    `${prefix}|runnerPlay.runners.${base}|home.order`,
    `${prefix}|runnerPlay.runners.${base}|out.order`,
  ]),
  ...Rec.values(RunnerOrigin.enums).flatMap((origin) => [
    `${prefix}|batterPlay.runners.${origin}|home.order`,
    `${prefix}|batterPlay.runners.${origin}|out.order`,
  ]),
]

/** The numbers of a setup: each card's designated hitter's slot. */
const setupNumbers = (prefix: string) =>
  Rec.values(Team.enums).map(
    (team) => `${prefix}.lineups.${team}.designatedHitterSlot`,
  )

describe("claim L1: references are identifiers, and no number is a position", () => {
  it("every field that names an entry is an EntryId", () => {
    expect(findings(GameEntry, "entry")).toEqual(
      sorted([".id", ".parents[]", ".act|record.anchor", ".act|correct.target", ".act|retract.target"]),
    )
  })

  it("every number is a batting slot, a count or an order, in both replacements", () => {
    expect(findings(GameEntry, "number")).toEqual(
      sorted([...setupsInEntry.flatMap(setupNumbers), ...eventsInEntry.flatMap(eventNumbers)]),
    )
  })
})
