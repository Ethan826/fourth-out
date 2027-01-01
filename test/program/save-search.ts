import { assert } from "@effect/vitest"
import { Effect, Exit, Fiber, HashMap, Option, Predicate, Result } from "effect"
import type { GameEntry } from "../../src/domain/game-ledger.ts"
import type { DeviceId } from "../../src/domain/ledger.ts"
import { PitchOutcome } from "../../src/domain/pitch.ts"
import { SavedKind } from "../../src/domain/saved-game.ts"
import type { decideCommit } from "../../src/features/save-act.ts"
import type { OpenGames } from "../../src/program/game-session.ts"
import { thrown } from "../features/propose-fixtures.ts"
import { buildProgram, gameId, initialText, takenProposal } from "./fixtures.ts"
import { assertSaved, memoizedFold, memoizedProposer, writtenCopies } from "./save-oracle.ts"
import { recover } from "./save-recovery.ts"
import { simulate, type Simulation } from "./save-simulation.ts"

export interface SearchBounds {
  readonly depth: number
  readonly taps: number
  readonly proposalsPerTap: number
  readonly troubles: number
}

export interface SearchFaults {
  readonly repeatIdentifier?: boolean
  readonly earlier?: (identifiers: ReadonlyArray<DeviceId>) => ReadonlyArray<DeviceId>
  readonly commit?: typeof decideCommit
  readonly skipComparison?: boolean
  readonly unclearIsSaved?: boolean
  readonly useHeldText?: boolean
  readonly forgetAfterUnclear?: boolean
}

export interface Issued {
  readonly tap: number
  readonly entry: GameEntry
  readonly on: string
}

interface Tap {
  readonly done: boolean
  readonly retry: Issued | undefined
}

export interface State {
  readonly file: string | undefined
  readonly held: OpenGames
  readonly modelHeld: string | undefined
  readonly copies: ReadonlyMap<string, ReadonlyArray<Issued>>
  readonly issued: ReadonlyArray<Issued>
  readonly taps: ReadonlyArray<Tap>
  readonly nextIdentifier: number
  readonly troubles: number
}

export const writeTroubles = [
  "changed", "not plain", "failed", "not unicode", "unclear before",
  "unclear after", "kill before", "kill after", "lost answer",
] as const
export type WriteTrouble = typeof writeTroubles[number]

export type Move =
  | { readonly kind: "propose"; readonly tap: number }
  | { readonly kind: "commit"; readonly proposal: number; readonly trouble?: WriteTrouble }
  | { readonly kind: "restore"; readonly copy: number }
  | { readonly kind: "restart" | "remove" }

type Program = Effect.Success<ReturnType<typeof buildProgram>>["program"]
type ActSimulation = Pick<Simulation, "publications" | "stateAfter"> & {
  readonly program: Pick<Program, "proposeAct" | "commitAct">
}
const pitch = thrown(PitchOutcome.enums.NoPitch)

export const programSearch = Effect.fnUntraced(function* (
  bounds: SearchBounds, faults: SearchFaults = {},
) {
  const advance = searchStep(faults)
  let frontier: ReadonlyArray<State> = [initialState()]
  const visited = new Set(frontier.map(stateKey))
  let edges = 0
  for (let depth = 0; depth <= bounds.depth; depth += 1) {
    const next: Array<State> = []
    for (const state of frontier) {
      yield* recover(state, advance)
      if (depth === bounds.depth) continue
      for (const move of moves(state, bounds)) {
        const result = yield* advance(state, move)
        edges += 1
        const key = stateKey(result)
        if (visited.has(key)) continue
        visited.add(key)
        next.push(result)
      }
    }
    frontier = next
  }
  return { states: visited.size, edges }
})

export const searchPath = (moves: ReadonlyArray<Move>, faults: SearchFaults) =>
  Effect.reduce(moves, initialState, searchStep(faults))

const waiting: Tap = { done: false, retry: undefined }

