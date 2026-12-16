// Claim V1 (design section 14; coordinator ruling F1): every closed
// vocabulary of sections 9 and 5 that has landed is registered in
// eslint.config.js with the module that defines it and exactly the
// strings it owns; the registered lists are pairwise disjoint; and the
// only strings two vocabularies share are the values `PlateBases` and
// `RunnerOrigins` spread from `Bases`, which are `Bases`' own entries.
//
// The registrations are read from the configuration ESLint resolves, not
// from the text of eslint.config.js (review mxq6fkan-how1ag, F7): each
// registration is one `no-restricted-syntax` entry, a selector over the
// strings and a message naming the constant and its module. A test file
// gets every registration; a vocabulary's module gets all but its own.
import { describe, expect, it, layer } from "@effect/vitest"
import {
  Array as Arr,
  Context,
  Effect,
  Layer,
  Option,
  Record as Rec,
  Schema,
} from "effect"
import { ESLint } from "eslint"
import {
  Bases,
  DestinationKinds,
  PlateBases,
  RunnerOrigins,
} from "../../src/domain/bases.ts"
import { GameEventKinds } from "../../src/domain/events.ts"
import {
  CallReasons,
  Halves,
  IllegalLineupReasons,
  RulesProfiles,
  Teams,
} from "../../src/domain/game.ts"
import {
  EntryKinds,
  ReferenceRoles,
  RetractionCauses,
} from "../../src/domain/ledger.ts"
import {
  CountEffects,
  PendingResults,
  PitchOutcomes,
} from "../../src/domain/pitch.ts"
import {
  BattedBallTypes,
  BatterResults,
  PlayMarks,
  RbiMarks,
  RunMarks,
  RunnerPlayKinds,
  RunnerPlayTimings,
} from "../../src/domain/plays.ts"
import {
  FieldingPositions,
  SubstitutionRoles,
} from "../../src/domain/positions.ts"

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

/** A vocabulary object, its module, and the values it takes from `Bases`. */
interface Vocabulary {
  readonly values: Readonly<Record<string, string>>
  readonly module: string
  readonly spread: boolean
}

/** Each vocabulary, from the module the test imported it from. */
const vocabularies: Readonly<Record<string, Vocabulary>> = {
  EntryKinds: { values: EntryKinds, module: "src/domain/ledger.ts", spread: false },
  RetractionCauses: { values: RetractionCauses, module: "src/domain/ledger.ts", spread: false },
  ReferenceRoles: { values: ReferenceRoles, module: "src/domain/ledger.ts", spread: false },
  GameEventKinds: { values: GameEventKinds, module: "src/domain/events.ts", spread: false },
  Teams: { values: Teams, module: "src/domain/game.ts", spread: false },
  Halves: { values: Halves, module: "src/domain/game.ts", spread: false },
  RulesProfiles: { values: RulesProfiles, module: "src/domain/game.ts", spread: false },
  CallReasons: { values: CallReasons, module: "src/domain/game.ts", spread: false },
  IllegalLineupReasons: { values: IllegalLineupReasons, module: "src/domain/game.ts", spread: false },
  Bases: { values: Bases, module: "src/domain/bases.ts", spread: false },
  PlateBases: { values: PlateBases, module: "src/domain/bases.ts", spread: true },
  RunnerOrigins: { values: RunnerOrigins, module: "src/domain/bases.ts", spread: true },
  DestinationKinds: { values: DestinationKinds, module: "src/domain/bases.ts", spread: false },
  FieldingPositions: { values: FieldingPositions, module: "src/domain/positions.ts", spread: false },
  SubstitutionRoles: { values: SubstitutionRoles, module: "src/domain/positions.ts", spread: false },
  PitchOutcomes: { values: PitchOutcomes, module: "src/domain/pitch.ts", spread: false },
  CountEffects: { values: CountEffects, module: "src/domain/pitch.ts", spread: false },
  PendingResults: { values: PendingResults, module: "src/domain/pitch.ts", spread: false },
  RunnerPlayKinds: { values: RunnerPlayKinds, module: "src/domain/plays.ts", spread: false },
  RunnerPlayTimings: { values: RunnerPlayTimings, module: "src/domain/plays.ts", spread: false },
  BatterResults: { values: BatterResults, module: "src/domain/plays.ts", spread: false },
  BattedBallTypes: { values: BattedBallTypes, module: "src/domain/plays.ts", spread: false },
  PlayMarks: { values: PlayMarks, module: "src/domain/plays.ts", spread: false },
  RunMarks: { values: RunMarks, module: "src/domain/plays.ts", spread: false },
  RbiMarks: { values: RbiMarks, module: "src/domain/plays.ts", spread: false },
}

/** The strings a vocabulary owns: all its values but those from `Bases`. */
const ownedBy = ({ values, spread }: Vocabulary): ReadonlyArray<string> => {
  const baseValues: ReadonlyArray<string> = Rec.values(Bases)
  return spread
    ? Rec.values(values).filter((value) => !baseValues.includes(value))
    : Rec.values(values)
}

/** The registrations ESLint applies, read once for every case below. */
const live = Layer.effect(LiveRegistrations, resolveRegistrations)

layer(live, { timeout: resolveTimeout })("claim V1: the live lint registrations", (it) => {
  it.effect("register every vocabulary once, with its module and the strings it owns", () =>
    Effect.map(LiveRegistrations, ({ everywhere }) => {
      expect(byConstant(everywhere)).toEqual(
        Rec.map(vocabularies, (vocabulary) => ({ module: vocabulary.module, names: ownedBy(vocabulary) })),
      )
    }),
  )

  it.effect("each object holds exactly its registered strings, and the spread ones", () =>
    Effect.map(LiveRegistrations, ({ everywhere }) => {
      const registered = byConstant(everywhere)
      Object.entries(vocabularies).forEach(([constant, vocabulary]) => {
        const expected = [...(vocabulary.spread ? Rec.values(Bases) : []), ...(registered[constant]?.names ?? [])]
        expect([...Rec.values(vocabulary.values)].sort()).toEqual([...expected].sort())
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
      const owned = (module: string) => (each: Registration) => each.module === module
      const others = (module: string) => everywhere.filter((each) => !owned(module)(each))
      expect(Object.keys(inModule).sort()).toEqual(modules().sort())
      Object.entries(inModule).forEach(([module, found]) => {
        expect(everywhere.filter(owned(module)).length).toBeGreaterThan(0)
        expect(found).toEqual(others(module))
      })
    }),
  )
})

describe("claim V1: one string, one vocabulary", () => {
  it("the shared values are Bases' own entries, under Bases' own keys", () => {
    const baseKeys: ReadonlyArray<string> = Object.keys(Bases)
    const sharedOf = (values: object) =>
      Object.fromEntries(Object.entries(values).filter(([key]) => baseKeys.includes(key)))
    expect(sharedOf(PlateBases)).toEqual(Bases)
    expect(sharedOf(RunnerOrigins)).toEqual(Bases)
  })

  it("no string is a value of two objects, but the spread Bases", () => {
    const all = Object.values(vocabularies).flatMap(ownedBy)
    expect(Arr.dedupe(all)).toEqual(all)
  })

  it("positionUnfilled is not a reason, since a card fills every position", () => {
    expect(Rec.keys(IllegalLineupReasons)).toEqual([
      "DuplicateBatter",
      "BattersAreNotFielders",
      "DesignatedHitterFields",
      "PitcherBats",
      "BattingAndFieldingDiffer",
    ])
  })
})
