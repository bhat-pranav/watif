const LAST_BACKUP_KEY = 'watif:lastBackup';
const DAY_MS = 24 * 60 * 60 * 1000;

/** Days after which Settings nudges the user to export again. */
export const BACKUP_REMINDER_DAYS = 14;

export function backupFileName(date: Date): string {
  return `watif-backup-${date.toISOString().slice(0, 10)}.json`;
}

/** The only thing kept outside IndexedDB: when the user last exported. No user data. */
export function readLastBackup(): string | null {
  try {
    return localStorage.getItem(LAST_BACKUP_KEY);
  } catch {
    return null;
  }
}

export function writeLastBackup(iso: string): void {
  try {
    localStorage.setItem(LAST_BACKUP_KEY, iso);
  } catch {
    // Storage may be unavailable (private mode); the reminder just won't know.
  }
}

export function clearLastBackup(): void {
  try {
    localStorage.removeItem(LAST_BACKUP_KEY);
  } catch {
    // ignore
  }
}

/** Whole days since `iso`, or null if never / unparseable. `now` is injected for tests. */
export function backupAgeDays(iso: string | null, now: Date): number | null {
  if (iso === null) return null;
  const then = Date.parse(iso);
  if (Number.isNaN(then)) return null;
  return Math.max(0, Math.floor((now.getTime() - then) / DAY_MS));
}
