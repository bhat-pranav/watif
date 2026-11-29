import { nanoid } from 'nanoid';

/** nanoid's alphabet (A-Za-z0-9_-) matches the schema's IdSchema. */
export const newId = (): string => nanoid(12);