const initialState = (): State => ({
  file: initialText, held: HashMap.empty(), modelHeld: undefined,
  copies: new Map([[initialText, []]]), issued: [], taps: [],
  nextIdentifier: 0, troubles: 0,
})

const stateKey = (state: State) => JSON.stringify([
  state.file, state.modelHeld, [...state.copies], state.issued, state.taps,
  state.nextIdentifier, state.troubles,
])

const moves = (state: State, bounds: SearchBounds): ReadonlyArray<Move> => {
  const possible: Array<Move> = []
  const newTap = state.taps.length
  if (newTap < bounds.taps) possible.push({ kind: "propose", tap: newTap })
  state.taps.forEach((tap, index) => {
    const issued = state.issued.filter((item) => item.tap === index)
    if (!tap.done && issued.length < bounds.proposalsPerTap) {
      possible.push({ kind: "propose", tap: index })
    }
  })
  state.issued.forEach((_, proposal) => possible.push({ kind: "commit", proposal }))
  if (state.troubles >= bounds.troubles) return possible
  possible.push({ kind: "restart" }, { kind: "remove" })
  Array.from(state.copies.keys()).forEach((_, copy) => possible.push({ kind: "restore", copy }))
  state.issued.forEach((_, proposal) => {
    writeTroubles.forEach((trouble) => {
      possible.push({ kind: "commit", proposal, trouble })
    })
  })
  return possible
}

// The key of a state leaves out the games that Program holds. Every step checks
// that their text is the model's held text, which the key has.
const searchStep = (faults: SearchFaults) => {
  const advance = uncheckedStep(faults)
  return (state: State, move: Move) => Effect.tap(advance(state, move), (next) =>
    Effect.sync(() => { assertHeld(next) }))
}

const assertHeld = ({ held, modelHeld }: State) => {
  const text = Option.map(HashMap.get(held, gameId), (opened) => opened.text)
  assert(Option.getOrUndefined(text) === modelHeld && HashMap.size(held) <= 1,
    "Program holds a different game from the model")
}

const uncheckedStep = (faults: SearchFaults) => {
  const propose = memoizedProposer()
  const fold = memoizedFold()
  return Effect.fnUntraced(function* (state: State, move: Move) {
    switch (move.kind) {
      case "restart":
        return { ...state, held: HashMap.empty(), modelHeld: undefined, troubles: state.troubles + 1 }
      case "remove":
        return { ...state, file: undefined, troubles: state.troubles + 1 }
      case "restore":
        return restore(state, move.copy)
      case "propose":
        return yield* proposeMove(state, move.tap, yield* simulate(state, faults, propose), faults)
      case "commit":
        return yield* commitMove(state, move, yield* simulate(state, faults, propose, move.trouble), fold)
    }
  })
}

const restore = (state: State, copy: number): State => {
  const text = Array.from(state.copies.keys())[copy]
  assert(text !== undefined, "restored text must come from the file's history")
  return { ...state, file: text, troubles: state.troubles + 1 }
}

export const proposeMove = Effect.fnUntraced(function* (
  state: State, tap: number, simulation: ActSimulation, faults: SearchFaults,
) {
  const previous = state.taps[tap] ?? waiting
  const earlier = state.issued.filter((issue) => issue.tap === tap).map(({ entry }) => entry.id.device)
  const remembered = faults.forgetAfterUnclear && previous.retry !== undefined ? [] : earlier
  const given = faults.earlier?.(remembered) ?? remembered
  const answer = yield* Effect.result(simulation.program.proposeAct(gameId, pitch, given))
  const actual = yield* simulation.stateAfter
  const opened = state.modelHeld ?? state.file
  const next = {
    ...state, ...actual, modelHeld: opened,
    taps: setTap(state, tap, previous),
  }
  assert(simulation.publications.length === 0, "proposing must make no write")
  if (Result.isFailure(answer)) {
    if (Predicate.isTagged(answer.failure, "SaveUnclear")) return { ...next, modelHeld: undefined }
    assert(Predicate.isTagged(answer.failure, "GameNotFound") && state.file === undefined,
      "the pitch must reach an open game whenever its file is present")
    return next
  }
  if (Predicate.isTagged(answer.success, SavedKind.enums.AlreadySaved)) {
    assertSaved(state, actual.file, tap, answer.success.entry)
    return { ...next, taps: setTap(next, tap, { ...previous, done: true }) }
  }
  assert(opened !== undefined, "a proposal needs a held text")
  const issue = { tap, entry: takenProposal(answer.success), on: opened }
  return {
    ...next, issued: [...state.issued, issue],
    taps: setTap(next, tap, { ...previous, retry: issue }),
  }
})

