import {
  forceCenter,
  forceCollide,
  forceLink,
  forceManyBody,
  forceSimulation,
  type SimulationLinkDatum,
  type SimulationNodeDatum,
} from 'd3';
import { useMemo, type KeyboardEvent } from 'react';

import type { AnalyzedPackage, EcosystemAnalysis, Weather } from '../core/model';

interface LayoutNode extends AnalyzedPackage, SimulationNodeDatum {
  x: number;
  y: number;
}

interface LayoutLink extends SimulationLinkDatum<LayoutNode> {
  source: string | LayoutNode;
  target: string | LayoutNode;
}

interface WeatherMapProps {
  analysis: EcosystemAnalysis;
  selectedId: string;
  onSelect: (packageId: string) => void;
}

const WIDTH = 940;
const HEIGHT = 620;

function hash(value: string): number {
  let result = 2166136261;
  for (const character of value) {
    result ^= character.charCodeAt(0);
    result = Math.imul(result, 16777619);
  }
  return result >>> 0;
}

function initialCoordinate(id: string, axis: 'x' | 'y'): number {
  const seed = hash(`${id}:${axis}`) / 0xffffffff;
  const extent = axis === 'x' ? WIDTH : HEIGHT;
  return extent * (0.2 + seed * 0.6);
}

function layoutAnalysis(analysis: EcosystemAnalysis): {
  nodes: LayoutNode[];
  links: LayoutLink[];
} {
  const nodes: LayoutNode[] = analysis.nodes.map((node) => ({
    ...node,
    x: initialCoordinate(node.id, 'x'),
    y: initialCoordinate(node.id, 'y'),
  }));
  const links: LayoutLink[] = analysis.edges.map((edge) => ({ ...edge }));
  const simulation = forceSimulation(nodes)
    .force(
      'link',
      forceLink<LayoutNode, LayoutLink>(links)
        .id((node) => node.id)
        .distance((link) => {
          const target = typeof link.target === 'string' ? null : link.target;
          return target?.direct ? 104 : 82;
        })
        .strength(0.78),
    )
    .force('charge', forceManyBody().strength(-245))
    .force('center', forceCenter(WIDTH / 2, HEIGHT / 2))
    .force(
      'collision',
      forceCollide<LayoutNode>().radius((node) => 26 + node.criticality * 0.08),
    )
    .stop();

  for (let tick = 0; tick < 220; tick += 1) {
    simulation.tick();
  }

  for (const node of nodes) {
    node.x = Math.max(40, Math.min(WIDTH - 40, node.x));
    node.y = Math.max(40, Math.min(HEIGHT - 40, node.y));
  }

  return { nodes, links };
}

function resolvedNode(value: string | LayoutNode): LayoutNode {
  if (typeof value === 'string') {
    throw new Error(`Graph layout did not resolve node ${value}.`);
  }
  return value;
}

function weatherLabel(weather: Weather): string {
  return {
    clear: 'Clear',
    breezy: 'Breezy',
    rain: 'Rain',
    storm: 'Storm',
  }[weather];
}

function shortName(name: string): string {
  return name.length > 18 ? `${name.slice(0, 16)}…` : name;
}

export function WeatherMap({ analysis, selectedId, onSelect }: WeatherMapProps) {
  const layout = useMemo(() => layoutAnalysis(analysis), [analysis]);
  const selectedPath = useMemo(() => {
    const path = analysis.criticalPaths.find((candidate) => candidate.targetId === selectedId);
    return new Set(path?.packageIds ?? [selectedId]);
  }, [analysis, selectedId]);

  const activate = (event: KeyboardEvent<SVGGElement>, packageId: string) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onSelect(packageId);
    }
  };

  return (
    <div className="map-frame">
      <svg
        className="weather-map"
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-labelledby="weather-map-title weather-map-description"
      >
        <title id="weather-map-title">Dependency risk weather map</title>
        <desc id="weather-map-description">
          Packages are connected by dependency edges. Larger nodes affect more upstream packages.
          Color shows clear, breezy, rain, or storm risk.
        </desc>
        <g className="map-links" aria-hidden="true">
          {layout.links.map((link) => {
            const source = resolvedNode(link.source);
            const target = resolvedNode(link.target);
            const highlighted = selectedPath.has(source.id) && selectedPath.has(target.id);
            return (
              <line
                key={`${source.id}:${target.id}`}
                x1={source.x}
                y1={source.y}
                x2={target.x}
                y2={target.y}
                className={highlighted ? 'map-link map-link-selected' : 'map-link'}
              />
            );
          })}
        </g>
        <g className="map-nodes">
          {layout.nodes.map((node) => {
            const selected = node.id === selectedId;
            const root = node.id === analysis.rootId;
            const radius = root ? 25 : 12 + node.criticality * 0.09;
            return (
              <g
                key={node.id}
                className={`map-node weather-${node.score.weather}${selected ? ' is-selected' : ''}`}
                transform={`translate(${node.x}, ${node.y})`}
                role="button"
                tabIndex={0}
                aria-label={`${node.name}, ${weatherLabel(node.score.weather)}, exposure risk ${node.score.exposureRisk}`}
                aria-pressed={selected}
                onClick={() => onSelect(node.id)}
                onKeyDown={(event) => activate(event, node.id)}
              >
                <circle r={radius + (selected ? 5 : 0)} className="node-halo" />
                <circle r={radius} className="node-core" />
                <text y={radius + 18} textAnchor="middle">
                  {root ? 'PROJECT' : shortName(node.name)}
                </text>
                <title>
                  {node.name} {node.version ?? 'unknown'}: {weatherLabel(node.score.weather)}
                </title>
              </g>
            );
          })}
        </g>
      </svg>
    </div>
  );
}
