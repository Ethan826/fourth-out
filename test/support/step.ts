// Test-side helpers for the step: decoded events and setups, effective
// events with references written "8@A#1", seeded states for prefixes
// that need a batted ball, and a compact view of a state as the tables
// of design section 13 show it. Ledgers folded and stepped row by row
// are in ./step-rows.ts.
import { assert } from "@effect/vitest"
import { Option, Result, Schema } from "effect"
import { Base } from "../../src/domain/bases.ts"
import type { EffectiveEvent, EventRef } from "../../src/domain/effective.ts"
import {
  decodeGameEvent,
  type EncodedGameEvent,
  type GameEvent,
} from "../../src/domain/events.ts"
import {
  Half,
  Team,
  decodeGameSetup,
  type EncodedGameSetup,
  type GameSetup,
} from "../../src/domain/game.ts"
import { PlayerId } from "../../src/domain/players.ts"
import {
  ReachedOnTag,
  type Applied,
  type GameState,
  type RunnerOnBase,
} from "../../src/domain/state.ts"
import { start, step } from "../../src/features/step.ts"
import { decoded } from "./issues.ts"
import { fixtureGame, ref } from "./ledger.ts"
import { boxFourSetup } from "./worked/setup.ts"

/** An event's reference "8@A#1", in its own version unless "(10@A)" follows. */
export const eventRef = (text: string): EventRef => {
  const [entryAndItem, version] = text.split(" ")
  const [entry, item] = (entryAndItem ?? "").split("#")
  const versionText = (version ?? `(${entry ?? ""})`).slice(1, -1)
  return {
    entry: ref(entry ?? ""),
    version: ref(versionText),
    item: Number(item),
  }
}

/** A reference written back as "8@A#1". */
export const showRef = (at: EventRef): string =>
  `${String(at.entry.counter)}@${at.entry.device}#${String(at.item)}`

/** An encoded event, decoded. */
export const typed = (event: EncodedGameEvent): GameEvent =>
  decoded(decodeGameEvent(event))

/** An effective event at a reference. */
export const at = (
  text: string,
  event: EncodedGameEvent,
): EffectiveEvent<GameEvent> => ({
  ref: eventRef(text),
  event: typed(event),
  versions: [eventRef(text).version],
})

/** A setup, decoded. */
export const setupOf = (setup: EncodedGameSetup): GameSetup =>
  decoded(decodeGameSetup(setup))

/** The state `start` gives for a setup, which must be legal. */
export const startOf = (setup: EncodedGameSetup = boxFourSetup): GameState =>
  Result.match(
    start({
      game: fixtureGame,
      entry: ref("1@A"),
      version: ref("1@A"),
      setup: setupOf(setup),
      versions: [ref("1@A")],
    }),
    {
      onSuccess: (state) => state,
      onFailure: (refusal) =>
        assert.fail(`start refused: ${JSON.stringify(refusal)}`),
    },
  )

/** The state after an event the step must apply. */
export const applied = (
  state: GameState,
  event: EffectiveEvent<GameEvent>,
): Applied =>
  Result.match(step(state, event), {
    onSuccess: (result) => result,
    onFailure: (refusal) =>
      assert.fail(`refused ${showRef(event.ref)}: ${JSON.stringify(refusal)}`),
  })

/** The state after events the step must apply in turn. */
export const after = (
  state: GameState,
  ...events: ReadonlyArray<EffectiveEvent<GameEvent>>
): GameState =>
  events.reduce((current, event) => applied(current, event).after, state)

/** The state after applying events at "2@A#0" on from a seeded state. */
export const played = (
  seed: Seed,
  ...events: ReadonlyArray<EncodedGameEvent>
): GameState =>
  events.reduce(
    (state, event, index) =>
      applied(state, at(`${String(index + 2)}@A#0`, event)).after,
    seeded(seed),
  )

/** The last event's applied result after the others, from a seeded state. */
export const lastApplied = (
  seed: Seed,
  ...events: ReadonlyArray<EncodedGameEvent>
): Applied => {
  const state = played(seed, ...events.slice(0, -1))
  const last = events[events.length - 1]
  if (last === undefined) return assert.fail("no event")
  return applied(state, at(`${String(events.length + 1)}@A#0`, last))
}

