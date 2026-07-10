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
}

/**
 * Single-source shortest path (by duration) from `sourceNode` to every node
 * in `targetNodes`, using an early-exit once all targets are settled.
 * Returns a map from target node id to the best result found (missing entries
 * mean unreachable).
 */
export function shortestPathsToTargets(
  adjacency: Map<number, AdjacencyEdge[]>,
  sourceNode: number,
  targetNodes: number[],
): Map<number, DijkstraResult> {
  const remaining = new Set(targetNodes);
  const results = new Map<number, DijkstraResult>();

  if (remaining.has(sourceNode)) {
    results.set(sourceNode, { distanceMeters: 0, durationSeconds: 0 });
    remaining.delete(sourceNode);
  }
  if (remaining.size === 0) return results;

  const bestDuration = new Map<number, number>();
  const bestDistance = new Map<number, number>();
  bestDuration.set(sourceNode, 0);
  bestDistance.set(sourceNode, 0);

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
        bestDistance.set(edge.to, (bestDistance.get(node) ?? 0) + edge.distanceMeters);
        heap.push(candidateDuration, edge.to);
      }
    }
  }

  return results;
}
