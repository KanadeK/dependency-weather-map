import { describe, expect, it } from 'vitest';

import {
  buildDependencyGraph,
  calculateGraphMetrics,
  shortestDependencyPath,
} from '../../src/core/graph';
import type { EcosystemSnapshot } from '../../src/core/model';

const disconnected: EcosystemSnapshot = {
  schemaVersion: '1.0',
  source: 'requirements',
  sourceFile: 'requirements.txt',
  rootId: 'root:sample@workspace',
  packages: [
    {
      id: 'root:sample@workspace',
      name: 'sample',
      version: null,
      direct: false,
      kind: 'root',
      dependencies: ['pkg:reachable@1.0.0'],
    },
    {
      id: 'pkg:reachable@1.0.0',
      name: 'reachable',
      version: '1.0.0',
      direct: true,
      kind: 'production',
      dependencies: [],
    },
    {
      id: 'pkg:detached@1.0.0',
      name: 'detached',
      version: '1.0.0',
      direct: false,
      kind: 'transitive',
      dependencies: [],
    },
  ],
};

describe('dependency graph utilities', () => {
  it('reports unreachable depth and missing targets without fabricating a path', () => {
    const graph = buildDependencyGraph(disconnected);
    const metrics = calculateGraphMetrics(disconnected, graph);

    expect(metrics['pkg:detached@1.0.0']?.depth).toBeNull();
    expect(shortestDependencyPath(disconnected, 'pkg:detached@1.0.0')).toBeNull();
    expect(shortestDependencyPath(disconnected, 'pkg:missing@1.0.0')).toBeNull();
  });

  it('keeps graph edges directed from dependents to dependencies', () => {
    const graph = buildDependencyGraph(disconnected);

    expect(graph.hasDirectedEdge('root:sample@workspace', 'pkg:reachable@1.0.0')).toBe(true);
    expect(graph.hasDirectedEdge('pkg:reachable@1.0.0', 'root:sample@workspace')).toBe(false);
  });
});
