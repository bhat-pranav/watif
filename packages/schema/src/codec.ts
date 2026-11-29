import LZString from 'lz-string';
import { ShareCodecError } from './errors';
import { CourseStructureShareSchema, type CourseStructureShare } from './share';

/** Longest accepted URL fragment (characters). Bounds decompression work on hostile links. */
export const MAX_ENCODED_LENGTH = 8192;
/** Longest accepted decompressed JSON (UTF-16 code units). */
export const MAX_JSON_LENGTH = 65536;

// base64url (RFC 4648 section 5), no padding. Hand-written so this package needs neither
// btoa/atob (DOM) nor Buffer (Node): it must typecheck under the engine's DOM-free tsconfig.
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const LOOKUP: Record<string, number> = Object.fromEntries(
  [...ALPHABET].map((char, index) => [char, index]),
);

export function bytesToBase64Url(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i] as number;
    const b1 = bytes[i + 1];
    const b2 = bytes[i + 2];
    out += ALPHABET[b0 >> 2];
    out += ALPHABET[((b0 & 0x03) << 4) | ((b1 ?? 0) >> 4)];
    if (b1 !== undefined) out += ALPHABET[((b1 & 0x0f) << 2) | ((b2 ?? 0) >> 6)];
    if (b2 !== undefined) out += ALPHABET[b2 & 0x3f];
  }
  return out;
}

export function base64UrlToBytes(text: string): Uint8Array {
  if (text.length % 4 === 1) throw new Error('Invalid base64url length');
  const out = new Uint8Array(Math.floor((text.length * 3) / 4));
  let o = 0;
  for (let i = 0; i < text.length; i += 4) {
    const chunk = [0, 1, 2, 3].map((k) => {
      const char = text[i + k];
      if (char === undefined) return undefined;
      const value = LOOKUP[char];
      if (value === undefined)
        throw new Error(`Invalid base64url character ${JSON.stringify(char)}`);
      return value;
    });
    const [c0, c1, c2, c3] = chunk as [number, number, number | undefined, number | undefined];
    out[o++] = (c0 << 2) | (c1 >> 4);
    if (c2 !== undefined) out[o++] = ((c1 & 0x0f) << 4) | (c2 >> 2);
    if (c3 !== undefined) out[o++] = (((c2 as number) & 0x03) << 6) | c3;
  }
  return out;
}

/** Canonical JSON for a share: schema-validated, schema key order, no whitespace. */
export function serializeShare(share: CourseStructureShare): string {
  return JSON.stringify(CourseStructureShareSchema.parse(share));
}

export function encodeShare(share: CourseStructureShare): string {
  const json = serializeShare(share);
  const encoded = bytesToBase64Url(LZString.compressToUint8Array(json));
  if (encoded.length > MAX_ENCODED_LENGTH) {
    throw new ShareCodecError('too-long', 'This course structure is too large to share as a link');
  }
  return encoded;
}

/** Decode straight from `location.hash` (`#<code>`); a leading `#` is optional. */
export function parseShareFragment(hash: string): CourseStructureShare {
  return decodeShare(hash.startsWith('#') ? hash.slice(1) : hash);
}

/** Decode a share fragment. Throws ShareCodecError on anything malformed or hostile. */
export function decodeShare(encoded: string): CourseStructureShare {
  if (encoded.length > MAX_ENCODED_LENGTH) {
    throw new ShareCodecError('too-long', 'Share code is too long');
  }
  if (!/^[A-Za-z0-9_-]+$/.test(encoded)) {
    throw new ShareCodecError('invalid-encoding', 'Share code is not valid base64url');
  }

  let json: string | null;
  try {
    json = LZString.decompressFromUint8Array(base64UrlToBytes(encoded));
  } catch {
    throw new ShareCodecError('invalid-encoding', 'Share code could not be decoded');
  }
  if (!json) throw new ShareCodecError('invalid-encoding', 'Share code could not be decoded');
  if (json.length > MAX_JSON_LENGTH) {
    throw new ShareCodecError('too-long', 'Share payload is too large');
  }

  let payload: unknown;
  try {
    payload = JSON.parse(json);
  } catch {
    throw new ShareCodecError('invalid-payload', 'Share payload is not valid JSON');
  }
  if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) {
    throw new ShareCodecError('invalid-payload', 'Share payload must be an object');
  }
  if ((payload as { v?: unknown }).v !== 1) {
    throw new ShareCodecError(
      'unsupported-version',
      'This share link needs a different version of WatIf',
    );
  }

  const result = CourseStructureShareSchema.safeParse(payload);
  if (!result.success) {
    const first = result.error.issues[0];
    const where = first ? ` (${first.path.map(String).join('.') || 'root'}: ${first.message})` : '';
    throw new ShareCodecError('invalid-payload', `Share payload is invalid${where}`);
  }
  return result.data;
}
