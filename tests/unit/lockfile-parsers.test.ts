import { describe, expect, it } from 'vitest';

import { LockfileParseError, parseLockfile } from '../../src/core/parse';

const packageLock = JSON.stringify({
  name: 'weather-console',
  version: '1.0.0',
  lockfileVersion: 3,
  packages: {
    '': {
      name: 'weather-console',
      version: '1.0.0',
      dependencies: {
        '@climate/router': '^2.0.0',
        'forecast-ui': '1.4.0',
      },
    },
    'node_modules/@climate/router': {
      name: '@climate/router',
      version: '2.1.0',
      dependencies: {
        'pressure-core': '^3.0.0',
      },
    },
    'node_modules/forecast-ui': {
      name: 'forecast-ui',
      version: '1.4.0',
      dependencies: {
        'pressure-core': '^3.0.0',
      },
    },
    'node_modules/pressure-core': {
      name: 'pressure-core',
      version: '3.2.1',
    },
  },
});

const pnpmLock = `
lockfileVersion: '9.0'
importers:
  .:
    dependencies:
      climate-shell:
        specifier: ^2.0.0
        version: 2.2.0
packages:
  climate-shell@2.2.0: {}
  pressure-core@3.1.0: {}
snapshots:
  climate-shell@2.2.0:
    dependencies:
      pressure-core: 3.1.0
  pressure-core@3.1.0: {}
`;

describe('lockfile parsers', () => {
  it('parses a package-lock v3 graph and resolves shared transitive dependencies', () => {
    const snapshot = parseLockfile('package-lock.json', packageLock);

    expect(snapshot.source).toBe('package-lock');
    expect(snapshot.packages).toHaveLength(4);
    expect(snapshot.rootId).toBe('root:weather-console@1.0.0');

    const router = snapshot.packages.find((item) => item.name === '@climate/router');
    const ui = snapshot.packages.find((item) => item.name === 'forecast-ui');
    const pressure = snapshot.packages.find((item) => item.name === 'pressure-core');

    expect(router?.direct).toBe(true);
    expect(ui?.direct).toBe(true);
    expect(pressure?.direct).toBe(false);
    expect(router?.dependencies).toEqual([pressure?.id]);
    expect(ui?.dependencies).toEqual([pressure?.id]);
  });

  it('parses legacy package-lock dependency trees without a packages map', () => {
    const legacy = JSON.stringify({
      name: 'legacy-weather',
      version: '0.8.0',
      lockfileVersion: 1,
      dependencies: {
        'legacy-shell': {
          version: '1.2.0',
          dependencies: {
            'legacy-core': {
              version: '3.0.0',
            },
          },
        },
      },
    });

    const snapshot = parseLockfile('package-lock.json', legacy);
    const shell = snapshot.packages.find((item) => item.name === 'legacy-shell');
    const core = snapshot.packages.find((item) => item.name === 'legacy-core');

    expect(shell?.direct).toBe(true);
    expect(shell?.dependencies).toEqual([core?.id]);
    expect(snapshot.packages.find((item) => item.id === snapshot.rootId)?.dependencies).toEqual([
      shell?.id,
    ]);
  });

  it('parses pnpm importers, packages, and snapshot dependency edges', () => {
    const snapshot = parseLockfile('pnpm-lock.yaml', pnpmLock);

    expect(snapshot.source).toBe('pnpm-lock');
    expect(snapshot.packages.map((item) => item.name)).toEqual([
      'climate-shell',
      'pressure-core',
      'pnpm-workspace',
    ]);
    expect(snapshot.packages.find((item) => item.name === 'climate-shell')?.direct).toBe(true);
    expect(snapshot.packages.find((item) => item.name === 'climate-shell')?.dependencies).toEqual([
      'pkg:pressure-core@3.1.0',
    ]);
  });

  it('supports legacy pnpm slash keys and scoped package names', () => {
    const legacyPnpm = `
lockfileVersion: '6.0'
importers:
  .:
    dependencies:
      '@climate/shell':
        version: 1.5.0
packages:
  /@climate/shell/1.5.0:
    dependencies:
      pressure-core: 2.0.0
  /pressure-core/2.0.0: {}
  invalid-key: {}
`;

    const snapshot = parseLockfile('pnpm-lock.yml', legacyPnpm);

    expect(snapshot.packages.find((item) => item.name === '@climate/shell')?.dependencies).toEqual([
      'pkg:pressure-core@2.0.0',
    ]);
    expect(snapshot.packages.some((item) => item.name === 'invalid-key')).toBe(false);
  });

  it('parses pinned and unpinned Python requirements without inventing versions', () => {
    const snapshot = parseLockfile(
      'requirements.txt',
      ['climate-data==2.4.1', 'forecast-client>=1.3; python_version >= "3.11"', ''].join('\n'),
    );

    expect(snapshot.source).toBe('requirements');
    expect(snapshot.packages.find((item) => item.name === 'climate-data')?.version).toBe('2.4.1');
    expect(snapshot.packages.find((item) => item.name === 'forecast-client')?.version).toBeNull();
    expect(snapshot.packages.every((item) => item.direct || item.id === snapshot.rootId)).toBe(
      true,
    );
  });

  it('normalizes requirement extras and rejects network or include directives', () => {
    const snapshot = parseLockfile(
      'requirements-dev.in',
      ['Climate_Data[fast]', 'forecast.client~=2.0 # local constraint'].join('\n'),
    );

    expect(snapshot.packages.map((item) => item.name)).toContain('climate-data');
    expect(snapshot.packages.map((item) => item.name)).toContain('forecast-client');
    expect(() => parseLockfile('requirements.txt', '-r base.txt')).toThrowError(
      /Unsupported requirement entry/,
    );
    expect(() =>
      parseLockfile('requirements.txt', 'weather-lib @ https://packages.example/weather.tgz'),
    ).toThrowError(/Unsupported requirement entry/);
  });

  it('returns a typed error for malformed package-lock JSON', () => {
    expect.assertions(2);

    try {
      parseLockfile('package-lock.json', '{"packages":');
    } catch (error) {
      expect(error).toBeInstanceOf(LockfileParseError);
      expect((error as LockfileParseError).code).toBe('INVALID_JSON');
    }
  });

  it('returns typed errors for non-object JSON and malformed pnpm YAML', () => {
    const cases = [
      ['package-lock.json', '[]', 'INVALID_LOCKFILE'],
      ['pnpm-lock.yaml', 'importers: [\n', 'INVALID_YAML'],
    ] as const;

    for (const [fileName, content, expectedCode] of cases) {
      try {
        parseLockfile(fileName, content);
        throw new Error(`Expected ${fileName} to fail parsing.`);
      } catch (error) {
        expect(error).toBeInstanceOf(LockfileParseError);
        expect((error as LockfileParseError).code).toBe(expectedCode);
      }
    }
  });

  it('rejects unsupported input names instead of guessing', () => {
    expect(() => parseLockfile('dependencies.csv', 'name,version')).toThrowError(
      /Supported inputs are package-lock\.json, pnpm-lock\.yaml, pnpm-lock\.yml, and requirements/,
    );
  });

  it('normalizes Windows and POSIX source paths without a Node path dependency', () => {
    const windowsSnapshot = parseLockfile(String.raw`C:\workspace\package-lock.json`, packageLock);
    const posixSnapshot = parseLockfile('/workspace/requirements.txt', 'weather-core==1.0.0');

    expect(windowsSnapshot.sourceFile).toBe('package-lock.json');
    expect(posixSnapshot.sourceFile).toBe('requirements.txt');
  });
});
