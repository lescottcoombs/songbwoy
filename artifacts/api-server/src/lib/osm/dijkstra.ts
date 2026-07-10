import { type AdjacencyEdge } from "./graph";

/** Binary min-heap keyed by a numeric priority. */
class MinHeap<T> {
  private heap: { priority: number; value: T }[] = [];

  get size(): number {
    return this.heap.length;
  }

  push(priority: number, value: T): void {
    this.heap.push({ priority, value });
    let i = this.heap.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.heap[parent].priority <= this.heap[i].priority) break;
      [this.heap[parent], this.heap[i]] = [this.heap[i], this.heap[parent]];
      i = parent;
    }
  }

  pop(): { priority: number; value: T } | undefined {
    if (this.heap.length === 0) return undefined;
    const top = this.heap[0];
    const last = this.heap.pop()!;
    if (this.heap.length > 0) {
      this.heap[0] = last;
      let i = 0;
      const n = this.heap.length;
      for (;;) {
        const left = i * 2 + 1;
        const right = i * 2 + 2;
        let smallest = i;
        if (left < n && this.heap[left].priority < this.heap[smallest].priority) smallest = left;
        if (right < n && this.heap[right].priority < this.heap[smallest].priority) smallest = right;
        if (smallest === i) break;
        [this.heap[smallest], this.heap[i]] = [this.heap[i], this.heap[smallest]];
        i = smallest;
      }
    }
    return top;
  }
}

export interface DijkstraResult {
  distanceMeters: number;
  durationSeconds: number;
  /** True if the best-known path to this node used at least one ferry leg. */
  viaFerry: boolean;
}

interface PredecessorEntry {
  from: number;
  isFerry: boolean;
  distanceMeters: number;
  durationSeconds: number;
}

export interface ShortestPathsOutput {
  results: Map<number, DijkstraResult>;
  predecessor: Map<number, PredecessorEntry>;
}

/**
 * Single-source shortest path (by duration) from `sourceNode` to every node
 * in `targetNodes`, using an early-exit once all targets are settled.
 * Also records predecessors so a full route (node-by-node path, including
 * which segments were ferry crossings) can be reconstructed for any target
 * via `reconstructPath`.
 */
export function shortestPathsToTargets(
  adjacency: Map<number, AdjacencyEdge[]>,
  sourceNode: number,
  targetNodes: number[],
): ShortestPathsOutput {
  const remaining = new Set(targetNodes);
  const results = new Map<number, DijkstraResult>();
  const predecessor = new Map<number, PredecessorEntry>();

  if (remaining.has(sourceNode)) {
    results.set(sourceNode, { distanceMeters: 0, durationSeconds: 0, viaFerry: false });
    remaining.delete(sourceNode);
  }
  if (remaining.size === 0) return { results, predecessor };

  const bestDuration = new Map<number, number>();
  const bestDistance = new Map<number, number>();
  const bestViaFerry = new Map<number, boolean>();
  bestDuration.set(sourceNode, 0);
  bestDistance.set(sourceNode, 0);
  bestViaFerry.set(sourceNode, false);

  const heap = new MinHeap<number>();
  heap.push(0, sourceNode);

  while (heap.size > 0) {
    const top = heap.pop()!;
    const node = top.value;
    const duration = top.priority;

    if (duration > (bestDuration.get(node) ?? Infinity)) continue;

    if (remaining.has(node)) {
      results.set(node, {
        distanceMeters: bestDistance.get(node) ?? 0,
        durationSeconds: duration,
        viaFerry: bestViaFerry.get(node) ?? false,
      });
      remaining.delete(node);
      if (remaining.size === 0) break;
    }

    const edges = adjacency.get(node);
    if (!edges) continue;
    for (const edge of edges) {
      const candidateDuration = duration + edge.durationSeconds;
      const currentBest = bestDuration.get(edge.to) ?? Infinity;
      if (candidateDuration < currentBest) {
        bestDuration.set(edge.to, candidateDuration);
        const candidateDistance = (bestDistance.get(node) ?? 0) + edge.distanceMeters;
        bestDistance.set(edge.to, candidateDistance);
        const candidateViaFerry = (bestViaFerry.get(node) ?? false) || Boolean(edge.isFerry);
        bestViaFerry.set(edge.to, candidateViaFerry);
        predecessor.set(edge.to, {
          from: node,
          isFerry: Boolean(edge.isFerry),
          distanceMeters: edge.distanceMeters,
          durationSeconds: edge.durationSeconds,
        });
        heap.push(candidateDuration, edge.to);
      }
    }
  }

  return { results, predecessor };
}

export interface ReconstructedPath {
  nodeIds: number[];
  /** Index i is true if the edge from nodeIds[i] to nodeIds[i+1] is a ferry leg. */
  segmentIsFerry: boolean[];
  segmentDistanceMeters: number[];
  segmentDurationSeconds: number[];
}

/** Walks the predecessor chain from `target` back to `source` to build a full route. */
export function reconstructPath(
  predecessor: Map<number, PredecessorEntry>,
  sourceNode: number,
  targetNode: number,
): ReconstructedPath | null {
  if (sourceNode === targetNode) {
    return { nodeIds: [sourceNode], segmentIsFerry: [], segmentDistanceMeters: [], segmentDurationSeconds: [] };
  }

  const nodeIds: number[] = [targetNode];
  const segmentIsFerry: boolean[] = [];
  const segmentDistanceMeters: number[] = [];
  const segmentDurationSeconds: number[] = [];

  let current = targetNode;
  let guard = 0;
  while (current !== sourceNode) {
    const entry = predecessor.get(current);
    if (!entry) return null; // broken/unreachable chain
    segmentIsFerry.push(entry.isFerry);
    segmentDistanceMeters.push(entry.distanceMeters);
    segmentDurationSeconds.push(entry.durationSeconds);
    nodeIds.push(entry.from);
    current = entry.from;
    guard++;
    if (guard > 200000) return null; // safety valve against any cycle bug
  }

  nodeIds.reverse();
  segmentIsFerry.reverse();
  segmentDistanceMeters.reverse();
  segmentDurationSeconds.reverse();
  return { nodeIds, segmentIsFerry, segmentDistanceMeters, segmentDurationSeconds };
}
