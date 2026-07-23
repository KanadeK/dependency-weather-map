import { z } from 'zod';

import { packageMetadataSchema, type MetadataMap } from '../core/model';

const fixturePackageSchema = packageMetadataSchema.omit({
  source: true,
  observedAt: true,
});

const fixtureSchema = z.object({
  schemaVersion: z.literal('1.0'),
  license: z.literal('MIT'),
  observedAt: z.string().datetime(),
  packages: z.record(z.string().min(1), fixturePackageSchema),
});

export class FixtureFormatError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'FixtureFormatError';
  }
}

export function parseFixtureMetadata(content: string): MetadataMap {
  let raw: unknown;
  try {
    raw = JSON.parse(content) as unknown;
  } catch (error) {
    throw new FixtureFormatError('Fixture metadata must be valid JSON.', { cause: error });
  }

  const parsed = fixtureSchema.safeParse(raw);
  if (!parsed.success) {
    const details = parsed.error.issues
      .slice(0, 4)
      .map((issue) => `${issue.path.join('.') || 'fixture'}: ${issue.message}`)
      .join('; ');
    throw new FixtureFormatError(`Fixture metadata failed validation: ${details}`);
  }

  return Object.fromEntries(
    Object.entries(parsed.data.packages).map(([packageId, metadata]) => [
      packageId,
      {
        ...metadata,
        source: 'fixture' as const,
        observedAt: parsed.data.observedAt,
      },
    ]),
  );
}
