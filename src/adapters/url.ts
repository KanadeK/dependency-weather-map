export function sanitizeExternalUrl(value: string | null): string | null {
  if (!value) {
    return null;
  }

  let normalized = value.trim().replace(/^git\+/, '');
  const sshMatch = /^git@([^:]+):(.+)$/.exec(normalized);
  if (sshMatch?.[1] && sshMatch[2]) {
    normalized = `https://${sshMatch[1]}/${sshMatch[2]}`;
  } else if (normalized.startsWith('git://')) {
    normalized = `https://${normalized.slice('git://'.length)}`;
  }

  try {
    const url = new URL(normalized);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') {
      return null;
    }
    url.username = '';
    url.password = '';
    url.search = '';
    url.hash = '';
    url.pathname = url.pathname.replace(/\.git$/, '').replace(/\/+$/, '');
    return url.toString().replace(/\/$/, '');
  } catch {
    return null;
  }
}

export function githubRepositoryFromUrl(
  value: string | null,
): { owner: string; repository: string; url: string } | null {
  const sanitized = sanitizeExternalUrl(value);
  if (!sanitized) {
    return null;
  }

  const url = new URL(sanitized);
  if (url.hostname.toLowerCase() !== 'github.com') {
    return null;
  }

  const [owner, repository] = url.pathname.split('/').filter(Boolean);
  if (!owner || !repository) {
    return null;
  }

  return {
    owner,
    repository,
    url: `https://github.com/${owner}/${repository}`,
  };
}
