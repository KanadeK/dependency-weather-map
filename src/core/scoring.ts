import semver from 'semver';

import type { PackageMetadata, PackageScore, ScoreFactor, Weather } from './model';

const MISSING_FIELDS = [
  'latestVersion',
  'lastReleaseAt',
  'lastActivityAt',
  'releasesLast90Days',
  'releasesLast365Days',
  'maintainerCount',
  'archived',
] as const;

const WEIGHTS = {
  maintenance: 0.2,
  staleness: 0.22,
  breakingChange: 0.2,
  releasePressure: 0.13,
  criticality: 0.15,
  uncertainty: 0.1,
} as const;

function clamp(value: number, minimum = 0, maximum = 100): number {
  return Math.min(maximum, Math.max(minimum, value));
}

function round(value: number): number {
  return Math.round(value * 10) / 10;
}

function daysSince(value: string | null, now: Date): number | null {
  if (!value) {
    return null;
  }

  const parsed = new Date(value);
  if (!Number.isFinite(parsed.getTime())) {
    return null;
  }

  return Math.max(0, (now.getTime() - parsed.getTime()) / 86_400_000);
}

function recencyActivity(days: number | null): number {
  if (days === null) return 50;
  if (days <= 30) return 100;
  if (days <= 90) return 85;
  if (days <= 180) return 65;
  if (days <= 365) return 40;
  if (days <= 730) return 15;
  return 5;
}

function cadenceActivity(releases: number | null): number {
  if (releases === null) return 50;
  if (releases === 0) return 20;
  if (releases === 1) return 45;
  if (releases <= 6) return 75;
  if (releases <= 24) return 90;
  return 75;
}

function releasePressure(releases90: number | null, releases365: number | null): number {
  if (releases90 === null && releases365 === null) {
    return 50;
  }

  const shortTerm = releases90 ?? Math.round((releases365 ?? 0) / 4);
  let pressure = 10;
  if (shortTerm > 2) pressure = 40;
  if (shortTerm > 6) pressure = 65;
  if (shortTerm > 12) pressure = 90;
  if (shortTerm > 24) pressure = 100;

  if (releases365 !== null && releases365 > 0) {
    const expectedQuarter = releases365 / 4;
    const burstRatio = shortTerm / Math.max(1, expectedQuarter);
    if (burstRatio >= 2) {
      pressure += 8;
    }
  }

  return clamp(pressure);
}

function maintainerConcentration(count: number | null): number {
  if (count === null) return 50;
  if (count === 0) return 100;
  if (count === 1) return 70;
  if (count === 2) return 45;
  if (count === 3) return 25;
  return 10;
}

function versionParts(currentVersion: string | null, latestVersion: string | null) {
  const current = currentVersion ? semver.coerce(currentVersion) : null;
  const latest = latestVersion ? semver.coerce(latestVersion) : null;
  if (!current || !latest || semver.lte(latest, current)) {
    return { majorGap: 0, minorGap: 0, patchGap: 0, valid: Boolean(current && latest) };
  }

  return {
    majorGap: Math.max(0, latest.major - current.major),
    minorGap: latest.major === current.major ? Math.max(0, latest.minor - current.minor) : 0,
    patchGap:
      latest.major === current.major && latest.minor === current.minor
        ? Math.max(0, latest.patch - current.patch)
        : 0,
    valid: true,
  };
}

function numberWord(value: number): string {
  const words = ['zero', 'one', 'two', 'three', 'four', 'five'];
  return words[value] ?? String(value);
}

function breakingRisk(
  currentVersion: string | null,
  latestVersion: string | null,
): { risk: number; explanation: string } {
  if (!currentVersion || !latestVersion) {
    return {
      risk: 40,
      explanation:
        'Breaking-change exposure is uncertain because a current or latest version is missing.',
    };
  }

  const parts = versionParts(currentVersion, latestVersion);
  if (!parts.valid) {
    return {
      risk: 40,
      explanation: 'Versions are not comparable with semantic-version rules.',
    };
  }

  if (parts.majorGap > 0) {
    const majorLineLabel = parts.majorGap === 1 ? 'major line' : 'major lines';
    return {
      risk: clamp(70 + parts.majorGap * 10),
      explanation: `The installed package is ${numberWord(parts.majorGap)} ${majorLineLabel} behind the observed latest version.`,
    };
  }

  const current = semver.coerce(currentVersion);
  if (current?.major === 0 && parts.minorGap > 0) {
    return {
      risk: clamp(55 + parts.minorGap * 5),
      explanation: 'A pre-1.0 minor upgrade may include breaking API changes.',
    };
  }

  if (parts.minorGap > 0) {
    return {
      risk: clamp(20 + parts.minorGap * 8),
      explanation: `The installed package is ${parts.minorGap} minor release${parts.minorGap === 1 ? '' : 's'} behind.`,
    };
  }

  if (parts.patchGap > 0) {
    return {
      risk: clamp(5 + parts.patchGap * 2),
      explanation: `The installed package is ${parts.patchGap} patch release${parts.patchGap === 1 ? '' : 's'} behind.`,
    };
  }

  return { risk: 0, explanation: 'The installed and observed latest versions match.' };
}

