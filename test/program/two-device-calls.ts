import { assert } from "@effect/vitest"
import { Effect, Exit } from "effect"
import type { State } from "./save-search.ts"
import type { Device, Trouble, twoDeviceFiles } from "./two-device-files.ts"

type Build = ReturnType<typeof twoDeviceFiles>
type Simulation = Effect.Success<Build>
type Program = Simulation["program"]
type Snapshot = Effect.Success<Simulation["stateAfter"]>
interface Observation {
  readonly actual: Snapshot
  readonly writes: Simulation["writes"]
  readonly attempts: Simulation["attempts"]
}

// The file and the complete held value are determined by their exact texts.
// Identical local calls share the raw observation from Program. The search
// still checks that observation against the model of each world it visits.
// Within the same local state, two calls to the same method share an answer
// only when their arguments serialize to the same JSON. That comparison is
// exact while every field of a ScorerIntent and a GameEntry survives JSON.stringify.
export const memoizedProgram = () => {
  const propose = remember<Program["proposeAct"]>()
  const commit = remember<Program["commitAct"]>()
  const send = remember<Program["handoffFile"]>()
  const receive = remember<Program["receiveGame"]>()
  const texts = new Map<string, number>()
  const textKey = (text: string | undefined) => {
    if (text === undefined) return undefined
    const index = texts.get(text) ?? texts.size
    texts.set(text, index)
    return index
  }

  return (state: State, device: Device, trouble: Trouble | undefined, build: Build) => {
    const local = [device, textKey(state.file), textKey(state.modelHeld), state.nextIdentifier, trouble]
    let observed: Observation | undefined
    const capture = (observation: Observation) => { observed = observation }
    const program: Pick<Program, "proposeAct" | "commitAct" | "receiveGame" | "handoffFile"> = {
      proposeAct: (...args) => propose(
        JSON.stringify([local, args]), build, (real) => real.proposeAct(...args), capture,
      ),
      commitAct: (...args) => commit(
        JSON.stringify([local, args]), build, (real) => real.commitAct(...args), capture,
      ),
      handoffFile: (id) => send(
        JSON.stringify([local, id]), build, (real) => real.handoffFile(id), capture,
      ),
      receiveGame: (text) => receive(
        JSON.stringify([local, textKey(text)]), build, (real) => real.receiveGame(text), capture,
      ),
    }
    const observation = () => {
      assert(observed !== undefined, "the Program call returned without an observation")
      return observed
    }
    return {
      program,
      get writes() { return observation().writes },
      get attempts() { return observation().attempts },
      stateAfter: Effect.sync(() => observation().actual),
    }
  }
}

type Call = Program["proposeAct" | "commitAct" | "receiveGame" | "handoffFile"]

const remember = <Method extends Call>() => {
  type Success = Effect.Success<ReturnType<Method>>
  type Failure = Effect.Error<ReturnType<Method>>
  const known = new Map<string, Observation & { readonly answer: Exit.Exit<Success, Failure> }>()
  return Effect.fnUntraced(function* (
    key: string, build: Build, request: (program: Program) => Effect.Effect<Success, Failure>,
    capture: (snapshot: Observation) => void,
  ) {
    const found = known.get(key)
    if (found !== undefined) {
      capture(found)
      return yield* found.answer
    }
    const real = yield* build
    return yield* Effect.onExit(request(real.program), (answer) =>
      Effect.map(real.stateAfter, (actual) => {
        const observation = { actual, answer, writes: real.writes, attempts: real.attempts }
        known.set(key, observation)
        capture(observation)
      }))
  })
}
