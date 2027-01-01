declare module "node:process" {
  /** The test runner's directory and inherited environment. */
  export function cwd(): string
  export const env: Readonly<Record<string, string | undefined>>
}

declare module "node:child_process" {
  /** Captures both UTF-8 streams from the command with a private working path. */
  export function spawnSync(
    command: string,
    args: ReadonlyArray<string>,
    options: {
      readonly cwd: string
      readonly env: Readonly<Record<string, string | undefined>>
      readonly encoding: "utf8"
    },
  ): {
    readonly status: number | null
    readonly stdout: string
    readonly stderr: string
    readonly error?: Error
  }
}
