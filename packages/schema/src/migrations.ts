import { BackupError } from './errors';

export const CURRENT_SCHEMA_VERSION = 1;

/** Upgrades older backup payloads, step by step, to CURRENT_SCHEMA_VERSION. */
const migrations: Record<number, (raw: Record<string, unknown>) => Record<string, unknown>> = {
  // N: (raw) => ({ ...upgrade from N to N + 1, schemaVersion: N + 1 }),
};

export function migrateBackup(raw: unknown): unknown {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new BackupError('invalid-backup', 'Backup file must be a JSON object');
  }
  let current = raw as Record<string, unknown>;
  const version = current['schemaVersion'];
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    throw new BackupError('invalid-backup', 'Backup file has no valid schemaVersion');
  }
  if (version > CURRENT_SCHEMA_VERSION) {
    throw new BackupError(
      'newer-version',
      `This backup was made by a newer version of WatIf (schema ${version}). Update the app to restore it.`,
    );
  }
  for (let v = version; v < CURRENT_SCHEMA_VERSION; v++) {
    const step = migrations[v];
    if (!step) throw new BackupError('invalid-backup', `No migration from schema ${v}`);
    current = step(current);
  }
  return current;
}
