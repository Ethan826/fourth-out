declare module "node:crypto" {
  /** Gets exactly `size` bytes from the system's secure random source. */
  export function randomBytes(size: number): Uint8Array
}
