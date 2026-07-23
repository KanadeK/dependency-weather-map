import { z } from 'zod';

import type { MetadataMap, PackageMetadata } from '../core/model';
import type { AdapterWarning, MetadataAdapterResult } from './types';
import { githubRepositoryFromUrl, sanitizeExternalUrl } from './url';

const githubResponseSchema = z
  .object({
    html_url: z.string().url(),
    pushed_at: z.string().datetime().nullable(),
    archived: z.boolean(),
  })
  .passthrough();

export interface GitHubAdapterOptions {
  now: Date;
  fetcher?: typeof fetch;
  token?: string;
  signal?: AbortSignal;
}

function warning(packageId: string, code: AdapterWarning['code'], message: string): AdapterWarning {
  return {
    adapter: 'github',
    packageId,
    packageName: packageId.replace(/^pkg:/, '').replace(/@[^@]+$/, ''),
    code,
    message,
  };
}

function mergedSource(source: PackageMetadata['source']): PackageMetadata['source'] {
  return source === 'npm' || source === 'npm+github' ? 'npm+github' : 'github';
}

export async function enrichMetadataWithGitHub(
  base: MetadataMap,
  options: GitHubAdapterOptions,
): Promise<MetadataAdapterResult> {
  const metadata: MetadataMap = { ...base };
  const warnings: AdapterWarning[] = [];
  const fetcher = options.fetcher ?? fetch;

  for (const [packageId, current] of Object.entries(base).sort(([left], [right]) =>
    left.localeCompare(right),
  )) {
    const repository = githubRepositoryFromUrl(current.repositoryUrl);
    if (!repository) {
      warnings.push(
        warning(
          packageId,
          'UNSUPPORTED_REPOSITORY',
          'No supported GitHub repository URL was available for enrichment.',
        ),
      );
      continue;
    }

    const headers: Record<string, string> = {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'dependency-weather-map/0.1.0',
      'X-GitHub-Api-Version': '2022-11-28',
    };
    if (options.token) {
      headers.Authorization = `Bearer ${options.token}`;
    }

    let response: Response;
    try {
      const request: RequestInit = {
        headers,
        ...(options.signal ? { signal: options.signal } : {}),
      };
      response = await fetcher(
        `https://api.github.com/repos/${encodeURIComponent(repository.owner)}/${encodeURIComponent(repository.repository)}`,
        request,
      );
    } catch {
      warnings.push(warning(packageId, 'NETWORK_ERROR', 'The GitHub repository request failed.'));
      continue;
    }

    if (!response.ok) {
      warnings.push(
        warning(packageId, 'HTTP_ERROR', `The GitHub API returned HTTP ${response.status}.`),
      );
      continue;
    }

    let raw: unknown;
    try {
      raw = JSON.parse(await response.text()) as unknown;
    } catch {
      warnings.push(
        warning(packageId, 'INVALID_RESPONSE', 'The GitHub response was not valid JSON.'),
      );
      continue;
    }

    const parsed = githubResponseSchema.safeParse(raw);
    if (!parsed.success) {
      warnings.push(
        warning(
          packageId,
          'INVALID_RESPONSE',
          'The GitHub response did not match the expected repository shape.',
        ),
      );
      continue;
    }

    metadata[packageId] = {
      ...current,
      source: mergedSource(current.source),
      observedAt: options.now.toISOString(),
      lastActivityAt: parsed.data.pushed_at ?? current.lastActivityAt,
      repositoryUrl: sanitizeExternalUrl(parsed.data.html_url),
      archived: parsed.data.archived,
    };
  }

  return { metadata, warnings };
}
