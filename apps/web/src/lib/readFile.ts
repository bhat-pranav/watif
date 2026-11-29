import { parseOutline, type ParseResult } from '@watif/outline-parser';

export const MAX_OUTLINE_BYTES = 5 * 1024 * 1024;

export type FileOutcome =
  { ok: true; name: string; result: ParseResult } | { ok: false; name: string; error: string };

function readText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error ?? new Error('Could not read the file.'));
    reader.readAsText(file);
  });
}

/**
 * Read an Outline offline copy in the browser and parse it. The raw HTML lives only in this
 * function: DOMParser never runs scripts, and only the extracted structure is returned.
 */
export async function readOutlineFile(file: File): Promise<FileOutcome> {
  const name = file.name;
  if (!/\.html?$/i.test(name)) {
    return { ok: false, name, error: 'Only .html or .htm files are supported.' };
  }
  if (file.size > MAX_OUTLINE_BYTES) {
    return { ok: false, name, error: 'This file is larger than 5 MB.' };
  }
  try {
    const text = await readText(file);
    const doc = new DOMParser().parseFromString(text, 'text/html');
    return { ok: true, name, result: parseOutline(doc) };
  } catch (e) {
    return { ok: false, name, error: e instanceof Error ? e.message : 'Could not read the file.' };
  }
}
