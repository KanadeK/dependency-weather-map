import healthyLockfile from '../../examples/healthy/package-lock.json?raw';
import healthyMetadata from '../../examples/healthy/metadata.json?raw';
import singlePointLockfile from '../../examples/single-point/package-lock.json?raw';
import singlePointMetadata from '../../examples/single-point/metadata.json?raw';
import versionStormLockfile from '../../examples/version-storm/pnpm-lock.yaml?raw';
import versionStormMetadata from '../../examples/version-storm/metadata.json?raw';

export interface BundledScenario {
  id: 'healthy' | 'single-point' | 'version-storm';
  label: string;
  description: string;
  lockfileName: string;
  lockfileContent: string;
  metadataContent: string;
}

export const BUNDLED_SCENARIOS: readonly BundledScenario[] = [
  {
    id: 'healthy',
    label: 'Healthy harbor',
    description: 'Recent activity, current versions, and distributed maintenance capacity.',
    lockfileName: 'package-lock.json',
    lockfileContent: healthyLockfile,
    metadataContent: healthyMetadata,
  },
  {
    id: 'single-point',
    label: 'Single-point front',
    description: 'Two direct dependencies converge on a small shared maintenance surface.',
    lockfileName: 'package-lock.json',
    lockfileContent: singlePointLockfile,
    metadataContent: singlePointMetadata,
  },
  {
    id: 'version-storm',
    label: 'Version storm',
    description: 'Major-version drift and a release burst meet in central dependencies.',
    lockfileName: 'pnpm-lock.yaml',
    lockfileContent: versionStormLockfile,
    metadataContent: versionStormMetadata,
  },
] as const;

export function bundledScenario(id: BundledScenario['id']): BundledScenario {
  const scenario = BUNDLED_SCENARIOS.find((candidate) => candidate.id === id);
  if (!scenario) {
    throw new Error(`Unknown bundled scenario: ${id}`);
  }
  return scenario;
}
