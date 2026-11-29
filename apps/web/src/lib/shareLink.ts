import { courseToShare, encodeShare, type Course } from '@watif/schema';

/** Link to the share page; the code lives in the fragment, which browsers never send. */
export function makeShareLink(
  course: Course,
  termName: string | undefined,
  origin: string,
): string {
  const share = courseToShare(course, termName === undefined ? {} : { term: termName });
  return `${origin}/s#${encodeShare(share)}`;
}

/** Pull the code out of what a user pasted: a raw code, `#code`, or a full link. Null if none. */
export function extractShareCode(input: string): string | null {
  const text = input.trim();
  const hashAt = text.indexOf('#');
  const code = hashAt >= 0 ? text.slice(hashAt + 1) : text;
  return /^[A-Za-z0-9_-]+$/.test(code) ? code : null;
}
