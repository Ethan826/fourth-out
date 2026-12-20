// Generated games for the step's properties (coordinator ruling R1, item
// 10). A script is a list of whole numbers; each number picks one event,
// as ./game-events.ts says. Each event's reference has an entry, a
// version and an item that all differ. The driver steps every event: an
// applied one moves the state on, and a refused one leaves it where it
// was. The plain scorer of test/features/step-oracle.ts runs beside it.
import { Result } from "effect"
import type { EffectiveEvent } from "../../src/domain/effective.ts"
import type { EncodedGameEvent, GameEvent } from "../../src/domain/events.ts"
import type { EncodedGameSetup } from "../../src/domain/game.ts"
import { Counter, DeviceId } from "../../src/domain/ledger.ts"
import type { Applied, GameState } from "../../src/domain/state.ts"
import { step, type Inconsistency } from "../../src/features/step.ts"
import {
  opening,
  oracleStep,
  type Plain,
  type Orders,
} from "../features/step-oracle.ts"
import {
  scoreEvent, scoreFrom, scorerOrders, type Scorer,
} from "../features/step-oracle-game.ts"
import { eventFor, orders } from "./game-events.ts"
import { ref } from "./ledger.ts"
import { generatedChange } from "./game-substitutions.ts"
import { setupOf, startOf, typed } from "./step.ts"

export { eventFor, orders, parkMiller } from "./game-events.ts"

/** One stepped event. */
export interface Stepped {
  readonly event: EffectiveEvent<GameEvent>
  readonly before: GameState
  readonly result: Result.Result<Applied, Inconsistency>
  readonly givenBefore: string
  readonly givenAfter: string
  readonly plainBefore: Plain
  readonly plainAfter: Plain | undefined
  readonly ordersBefore: Orders
  readonly scoredAfter: Scorer | undefined
}

/** A reference whose entry, version and item all differ. */
export const refAtReference = (index: number) => ({
  entry: ref(`${String(index + 2)}@A`),
  version: ref(`${String(index + 1002)}@B`),
  item: (index % 3) + 1,
})

/** A reference for the generated event at a zero-based index. */
export const refAt = (index: number) => ({
  entry: { device: DeviceId.make("A"), counter: Counter.make(index + 2) },
  version: { device: DeviceId.make("B"), counter: Counter.make(index + 1002) },
  item: (index % 3) + 1,
})

/** Every event of a script, stepped from `start`, the plain scorer beside. */
export const playScript = (
  script: ReadonlyArray<number>,
  changes?: {
    readonly setup: EncodedGameSetup
    readonly prefix?: ReadonlyArray<EncodedGameEvent>
  },
): ReadonlyArray<Stepped> => {
  const rows: Array<Stepped> = []
  let state = startOf(changes?.setup)
  let plain = opening
  let scorer = changes === undefined
    ? undefined : scoreFrom(setupOf(changes.setup))
  const next = (seed: number, index: number, prefix?: EncodedGameEvent) => {
    const battingOrders = scorer === undefined
      ? orders : scorerOrders(scorer.lineups)
    const generated = () => scorer !== undefined && seed % 5 === 0
      ? generatedChange(seed, index, scorer)
      : eventFor(seed, plain, battingOrders)
    const event = typed(prefix ?? generated())
    const reference = refAt(index)
    const effective: EffectiveEvent<GameEvent> = {
      ref: reference,
      event,
      versions: [reference.version],
    }
    const givenBefore = JSON.stringify(state)
    const result = step(state, effective)
    const givenAfter = JSON.stringify(state)
    const scoredAfter = scorer && scoreEvent(scorer, event, reference)
    const plainAfter = scorer === undefined
      ? oracleStep(plain, battingOrders, event) : scoredAfter?.plain
    rows.push({
      event: effective,
      before: state,
      result,
      givenBefore,
      givenAfter,
      plainBefore: plain,
      plainAfter,
      ordersBefore: battingOrders,
      scoredAfter,
    })
    if (Result.isSuccess(result)) state = result.success.after
    if (plainAfter !== undefined) plain = plainAfter
    if (scoredAfter !== undefined) scorer = scoredAfter
  }
  const prefix = changes?.prefix ?? []
  prefix.forEach((event, index) => { next(0, index, event) })
  script.forEach((seed, index) => { next(seed, prefix.length + index) })
  return rows
}
