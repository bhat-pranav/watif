import type { Course, Settings, Term } from '@watif/schema';
import Dexie, { type EntityTable } from 'dexie';

export interface SettingsRow {
  key: 'app';
  value: Settings;
}

class WatifDB extends Dexie {
  terms!: EntityTable<Term, 'id'>;
  courses!: EntityTable<Course, 'id'>;
  settings!: EntityTable<SettingsRow, 'key'>;

  constructor() {
    super('watif');
    this.version(1).stores({
      terms: 'id, status',
      courses: 'id, termId',
      settings: 'key',
    });
  }
}

export const db = new WatifDB();
