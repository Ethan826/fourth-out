// The inventory of closed vocabularies that claim V1 checks
// (test/domain/vocabularies.test.ts; design section 14; coordinator
// ruling F1): each vocabulary object, the module that defines it, and
// whether it spreads the values of `Bases`.
import { Record as Rec } from "effect"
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
  ThirdOutKinds,
} from "../../src/domain/plays.ts"
import {
  FieldingPositions,
  SubstitutionRoles,
} from "../../src/domain/positions.ts"

/** A vocabulary object, its module, and the values it takes from `Bases`. */
export interface Vocabulary {
  readonly values: Readonly<Record<string, string>>
  readonly module: string
  readonly spread: boolean
}

const ledger = "src/domain/ledger.ts"
const events = "src/domain/events.ts"
const game = "src/domain/game.ts"
const bases = "src/domain/bases.ts"
const positions = "src/domain/positions.ts"
const pitch = "src/domain/pitch.ts"
const plays = "src/domain/plays.ts"

/** A vocabulary that owns all its values. */
const own = (
  values: Readonly<Record<string, string>>,
  module: string,
): Vocabulary => ({ values, module, spread: false })

/** A vocabulary that spreads the values of `Bases` into its own. */
const spreading = (
  values: Readonly<Record<string, string>>,
  module: string,
): Vocabulary => ({ values, module, spread: true })

/** Each vocabulary, from the module the test imported it from. */
export const vocabularies: Readonly<Record<string, Vocabulary>> = {
  EntryKinds: own(EntryKinds, ledger),
  RetractionCauses: own(RetractionCauses, ledger),
  ReferenceRoles: own(ReferenceRoles, ledger),
  GameEventKinds: own(GameEventKinds, events),
  Teams: own(Teams, game),
  Halves: own(Halves, game),
  RulesProfiles: own(RulesProfiles, game),
  CallReasons: own(CallReasons, game),
  IllegalLineupReasons: own(IllegalLineupReasons, game),
  Bases: own(Bases, bases),
  PlateBases: spreading(PlateBases, bases),
  RunnerOrigins: spreading(RunnerOrigins, bases),
  DestinationKinds: own(DestinationKinds, bases),
  FieldingPositions: own(FieldingPositions, positions),
  SubstitutionRoles: own(SubstitutionRoles, positions),
  PitchOutcomes: own(PitchOutcomes, pitch),
  CountEffects: own(CountEffects, pitch),
  PendingResults: own(PendingResults, pitch),
  RunnerPlayKinds: own(RunnerPlayKinds, plays),
  RunnerPlayTimings: own(RunnerPlayTimings, plays),
  BatterResults: own(BatterResults, plays),
  BattedBallTypes: own(BattedBallTypes, plays),
  PlayMarks: own(PlayMarks, plays),
  ThirdOutKinds: own(ThirdOutKinds, plays),
  RunMarks: own(RunMarks, plays),
  RbiMarks: own(RbiMarks, plays),
}

/** The strings a vocabulary owns: all its values but those from `Bases`. */
export const ownedBy = ({
  values,
  spread,
}: Vocabulary): ReadonlyArray<string> => {
  const baseValues: ReadonlyArray<string> = Rec.values(Bases)
  return spread
    ? Rec.values(values).filter((value) => !baseValues.includes(value))
    : Rec.values(values)
}
