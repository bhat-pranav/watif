import type { CourseStructureShare } from './share';

/** Longest accepted URL fragment (characters). Bounds decompression work on hostile links. */
export const MAX_ENCODED_LENGTH = 8192;
/** Longest accepted decompressed JSON (UTF-16 code units). */
export const MAX_JSON_LENGTH = 65536;

export function bytesToBase64Url(_bytes: Uint8Array): string {
  throw new Error('not implemented');
}

export function base64UrlToBytes(_text: string): Uint8Array {
  throw new Error('not implemented');
}

/** Canonical JSON for a share: schema-validated, schema key order. */
export function serializeShare(_share: CourseStructureShare): string {
  throw new Error('not implemented');
}

export function encodeShare(_share: CourseStructureShare): string {
  throw new Error('not implemented');
}

export function decodeShare(_encoded: string): CourseStructureShare {
  throw new Error('not implemented');
}
