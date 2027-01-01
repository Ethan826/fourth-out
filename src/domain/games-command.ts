import { Schema } from "effect"

/** The operations supported by the saved-games command. */
export const GamesCommandKind = Schema.Enum({
  List: "GamesList",
  Receive: "GamesReceive",
  Handoff: "GamesHandoff",
  Retrosheet: "GamesRetrosheet",
})
