import { describe, expect, it } from 'vitest';

import { APP_VERSION, SCHEMA_VERSION } from '../../src/core/version';

describe('version contract', () => {
  it('keeps application and schema versions explicit', () => {
    expect(APP_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
    expect(SCHEMA_VERSION).toMatch(/^\d+\.\d+$/);
  });
});
