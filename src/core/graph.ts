import { DirectedGraph } from 'graphology';

import type { EcosystemSnapshot, GraphMetric } from './model';

export function buildDependencyGraph(snapshot: EcosystemSnapshot): DirectedGraph {
  const graph = new DirectedGraph({ allowSelfLoops: false });
  const knownIds = new Set(snapshot.packages.map((item) => item.id));

  for (const packageNode of snapshot.packages) {
    graph.addNode(packageNode.id);
  }

  for (const packageNode of snapshot.packages) {
    for (const dependencyId of packageNode.dependencies) {
      if (
        dependencyId !== packageNode.id &&
        knownIds.has(dependencyId) &&
        !graph.hasEdge(packageNode.id, dependencyId)
      ) {
        graph.addDirectedEdge(packageNode.id, dependencyId);
      }
    }
  }

  return graph;
}

function inboundAncestors(graph: DirectedGraph, nodeId: string): Set<string> {
  const visited = new Set<string>();
  const queue = [nodeId];
  let cursor = 0;

  while (cursor < queue.length) {
    const current = queue[cursor];
    cursor += 1;
    if (!current) continue;

    const neighbors: string[] = [];
    graph.forEachInNeighbor(current, (neighbor) => {
      neighbors.push(neighbor);
    });
    for (const neighbor of neighbors.sort()) {
      if (!visited.has(neighbor)) {
        visited.add(neighbor);
        queue.push(neighbor);
      }
    }
  }

  visited.delete(nodeId);
  return visited;
}

function depthsFromRoot(graph: DirectedGraph, rootId: string): Map<string, number> {
  const depths = new Map<string, number>([[rootId, 0]]);
  const queue = [rootId];
  let cursor = 0;

  while (cursor < queue.length) {
    const current = queue[cursor];
    cursor += 1;
    if (!current) continue;

    const currentDepth = depths.get(current) ?? 0;
    const neighbors: string[] = [];
    graph.forEachOutNeighbor(current, (neighbor) => {
      neighbors.push(neighbor);
    });
    for (const neighbor of neighbors.sort()) {
      if (!depths.has(neighbor)) {
        depths.set(neighbor, currentDepth + 1);
        queue.push(neighbor);
      }
    }
  }

  return depths;
}

export function calculateGraphMetrics(
  snapshot: EcosystemSnapshot,
  graph = buildDependencyGraph(snapshot),
): Record<string, GraphMetric> {
  const depths = depthsFromRoot(graph, snapshot.rootId);
  const denominator = Math.max(1, graph.order - 1);
  const directIds = new Set(snapshot.packages.filter((item) => item.direct).map((item) => item.id));
  const metrics: Record<string, GraphMetric> = {};

  for (const nodeId of graph.nodes().sort()) {
    const dependentCount = inboundAncestors(graph, nodeId).size;
    const upstreamShare = dependentCount / denominator;
    const directBonus = directIds.has(nodeId) ? 25 : 0;
    const criticality =
      nodeId === snapshot.rootId ? 0 : Math.min(100, upstreamShare * 75 + directBonus);
    metrics[nodeId] = {
      criticality: Math.round(criticality * 10) / 10,
      dependentCount,
      depth: depths.get(nodeId) ?? null,
    };
  }

  return metrics;
}

export function shortestDependencyPath(
  snapshot: EcosystemSnapshot,
  targetId: string,
): string[] | null {
  const byId = new Map(snapshot.packages.map((item) => [item.id, item]));
  if (!byId.has(targetId)) {
    return null;
  }

  const queue = [snapshot.rootId];
  const visited = new Set<string>([snapshot.rootId]);
  const parent = new Map<string, string>();
  let cursor = 0;

  while (cursor < queue.length) {
    const current = queue[cursor];
    cursor += 1;
    if (!current) continue;

    if (current === targetId) {
      const path = [current];
      let child = current;
      while (parent.has(child)) {
        const predecessor = parent.get(child);
        if (!predecessor) break;
        path.push(predecessor);
        child = predecessor;
      }
      return path.reverse();
    }

    const dependencies = [...(byId.get(current)?.dependencies ?? [])].sort();
    for (const dependencyId of dependencies) {
      if (!visited.has(dependencyId)) {
        visited.add(dependencyId);
        parent.set(dependencyId, current);
        queue.push(dependencyId);
      }
    }
  }

  return null;
}
