/**
 * Players (design section 7.8). One type, `PlayerId`, identifies every
 * player in the model, so two players are the same player exactly when
 * their identifiers are equal and names are never compared (claim V2).
 */
import { Schema } from "effect"

/**
 * A player's identifier: the one the scorer or the file uses, such as the
 * Retrosheet identifier `murre001`. A nonempty string, kept exactly as
 * written; two players are one player exactly when these are equal
 * (design section 7.8, claim V2). The identifier annotation gives it a
 * schema node of its own, which `brand` alone does not, so a schema
 * inspection can tell a player's identifier from any other string. The
 * brand holds the bound: only a decoder or `PlayerId.makeOption` makes
 * one (review mxq6fkan-how1ag, F2).
 */
export const PlayerId = Schema.NonEmptyString.pipe(
  Schema.brand("PlayerId"),
).annotate({ identifier: "PlayerId" })

/** A player's identifier. */
export type PlayerId = typeof PlayerId.Type

/**
 * A player's name: nonempty, kept as written, in any script (design
 * section 7.8). Branded so that only a decoder or `PlayerName.makeOption`
 * makes one (review mxq6fkan-how1ag, F2). It never identifies a player.
 */
export const PlayerName = Schema.NonEmptyString.pipe(
  Schema.brand("PlayerName"),
)

/** A player as named on a lineup card or in a substitution. */
export const Player = Schema.Struct({
  /**
   * The scorer's or file's identifier, kept exactly as written. Only this
   * field identifies the player (design section 7.8).
   */
  id: PlayerId,
  /** The player's nonempty name as written on the card or substitution. */
  name: PlayerName,
})

/** A player named on a lineup card or in a substitution. */
export type Player = typeof Player.Type
