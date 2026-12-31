/** Bun's native launcher for the simultaneous lock contenders. */
declare const Bun: {
  readonly spawn: (
    command: ReadonlyArray<string>,
    options: {
      readonly stdin: "pipe"
      readonly stdout: "ignore"
      readonly stderr: "inherit"
      readonly ipc: (message: unknown) => void
      readonly onExit: () => void
    },
  ) => {
    readonly stdin: {
      readonly write: (text: string) => number
      readonly flush: () => number
    }
    readonly exitCode: number | null
    readonly signalCode: string | null
    readonly exited: PromiseLike<number>
    readonly kill: (signal: "SIGKILL") => void
  }
}
