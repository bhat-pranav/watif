import { describe, expect, it } from 'vitest';
import { OUTLINE_PARSER_PACKAGE } from '../src/index';

describe('outline-parser scaffold', () => {
  it('exports its package marker', () => {
    expect(OUTLINE_PARSER_PACKAGE).toBe('@watif/outline-parser');
  });
});
