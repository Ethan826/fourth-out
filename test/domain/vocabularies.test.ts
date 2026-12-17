// Claim V1 (design section 14; coordinator ruling F1): every closed
// vocabulary of sections 9 and 5 that has landed is registered in
// eslint.config.js with the module that defines it and exactly the
// strings it owns; the registered lists are pairwise disjoint; and the
// only strings two vocabularies share are the values `PlateBase` and
// `RunnerOrigin` spread from `Base`, which are `Base`'s own entries.
//
// The registrations are read from the configuration ESLint resolves, not
// from the text of eslint.config.js (review mxq6fkan-how1ag, F7): each
// registration is one `no-restricted-syntax` entry, a selector over the
// strings and a message naming the constant and its module. A test file
// gets every registration; a vocabulary's module gets all but its own.
// The inventory of vocabularies is in ../support/vocabulary-inventory.ts.
//
// V01 adds checks that each vocabulary is one Effect enum with no second
// record of its strings, pins the unregistered `StealBase` and
// `LedgerRefusalTag`, and finds each member's string once in its module.
import { describe, expect, it, layer } from "@effect/vitest"
import {
  Array as Arr,
  Context,
  Effect,
  Layer,
  Option,
  Record as Rec,
  Schema,
  SchemaAST,
} from "effect"
import { ESLint } from "eslint"
import { Base, PlateBase, RunnerOrigin } from "../../src/domain/bases.ts"
import { IllegalLineupReason } from "../../src/domain/game.ts"
import { StealBase } from "../../src/domain/runner-parts.ts"
import { LedgerRefusalTag } from "../../src/features/refusals.ts"
import { ownedBy, vocabularies } from "../support/vocabulary-inventory.ts"
import {
  modulesWithStrings,
  stringsIn,
  vocabularyRecords,
} from "../support/vocabulary-source.ts"

// vitest runs from the repository root; no @types/node is installed.
declare const process: { cwd: () => string }

/** One registration as ESLint uses it. */
interface Registration {
  readonly constant: string
  readonly module: string
  readonly names: ReadonlyArray<string>
}

/** ESLint did not resolve a configuration. */
class ConfigUnresolved extends Error {}

/** The part of a resolved configuration this test reads. */
const ResolvedConfig = Schema.Struct({
  rules: Schema.Struct({ "no-restricted-syntax": Schema.Array(Schema.Unknown) }),
})

/** One entry of `no-restricted-syntax`: a selector and its message. */
const SyntaxBan = Schema.Struct({ selector: Schema.String, message: Schema.String })

/** The message the vendored rules give a vocabulary's ban. */
const banMessage = /^Bare closed-vocabulary string: use (\w+) from (\S+)\.$/

/** The selector the vendored rules give a vocabulary's ban. */
const banSelector = /^Literal\[value=\/\^\((\w+(?:\|\w+)*)\)\$\/\]$/

/** The registration a ban states, if it is a vocabulary's ban. */
const registrationOf = (ban: typeof SyntaxBan.Type): Option.Option<Registration> => {
  const message = banMessage.exec(ban.message)
  const selector = banSelector.exec(ban.selector)
  return message === null || selector === null
    ? Option.none()
    : Option.some({ constant: message[1] ?? "", module: message[2] ?? "", names: (selector[1] ?? "").split("|") })
}

/** A `no-restricted-syntax` entry as a ban, if it is one. */
const banOf = (entry: unknown) => Schema.decodeUnknownOption(SyntaxBan)(entry)

/** Every vocabulary registration in the configuration ESLint resolves for `file`. */
const registrationsFor = Effect.fn("registrationsFor")(function* (file: string) {
  const resolved: unknown = yield* Effect.tryPromise({
    try: () => new ESLint({ cwd: process.cwd() }).calculateConfigForFile(file),
    catch: (cause) => new ConfigUnresolved(`no configuration for ${file}`, { cause }),
  })
  const config = yield* Schema.decodeUnknownEffect(ResolvedConfig)(resolved)
  const bans = Arr.getSomes(config.rules["no-restricted-syntax"].map(banOf))
  return Arr.getSomes(bans.map(registrationOf))
})

/** The registrations ESLint applies to a test file, and to each vocabulary module. */
class LiveRegistrations extends Context.Service<
  LiveRegistrations,
  {
    readonly everywhere: ReadonlyArray<Registration>
    readonly inModule: Readonly<Record<string, ReadonlyArray<Registration>>>
  }
>()("LiveRegistrations") {}

/** The modules that define the vocabularies this test imports. */
const modules = () => Arr.dedupe(Object.values(vocabularies).map((each) => each.module))

/** A module with the registrations ESLint applies to it. */
const inModuleEntry = (module: string) =>
  Effect.map(registrationsFor(module), (found) => [module, found] as const)

/** Resolves the configuration once for a test file and once per module. */
const resolveRegistrations = Effect.gen(function* () {
  const everywhere = yield* registrationsFor("test/domain/vocabularies.test.ts")
  const perModule = yield* Effect.forEach(modules(), inModuleEntry)
  return { everywhere, inModule: Object.fromEntries(perModule) }
})

/** The registrations by constant, failing on a constant registered twice. */
const byConstant = (registrations: ReadonlyArray<Registration>): Record<string, Omit<Registration, "constant">> => {
  const constants = registrations.map((each) => each.constant)
  expect(Arr.dedupe(constants)).toEqual(constants)
  return Object.fromEntries(registrations.map(({ constant, module, names }) => [constant, { module, names }]))
}

