/**
 * The cycles among resolved references (design section 6.3, check 2),
 * found as strongly connected components of the reference graph (Tarjan
 * 1972; here Effect's `Graph.stronglyConnectedComponents`, Kosaraju's
 * algorithm, which finds the same components; coordinator ruling F1).
 */
import { Array as Arr, Graph, HashMap, HashSet, Option, pipe } from "effect"
import {
  EntryIdOrder,
  type EntryId,
  type ReferenceRole,
} from "../domain/ledger.ts"
import { keyOf } from "./ledger-index.ts"
import type { Reference } from "./references.ts"

/** The graph of identifiers and their resolved references. */
type ReferenceGraph = Graph.DirectedGraph<EntryId, ReferenceRole>

/** Each identifier's key, with the index of its node. */
type NodeIndices = HashMap.HashMap<string, Graph.NodeIndex>

/** A reference's edge as plain data, before it has an edge index. */
interface Link {
  readonly source: Graph.NodeIndex
  readonly target: Graph.NodeIndex
  readonly data: ReferenceRole
}

/**
 * The cycles among the resolved references between `ids`: the strongly
 * connected components with more than one member, or with a reference
 * from a member to itself. Each is listed in the order of identifiers.
 */
export const cyclesAmong = (
  ids: ReadonlyArray<EntryId>,
  resolved: ReadonlyArray<Reference>,
): ReadonlyArray<Arr.NonEmptyReadonlyArray<EntryId>> => {
  const graph = referenceGraph(ids, resolved)
  const selfReferring = HashSet.fromIterable(
    Arr.map(Arr.filter(resolved, isSelfReference), referenceSource),
  )
  return pipe(
    Graph.stronglyConnectedComponents(graph),
    Arr.map(membersIn(graph)),
    Arr.filter(isCycleAmong(selfReferring)),
    Arr.map(sortedMembers),
    Arr.filter(Arr.isArrayNonEmpty),
  )
}

/** Whether a reference names its own entry. */
const isSelfReference = (reference: Reference): boolean =>
  keyOf(reference.from) === keyOf(reference.to)

/** The key of the entry a reference comes from. */
const referenceSource = (reference: Reference): string => keyOf(reference.from)

/** The identifiers of a component's node indices in `graph`. */
const membersIn =
  (graph: ReferenceGraph) =>
  (component: ReadonlyArray<Graph.NodeIndex>): ReadonlyArray<EntryId> =>
    Arr.getSomes(Arr.map(component, nodeIn(graph)))

/** The identifier at a node index of `graph`. */
const nodeIn =
  (graph: ReferenceGraph) =>
  (index: Graph.NodeIndex): Option.Option<EntryId> =>
    Graph.getNode(graph, index)

/**
 * Whether a component is a cycle: more than one member, or one member
 * that refers to itself (a key in `selfReferring`).
 */
const isCycleAmong =
  (selfReferring: HashSet.HashSet<string>) =>
  (members: ReadonlyArray<EntryId>): boolean =>
    Arr.length(members) > 1 || Arr.some(members, isKeyIn(selfReferring))

/** Whether an identifier's key is in `keys`. */
const isKeyIn =
  (keys: HashSet.HashSet<string>) =>
  (id: EntryId): boolean =>
    HashSet.has(keys, keyOf(id))

/** A component's members in the order of identifiers. */
const sortedMembers = (members: ReadonlyArray<EntryId>): Array<EntryId> =>
  Arr.sort(members, EntryIdOrder)

/**
 * The graph with a node for each identifier and an edge for each resolved
 * reference between them, built as plain data with no mutation (Effect's
 * `Graph.fromSnapshot`). Node `i` is the `i`th identifier and edge `j`
 * the `j`th link, so the indices rise strictly and every edge's ends are
 * nodes, as a snapshot requires.
 */
const referenceGraph = (
  ids: ReadonlyArray<EntryId>,
  resolved: ReadonlyArray<Reference>,
): ReferenceGraph => {
  const indices: NodeIndices = HashMap.fromIterable(Arr.map(ids, keyedIndex))
  return Graph.fromSnapshot({
    type: "directed",
    nodes: Arr.map(ids, indexedNode),
    edges: Arr.map(Arr.getSomes(Arr.map(resolved, linkIn(indices))), indexed),
  })
}

/** An identifier's key, with its position as the index of its node. */
const keyedIndex = (id: EntryId, index: number) => [keyOf(id), index] as const

/** An identifier as the node at its position. */
const indexedNode = (data: EntryId, index: number) => ({ index, data })

/** A link as the edge at its position. */
const indexed = (link: Link, index: number) => ({ index, ...link })

/** A reference's link, when both of its ends have nodes. */
const linkIn =
  (indices: NodeIndices) =>
  (reference: Reference): Option.Option<Link> =>
    pipe(
      Option.all([
        HashMap.get(indices, keyOf(reference.from)),
        HashMap.get(indices, keyOf(reference.to)),
      ]),
      Option.map(linkLabelled(reference.role)),
    )

/** The link between two node indices, labelled with `role`. */
const linkLabelled =
  (role: ReferenceRole) =>
  ([source, target]: readonly [Graph.NodeIndex, Graph.NodeIndex]): Link => ({
    source,
    target,
    data: role,
  })