export const commitMove = Effect.fnUntraced(function* (
  state: State, move: Extract<Move, { readonly kind: "commit" }>,
  simulation: ActSimulation, fold: ReturnType<typeof memoizedFold>,
) {
  const issue = state.issued[move.proposal]
  assert(issue !== undefined, "a request must carry an issued proposal")
  const request = Effect.result(simulation.program.commitAct(gameId, pitch, issue.entry))
  const answer = yield* (move.trouble === "kill before" || move.trouble === "kill after"
    ? Effect.flatMap(Effect.forkChild(request, { startImmediately: true }), Fiber.await)
    : Effect.exit(request))
  const actual = yield* simulation.stateAfter
  const opened = state.modelHeld ?? state.file
  const copies = writtenCopies(state, issue, simulation.publications, fold)
  const next = {
    ...state, ...actual, copies,
    modelHeld: simulation.publications.length === 0 ? opened : actual.file,
    troubles: move.trouble === undefined ? state.troubles : state.troubles + 1,
  }
  if (Exit.isFailure(answer)) {
    assert(move.trouble === "kill before" || move.trouble === "kill after", "only a kill interrupts")
    return markRetry({ ...next, modelHeld: undefined }, issue)
  }
  return recordCommitAnswer(next, issue, answer.value, simulation.publications.length, move.trouble)
})

const recordCommitAnswer = (
  state: State, issue: Issued,
  answer: Result.Result<
    Effect.Success<ReturnType<Program["commitAct"]>>,
    Effect.Error<ReturnType<Program["commitAct"]>>
  >,
  writes: number, trouble: WriteTrouble | undefined,
): State => {
  if (Result.isFailure(answer)) {
    if (Predicate.isTagged(answer.failure, "SaveUnclear")) return markRetry({ ...state, modelHeld: undefined }, issue)
    if (Predicate.isTagged(answer.failure, "ViewOutOfDate")) {
      assert(writes === 0, "an out-of-date view wrote a file")
      return { ...state, taps: setTap(state, issue.tap, { ...state.taps[issue.tap] ?? waiting, retry: undefined }) }
    }
    if (Predicate.isTagged(answer.failure, "IdentifierTaken") ||
      Predicate.isTagged(answer.failure, "ProposalDiffers") ||
      Predicate.isTagged(answer.failure, "GameDoesNotFold") ||
      Predicate.isTagged(answer.failure, "NotSaved")) return markRetry(state, issue)
    assert(Predicate.isTagged(answer.failure, "GameNotFound") && state.file === undefined,
      "a missing file is the only open refusal in this search")
    return markRetry(state, issue)
  }
  assertSaved(state, state.file, issue.tap, issue.entry)
  if (trouble === "lost answer") return markRetry(state, issue)
  return { ...state, taps: setTap(state, issue.tap, { done: true, retry: undefined }) }
}

const markRetry = (state: State, issue: Issued): State => ({
  ...state, taps: setTap(state, issue.tap, { ...state.taps[issue.tap] ?? waiting, retry: issue }),
})

const setTap = (state: State, tap: number, value: Tap): ReadonlyArray<Tap> => {
  const taps = [...state.taps]
  taps[tap] = value
  return taps
}
