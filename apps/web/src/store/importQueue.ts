import type { ParseResult } from '@watif/outline-parser';
import { create } from 'zustand';

export interface QueuedImport {
  kind: 'outline-html' | 'paste';
  /** File name for display; never the file's contents. */
  label: string;
  result: ParseResult;
}

interface QueueState {
  queue: QueuedImport[];
  /** Items the user already saved or skipped in this batch, for "2 of 5". */
  done: number;
  start: (items: QueuedImport[]) => void;
  /** Drop the first item (saved or skipped). */
  advance: () => void;
  clear: () => void;
}

/** In-memory only. Parsed structure waits here for review; nothing is persisted until save. */
export const useImportQueue = create<QueueState>((set) => ({
  queue: [],
  done: 0,
  start: (items) => set({ queue: items, done: 0 }),
  advance: () => set((s) => ({ queue: s.queue.slice(1), done: s.done + 1 })),
  clear: () => set({ queue: [], done: 0 }),
}));
