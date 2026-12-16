// Every change plain code can try on everything reachable from a value
// (review finding mxpj4fk4-mj5dpp:F2). The walk follows own properties
// and the getters objects inherit from their classes, so it reaches what
// a writable alias, a property assignment or an array or record that a
// getter returned would reach. Each change goes through `Reflect`, which
// reports a refused change as `false` instead of throwing, so one refusal
// does not stop the others.
import { Predicate } from "effect"

/** An object the walk can change: any non-null object or array. */
type Target = object

/** Whether a value is an object or array the walk visits. */
const isTarget = (value: unknown): value is Target =>
  Predicate.isObjectOrArray(value)

/** Whether a prototype belongs to the language rather than to a class. */
const isBuiltIn = (proto: object): boolean =>
  proto === Object.prototype || proto === Array.prototype

/** The getter names `value` inherits from its classes' prototypes. */
const inheritedGetters = (value: Target): ReadonlyArray<PropertyKey> => {
  const names: Array<PropertyKey> = []
  let proto: object | null = Reflect.getPrototypeOf(value)
  while (proto !== null && !isBuiltIn(proto)) {
    const owner = proto
    names.push(
      ...Reflect.ownKeys(owner).filter(
        (key) => Reflect.getOwnPropertyDescriptor(owner, key)?.get !== undefined,
      ),
    )
    proto = Reflect.getPrototypeOf(owner)
  }
  return names
}

/** The names the walk reads on `value`: its own keys and its getters. */
const namesOf = (value: Target): ReadonlyArray<PropertyKey> => [
  ...Reflect.ownKeys(value),
  ...inheritedGetters(value),
]

/** What reading `name` on `value` gives, running a getter if it is one. */
const valueAt = (value: Target, name: PropertyKey): unknown =>
  Reflect.get(value, name)

/** Every object reachable from `roots`, each once. */
const reachable = (roots: ReadonlyArray<unknown>): ReadonlyArray<Target> => {
  const seen = new Set<Target>()
  const pending: Array<unknown> = [...roots]
  while (pending.length > 0) {
    const next = pending.pop()
    if (isTarget(next) && !seen.has(next)) {
      seen.add(next)
      const value = next
      pending.push(...namesOf(value).map((name) => valueAt(value, name)))
    }
  }
  return [...seen]
}

/** A value to write over `name`: 0 for a length, else an empty object. */
const junkFor = (name: PropertyKey): unknown => (name === "length" ? 0 : {})

/**
 * Tries, on one object, to overwrite, redefine and delete each name the
 * walk reads, to shadow each getter with a plain value, and to add an
 * element or a key.
 */
const tamperWith = (value: Target): void => {
  namesOf(value).forEach((name) => {
    Reflect.set(value, name, junkFor(name))
    Reflect.defineProperty(value, name, { value: junkFor(name) })
    Reflect.deleteProperty(value, name)
  })
  Reflect.set(value, Array.isArray(value) ? String(value.length) : "added", {})
}

/** Tries every change on everything reachable from `roots`. */
export const tamperWithAll = (roots: ReadonlyArray<unknown>): void => {
  reachable(roots).forEach(tamperWith)
}

/** How many objects are reachable from `roots`, for a test that the walk reaches. */
export const reachableCount = (roots: ReadonlyArray<unknown>): number =>
  reachable(roots).length