/** A runner as the tables show him: his identifier, or "-" for none. */
const shownRunner = (runner: Option.Option<RunnerOnBase>): string =>
  Option.match(runner, { onNone: () => "-", onSome: (each) => each.player })

/** The bases in order. */
const baseList: ReadonlyArray<Base> = [
  Base.enums.First,
  Base.enums.Second,
  Base.enums.Third,
]

/**
 * A state as the tables of section 13 show it: `Inn` (T1, B1), `Out`,
 * `Bases` (first second third), `Score` visitors-home, `Due` the batter
 * at the plate, and `Count` ("?" when unknown).
 */
export const view = (state: GameState) => ({
  inn: `${state.half === Half.enums.Top ? "T" : "B"}${String(state.inning)}`,
  out: state.outs,
  bases: baseList.map((base) => shownRunner(state.bases[base])).join(" "),
  score:
    `${String(state.score[Team.enums.VisitingTeam])}-` +
    String(state.score[Team.enums.HomeTeam]),
  due: state.plateAppearance.batter,
  count: Option.match(state.plateAppearance.count, {
    onNone: () => "?",
    onSome: ({ balls, strikes }) => `${String(balls)}-${String(strikes)}`,
  }),
})

/** A player's identifier, decoded. */
export const playerId = (text: string): PlayerId =>
  decoded(Schema.decodeUnknownResult(PlayerId)(text))

/** A runner on base for a seeded state, with Detroit's battery. */
export const runner = (player: string, reachedOn = "99@Z#0"): RunnerOnBase => ({
  player: playerId(player),
  reachedOn: {
    _tag: ReachedOnTag.enums.ReachedOnPlay, event: eventRef(reachedOn),
  },
  pitcher: Option.some(playerId("morrj001")),
  catcher: Option.some(playerId("d9")),
  responsiblePitcher: Option.none(),
})

/** A team. */
type TeamName = typeof Team.enums.VisitingTeam | typeof Team.enums.HomeTeam

/** What a seeded state changes from `start`. */
export interface Seed {
  readonly inning?: number
  readonly half?: Half
  readonly outs?: number
  readonly bases?: Partial<Record<Base, string>>
  readonly due?: Partial<Record<TeamName, number>>
  readonly score?: readonly [number, number]
}

/**
 * A state built by the test, for a prefix that needs a batted ball (T05
 * scores those plays): `start`'s state with the inning, half, outs,
 * runners, due slots and score given, and a fresh plate appearance for
 * the due batter. The runners' pitcher and catcher are box four's Detroit
 * battery unless the home team is in the field, when they are Baltimore's.
 */
export const seeded = (
  seed: Seed,
  setup: EncodedGameSetup = boxFourSetup,
): GameState => {
  const initial = startOf(setup)
  const half = seed.half ?? Half.enums.Top
  const fielding =
    half === Half.enums.Top ? Team.enums.HomeTeam : Team.enums.VisitingTeam
  const battery = setupOf(setup).lineups[fielding].fielders
  const onBase = (base: Base) =>
    Option.map(Option.fromNullishOr(seed.bases?.[base]), (player) => ({
      ...runner(player),
      pitcher: Option.some(battery.pitcher.id),
      catcher: Option.some(battery.catcher.id),
    }))
  const due = { ...initial.due, ...seed.due }
  const batting =
    half === Half.enums.Top ? Team.enums.VisitingTeam : Team.enums.HomeTeam
  const slots = initial.lineups[batting].slots
  const batter = slots[due[batting] - 1] ?? slots[0]
  const score = seed.score ?? [0, 0]
  return {
    ...initial,
    inning: seed.inning ?? 1,
    half,
    outs: seed.outs ?? 0,
    score: {
      [Team.enums.VisitingTeam]: score[0],
      [Team.enums.HomeTeam]: score[1],
    },
    bases: {
      [Base.enums.First]: onBase(Base.enums.First),
      [Base.enums.Second]: onBase(Base.enums.Second),
      [Base.enums.Third]: onBase(Base.enums.Third),
    },
    due,
    plateAppearance: {
      ...initial.plateAppearance,
      batter,
      batters: [{ player: batter, count: initial.plateAppearance.count }],
      pitchers: [{
        player: battery.pitcher.id, count: initial.plateAppearance.count,
      }],
    },
  }
}
