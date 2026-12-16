// Generated games for the step's properties (coordinator ruling R1, item
// 10). A script is a list of whole numbers; each number picks one event,
// as ./game-events.ts says. Each event's reference has an entry, a
// version and an item that all differ. The driver steps every event: an
// applied one moves the state on, and a refused one leaves it where it
// was. The plain scorer of test/features/step-oracle.ts runs beside it.
import { Result } from "effect"
import type { EffectiveEvent } from "../../src/domain/effective.ts"
import type { GameEvent } from "../../src/domain/events.ts"
import type { Applied, GameState } from "../../src/domain/state.ts"
import { step, type Inconsistency } from "../../src/features/step.ts"
import {
  opening,
  oracleStep,
  type Plain,
} from "../features/step-oracle.ts"
import { eventFor, orders } from "./game-events.ts"
import { ref } from "./ledger.ts"
import { startOf, typed } from "./step.ts"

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
}

/** A reference whose entry, version and item all differ. */
const refAt = (index: number) => ({
  entry: ref(`${String(index + 2)}@A`),
  version: ref(`${String(index + 1002)}@B`),
  item: (index % 3) + 1,
})

/** Every event of a script, stepped from `start`, the plain scorer beside. */
export const playScript = (
  script: ReadonlyArray<number>,
): ReadonlyArray<Stepped> => {
  const rows: Array<Stepped> = []
  let state = startOf()
  let plain = opening
  script.forEach((seed, index) => {
    const event = typed(eventFor(seed, plain))
    const reference = refAt(index)
    const effective: EffectiveEvent<GameEvent> = {
      ref: reference,
      event,
      versions: [reference.version],
    }
    const givenBefore = JSON.stringify(state)
    const result = step(state, effective)
    const givenAfter = JSON.stringify(state)
    const plainAfter = oracleStep(plain, orders, event)
    rows.push({
      event: effective,
      before: state,
      result,
      givenBefore,
      givenAfter,
      plainBefore: plain,
      plainAfter,
    })
    if (Result.isSuccess(result)) state = result.success.after
    if (plainAfter !== undefined) plain = plainAfter
  })
  return rows
}