/** The time ESLint gets to load its configuration eight times. */
const resolveTimeout = 60_000

/** The registrations ESLint applies, read once for every case below. */
const live = Layer.effect(LiveRegistrations, resolveRegistrations)

layer(live, { timeout: resolveTimeout })(
  "claim V1: the live lint registrations",
  (it) => {
    it.effect(
      "register every vocabulary once, with its module and the strings it owns",
      () =>
        Effect.map(LiveRegistrations, ({ everywhere }) => {
          expect(byConstant(everywhere)).toEqual(
            Rec.map(vocabularies, (vocabulary) => ({
              module: vocabulary.module,
              names: ownedBy(vocabulary),
            })),
          )
        }),
    )

    it.effect(
      "each enum holds its registered strings and the spread ones",
      () =>
        Effect.map(LiveRegistrations, ({ everywhere }) => {
          const registered = byConstant(everywhere)
          Object.entries(vocabularies).forEach(([constant, vocabulary]) => {
            const expected = [
              ...(vocabulary.spread ? Rec.values(Base.enums) : []),
              ...(registered[constant]?.names ?? []),
            ]
            expect(Rec.values(vocabulary.schema.enums).sort()).toEqual(
              expected.sort(),
            )
          })
        }),
    )

    it.effect("the registered lists are pairwise disjoint", () =>
      Effect.map(LiveRegistrations, ({ everywhere }) => {
        const all = everywhere.flatMap((each) => each.names)
        expect(all.length).toBeGreaterThan(100)
        expect(Arr.dedupe(all)).toEqual(all)
      }),
    )

    it.effect("each module may spell its own vocabularies and no other", () =>
      Effect.map(LiveRegistrations, ({ everywhere, inModule }) => {
        const owned = (module: string) => (each: Registration) =>
          each.module === module
        const others = (module: string) =>
          everywhere.filter((each) => !owned(module)(each))
        expect(Object.keys(inModule).sort()).toEqual(modules().sort())
        Object.entries(inModule).forEach(([module, found]) => {
          expect(everywhere.filter(owned(module)).length).toBeGreaterThan(0)
          expect(found).toEqual(others(module))
        })
      }),
    )
  },
)

describe("claim V1: one string, one vocabulary", () => {
  it("the shared values use the same keys as Base", () => {
    const baseKeys: ReadonlyArray<string> = Object.keys(Base.enums)
    const sharedOf = (values: object) =>
      Object.fromEntries(Object.entries(values).filter(([key]) => baseKeys.includes(key)))
    expect(sharedOf(PlateBase.enums)).toEqual(Base.enums)
    expect(sharedOf(RunnerOrigin.enums)).toEqual(Base.enums)
  })

  it("no string is a value of two objects, but the spread Base", () => {
    const all = Object.values(vocabularies).flatMap(ownedBy)
    expect(Arr.dedupe(all)).toEqual(all)
  })

  it("positionUnfilled is not a reason, since a card fills every position", () => {
    expect(Rec.keys(IllegalLineupReason.enums)).toEqual([
      "DuplicateBatter",
      "BattersAreNotFielders",
      "DesignatedHitterFields",
      "PitcherBats",
      "BattingAndFieldingDiffer",
    ])
  })
})

const ledgerRefusals =
  "IdentifierConflict MissingReference ReferenceCycle ReferenceNotEarlier " +
  "MultipleParents SetupMissing MultipleRoots SetupNotRoot MissingParent " +
  "Fork AnchorNotEvent TargetKindMismatch CorrectionOfRetracted " +
  "ReplacementKindMismatch RetractionOfRetracted UndoNotLatest"

const ledgerModule = "src/features/refusals.ts"

describe("the enum definitions", () => {
  it("each vocabulary is backed by an Effect enum AST", () => {
    const registered = Object.values(vocabularies).map(({ schema }) => schema)
    const schemas = [...registered, StealBase, LedgerRefusalTag]
    expect(schemas.every((schema) => SchemaAST.isEnum(schema.ast))).toBe(true)
  })

  it("pins the names of the two unregistered enums", () => {
    expect(StealBase.enums).toEqual({
      Second: PlateBase.enums.Second,
      Third: PlateBase.enums.Third,
      HomePlate: PlateBase.enums.HomePlate,
    })
    const tags = ledgerRefusals.split(" ")
    expect(LedgerRefusalTag.enums).toEqual(
      Object.fromEntries(tags.map((tag) => [tag, tag])),
    )
  })

  it("has no second exported or const-asserted vocabulary record", () => {
    const registered = Object.values(vocabularies).flatMap(ownedBy)
    expect(vocabularyRecords([...registered, ...ledgerRefusals.split(" ")]))
      .toEqual([])
  })

  it("spells each registered string once even in its exempt module", () => {
    const spellings = new Map(
      modules().map((module) => [module, stringsIn(module)]),
    )
    Object.values(vocabularies).forEach((vocabulary) => {
      const values = spellings.get(vocabulary.module) ?? []
      const owned = ownedBy(vocabulary)
      expect(values.filter((value) => owned.includes(value)).sort())
        .toEqual([...owned].sort())
    })
  })

  it("spells each ledger refusal tag once, in its definition", () => {
    const tags = ledgerRefusals.split(" ")
    expect(modulesWithStrings(tags)).toEqual([ledgerModule])
    expect(stringsIn(ledgerModule).filter((value) => tags.includes(value)))
      .toEqual(tags)
  })
})
