import LZString from 'lz-string';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  MAX_ENCODED_LENGTH,
  ShareCodecError,
  base64UrlToBytes,
  bytesToBase64Url,
  decodeShare,
  encodeShare,
  parseShareFragment,
  type CourseStructureShare,
} from '../src/index';

const ascii = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));

/** Encode arbitrary JSON the way a (possibly hostile) sender could. */
const forge = (payload: unknown) =>
  bytesToBase64Url(LZString.compressToUint8Array(JSON.stringify(payload)));

const validShare: CourseStructureShare = {
  v: 1,
  code: 'MSE 311',
  title: 'Organizational Design and Technology',
  term: 'Spring 2025',
  units: 0.5,
  components: [
    { name: 'Module Reflections', weight: 20, kind: 'other', isBonus: false, itemCount: 7 },
    { name: 'Module Commentaries', weight: 30, kind: 'other', isBonus: false, itemCount: 7 },
    { name: 'Case Analyses', weight: 20, kind: 'assignment', isBonus: false, itemCount: 2 },
    { name: 'Final Team Project', weight: 30, kind: 'project', isBonus: false, itemCount: 1 },
  ],
  rules: [
    { type: 'bestOf', componentId: 0, keep: 5 },
    { type: 'bestOf', componentId: 1, keep: 5 },
  ],
};

function expectCode(fn: () => unknown, code: string) {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(ShareCodecError);
    expect((error as ShareCodecError).code).toBe(code);
    return;
  }
  throw new Error(`expected ShareCodecError(${code}) but nothing was thrown`);
}

describe('base64url', () => {
  it('matches RFC 4648 vectors without padding', () => {
    expect(bytesToBase64Url(ascii(''))).toBe('');
    expect(bytesToBase64Url(ascii('M'))).toBe('TQ');
    expect(bytesToBase64Url(ascii('Ma'))).toBe('TWE');
    expect(bytesToBase64Url(ascii('Man'))).toBe('TWFu');
    expect(bytesToBase64Url(Uint8Array.of(0xfb, 0xff))).toBe('-_8');
    expect(bytesToBase64Url(Uint8Array.of(0xff, 0xff, 0xff))).toBe('____');
  });

  it('round-trips arbitrary bytes', () => {
    fc.assert(
      fc.property(fc.uint8Array({ maxLength: 300 }), (bytes) => {
        expect(base64UrlToBytes(bytesToBase64Url(bytes))).toEqual(bytes);
      }),
      { numRuns: 500 },
    );
  });

  it('rejects characters outside the alphabet and impossible lengths', () => {
    expect(() => base64UrlToBytes('ab+d')).toThrow();
    expect(() => base64UrlToBytes('ab/d')).toThrow();
    expect(() => base64UrlToBytes('ab=d')).toThrow();
    expect(() => base64UrlToBytes('a b')).toThrow();
    expect(() => base64UrlToBytes('abcde')).toThrow(); // length % 4 === 1
  });
});

describe('encodeShare / decodeShare', () => {
  it('round-trips a realistic share (MSE 311) into a short fragment', () => {
    const encoded = encodeShare(validShare);
    expect(decodeShare(encoded)).toEqual(validShare);
    expect(encoded).toMatch(/^[A-Za-z0-9_-]+$/);
    // A full course structure should fit comfortably in a shareable link.
    // Measured at ~512 characters; the bound is a regression guard, not a target.
    expect(encoded.length).toBeLessThan(800);
  });

  it('decodes straight from location.hash, with or without the leading #', () => {
    const encoded = encodeShare(validShare);
    expect(parseShareFragment(`#${encoded}`)).toEqual(validShare);
    expect(parseShareFragment(encoded)).toEqual(validShare);
    expectCode(() => parseShareFragment('#'), 'invalid-encoding');
  });

  it('refuses to encode an invalid share', () => {
    expect(() => encodeShare({ ...validShare, units: -1 })).toThrow();
  });

  it('handles non-ASCII text', () => {
    const share: CourseStructureShare = {
      ...validShare,
      title: 'Conception et devéloppement — 课程 🎓',
    };
    expect(decodeShare(encodeShare(share))).toEqual(share);
  });

  it('rejects empty and non-alphabet input', () => {
    expectCode(() => decodeShare(''), 'invalid-encoding');
    expectCode(() => decodeShare('not valid!'), 'invalid-encoding');
    expectCode(() => decodeShare('abc+def/'), 'invalid-encoding');
  });

  it('rejects oversized fragments before doing any decompression work', () => {
    expectCode(() => decodeShare('A'.repeat(MAX_ENCODED_LENGTH + 1)), 'too-long');
  });

  it('rejects truncated and garbage data', () => {
    const encoded = encodeShare(validShare);
    expect(() => decodeShare(encoded.slice(0, Math.floor(encoded.length / 2)))).toThrow(
      ShareCodecError,
    );
    expect(() => decodeShare('AAAAAAAAAAAAAAAAAAAAAAAA')).toThrow(ShareCodecError);
    expect(() => decodeShare('_-_-_-_-_-_-')).toThrow(ShareCodecError);
  });

  it('rejects valid compression of something that is not JSON', () => {
    const notJson = bytesToBase64Url(LZString.compressToUint8Array('{oops'));
    expectCode(() => decodeShare(notJson), 'invalid-payload');
  });

  it('rejects an unsupported version', () => {
    expectCode(() => decodeShare(forge({ ...validShare, v: 2 })), 'unsupported-version');
    const noVersion: Record<string, unknown> = { ...validShare };
    delete noVersion['v'];
    expectCode(() => decodeShare(forge(noVersion)), 'unsupported-version');
  });

  it('rejects payloads that smuggle in personal fields', () => {
    expectCode(() => decodeShare(forge({ ...validShare, target: 80 })), 'invalid-payload');
    expectCode(() => decodeShare(forge({ ...validShare, scores: [90] })), 'invalid-payload');
    const scored = {
      ...validShare,
      components: [{ ...validShare.components[0], earned: 8, possible: 10 }],
    };
    expectCode(() => decodeShare(forge(scored)), 'invalid-payload');
  });

  it('rejects an itemCount that would force a huge expansion', () => {
    const huge = {
      ...validShare,
      components: [{ ...validShare.components[0], itemCount: 1_000_000_000 }],
    };
    expectCode(() => decodeShare(forge(huge)), 'invalid-payload');
  });

  it('rejects oversized decompressed JSON', () => {
    const big = { ...validShare, title: 'x'.repeat(70_000) };
    // Bypass encodeShare's own validation by forging the payload directly.
    expectCode(() => decodeShare(forge(big)), 'too-long');
  });
});
