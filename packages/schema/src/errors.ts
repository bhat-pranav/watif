export type ShareCodecErrorCode =
  'too-long' | 'invalid-encoding' | 'invalid-payload' | 'unsupported-version';

export class ShareCodecError extends Error {
  readonly code: ShareCodecErrorCode;
  constructor(code: ShareCodecErrorCode, message: string) {
    super(message);
    this.name = 'ShareCodecError';
    this.code = code;
  }
}

export type BackupErrorCode = 'invalid-json' | 'invalid-backup' | 'newer-version';

export class BackupError extends Error {
  readonly code: BackupErrorCode;
  /** Human-readable problems, capped, for showing in the import UI. */
  readonly issues: string[];
  constructor(code: BackupErrorCode, message: string, issues: string[] = []) {
    super(message);
    this.name = 'BackupError';
    this.code = code;
    this.issues = issues;
  }
}
