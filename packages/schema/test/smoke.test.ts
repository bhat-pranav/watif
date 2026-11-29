import { describe, expect, it } from 'vitest';
import { SCHEMA_PACKAGE } from '../src/index';

describe('schema scaffold', () => {
  it('exports its package marker', () => {
    expect(SCHEMA_PACKAGE).toBe('@watif/schema');
  });
});
