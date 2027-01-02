import { it } from "@effect/vitest"
import {
  aimed, detectsEarlyAnswer, detectsInPlaceWrite, detectsMissingIdentifier,
} from "./crash-aimed.ts"
import { randomTrial } from "./crash-random.ts"
import {
  competingStarts, exchangeAfterKills, externalEdit, failedBodyCleansUp, withheldAnswer,
} from "./crash-recovery-cases.ts"
import type { RequestKind } from "./crash-requests.ts"

// Keep these tests in one file so their child scopes run in turn.
const operations: ReadonlyArray<RequestKind> = ["start", "act", "receive-new", "receive-more"]
const streams: ReadonlyArray<"start" | "act" | "receive-more"> = ["start", "act", "receive-more"]

// These take up to 7.4 s on GitHub's Linux and Mac runners.
// Each of the 15 or 17 boundaries needs a killed child and a fresh retry.
const aimedTimeout = 60_000
for (const kind of operations) {
  it.live(`preserves the exact ${kind} file and retries at every save boundary`, () =>
    aimed(kind), aimedTimeout)
}

// These take up to 9.6 s on GitHub's Linux and Mac runners.
// Each trial needs a fresh writer and a retry for each attempt, with up to
// 120 attempts to interrupt 20 requests.
const randomTimeout = 180_000
for (const kind of streams) {
  it.live(`recovers and retries ${kind} requests after random process kills`, () =>
    randomTrial(kind), randomTimeout)
}

// Each of these takes under 1 s on GitHub's Linux and Mac runners.
// The early-answer, in-place, edit, and cleanup cases need one child each.
// The missing-identifier and withheld-answer cases add one child to retry.
// Contention needs the holder, the refused contender, a reopen, and a retry.
// Exchange kills two children and retries each interrupted request.
const recoveryTimeout = 20_000
it.live("detects an answer sent before publication", detectsEarlyAnswer, recoveryTimeout)
it.live("detects a half-written game file", detectsInPlaceWrite, recoveryTimeout)
it.live("detects a duplicate act when the retry omits the original identifier",
  detectsMissingIdentifier, recoveryTimeout)
it.live("reports an external edit during an opening and reads it on the next call",
  externalEdit, recoveryTimeout)
it.live("retries an answered act after a kill prevented printing its answer",
  withheldAnswer, recoveryTimeout)
it.live("refuses a competing Program until the winning process dies", competingStarts, recoveryTimeout)
it.live("joins unequal copies in both directions after two process kills", exchangeAfterKills, recoveryTimeout)
it.live("reaps a child and removes its folder after a failure in the test body",
  failedBodyCleansUp, recoveryTimeout)
