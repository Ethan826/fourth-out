import { Result } from "effect"
import { decodeGameEntry, type EncodedGameEntry } from "../../src/domain/game-ledger.ts"
import { foldLedger } from "../../src/features/fold.ts"
import { boxFour } from "../../test/support/worked/section-13-1.ts"
import { extraInning } from "../../test/support/worked/section-13-6.ts"
import { onPrefixY } from "../../test/support/worked/section-13-9.ts"
import { prepareGame, unpaired } from "./export-check.ts"
import { checkPreparedFile, type FileChecks } from "./export-file.ts"
import type { ExportIO } from "./export-io.ts"

const season = "2023"
const folder = "synthetic"
const name = "2023BAL.EVA"
const fixtures = [
  { id: "BAL202306270", entries: boxFour },
  { id: "BAL202306280", entries: extraInning },
  { id: "BAL202306290", entries: onPrefixY.O },
]

/** Decode and fold a worked-example ledger, then project and encode it. */
export const prepareWorked = (id: string, entries: ReadonlyArray<EncodedGameEntry>) => {
  const decoded = Result.all(entries.map(decodeGameEntry))
  if (Result.isFailure(decoded)) return Result.fail(unpaired(
    id, "projectionRefused:FixtureDecode", String(decoded.failure)))
  const folded = foldLedger(decoded.success)
  if (Result.isFailure(folded)) return Result.fail(unpaired(
    id, "projectionRefused:FixtureFold", folded.failure))
  const day = Number(id.slice(9, 11))
  return prepareGame(folded.success, {
    id, date: { year: Number(season), month: 6, day }, number: 0,
  })
}

/** Run section 13.1, 13.6 and 13.9 O in their own generated season. */
export const checkSynthetic = (io: ExportIO): FileChecks => {
  const team = io.write("data/export/synthetic/TEAM2023",
    "BAL,A,Baltimore,Orioles\nDET,A,Detroit,Tigers\n")
  if (Result.isFailure(team)) return {
    failure: team.failure,
    games: fixtures.map(({ id }) => unpaired(id, team.failure.kind, team.failure)),
  }
  return checkPreparedFile(io, folder, season, name, fixtures.map(({ id }) => id),
    fixtures.map(({ id, entries }) => prepareWorked(id, entries)))
}
