import { describe, expect, it } from 'vitest';
import { ENGINE_PACKAGE } from '../src/index';

describe('engine scaffold', () => {
  it('exports its package marker', () => {
    expect(ENGINE_PACKAGE).toBe('@watif/engine');
  });
});