function stalenessRisk(
  currentVersion: string | null,
  latestVersion: string | null,
  lastReleaseDays: number | null,
): number {
  const inactivity = lastReleaseDays === null ? 50 : 100 - recencyActivity(lastReleaseDays);
  const parts = versionParts(currentVersion, latestVersion);
  let versionLag = 35;

  if (currentVersion && latestVersion && parts.valid) {
    if (parts.majorGap > 0) versionLag = clamp(75 + parts.majorGap * 10);
    else if (parts.minorGap > 0) versionLag = clamp(25 + parts.minorGap * 8);
    else if (parts.patchGap > 0) versionLag = clamp(5 + parts.patchGap * 2);
    else versionLag = 0;
  }

  return clamp(versionLag * 0.62 + inactivity * 0.38);
}

function metadataUncertainty(metadata: PackageMetadata | null): {
  uncertainty: number;
  missingData: string[];
} {
  if (!metadata) {
    return { uncertainty: 100, missingData: [...MISSING_FIELDS] };
  }

  const missingData = MISSING_FIELDS.filter((field) => metadata[field] === null);
  const sourceFloor: Record<PackageMetadata['source'], number> = {
    fixture: 5,
    npm: 15,
    github: 15,
    'npm+github': 10,
    none: 100,
  };
  const uncertainty = clamp(
    sourceFloor[metadata.source] + (missingData.length / MISSING_FIELDS.length) * 80,
  );
  return { uncertainty, missingData };
}

export function weatherForRisk(risk: number): Weather {
  if (risk < 25) return 'clear';
  if (risk < 45) return 'breezy';
  if (risk < 70) return 'rain';
  return 'storm';
}

export interface ScorePackageInput {
  currentVersion: string | null;
  metadata: PackageMetadata | null;
  criticality: number;
  now: Date;
}

export function scorePackage(input: ScorePackageInput): PackageScore {
  const { currentVersion, metadata, now } = input;
  const criticality = clamp(input.criticality);
  const lastActivityDays = daysSince(
    metadata?.lastActivityAt ?? metadata?.lastReleaseAt ?? null,
    now,
  );
  const lastReleaseDays = daysSince(metadata?.lastReleaseAt ?? null, now);
  const activity = clamp(
    recencyActivity(lastActivityDays) * 0.68 +
      cadenceActivity(metadata?.releasesLast365Days ?? null) * 0.32,
  );
  const concentration = maintainerConcentration(metadata?.maintainerCount ?? null);
  const maintenance = metadata?.archived
    ? 100
    : clamp((100 - activity) * 0.65 + concentration * 0.35);
  const staleness = stalenessRisk(currentVersion, metadata?.latestVersion ?? null, lastReleaseDays);
  const breaking = breakingRisk(currentVersion, metadata?.latestVersion ?? null);
  const pressure = releasePressure(
    metadata?.releasesLast90Days ?? null,
    metadata?.releasesLast365Days ?? null,
  );
  const { uncertainty, missingData } = metadataUncertainty(metadata);

  const rawFactors = [
    {
      key: 'maintenance',
      label: 'Maintenance risk',
      value: maintenance,
      weight: WEIGHTS.maintenance,
      explanation: metadata?.archived
        ? 'The package repository is marked archived.'
        : `Activity and ecosystem concentration combine to ${round(maintenance)} risk points.`,
    },
    {
      key: 'staleness',
      label: 'Version staleness',
      value: staleness,
      weight: WEIGHTS.staleness,
      explanation: `Version lag and release recency combine to ${round(staleness)} risk points.`,
    },
    {
      key: 'breakingChange',
      label: 'Breaking-change exposure',
      value: breaking.risk,
      weight: WEIGHTS.breakingChange,
      explanation: breaking.explanation,
    },
    {
      key: 'releasePressure',
      label: 'Release pressure',
      value: pressure,
      weight: WEIGHTS.releasePressure,
      explanation: `Recent release cadence contributes ${round(pressure)} pressure points.`,
    },
    {
      key: 'criticality',
      label: 'Critical path',
      value: criticality,
      weight: WEIGHTS.criticality,
      explanation: `Upstream reach and directness contribute ${round(criticality)} criticality points.`,
    },
    {
      key: 'uncertainty',
      label: 'Data uncertainty',
      value: uncertainty,
      weight: WEIGHTS.uncertainty,
      explanation:
        missingData.length === 0
          ? 'All scoring fields are present; only the metadata source floor remains.'
          : `Missing fields: ${missingData.join(', ')}.`,
    },
  ] satisfies Array<Omit<ScoreFactor, 'contribution'>>;

  const factors: ScoreFactor[] = rawFactors.map((factor) => ({
    ...factor,
    value: round(factor.value),
    contribution: round(factor.value * factor.weight),
  }));
  const ownRisk = round(factors.reduce((sum, factor) => sum + factor.contribution, 0));

  return {
    activity: round(activity),
    maintenance: round(maintenance),
    staleness: round(staleness),
    breakingChange: round(breaking.risk),
    releasePressure: round(pressure),
    criticality: round(criticality),
    uncertainty: round(uncertainty),
    confidence: round(100 - uncertainty),
    ownRisk,
    exposureRisk: ownRisk,
    weather: weatherForRisk(ownRisk),
    missingData,
    factors,
  };
}
