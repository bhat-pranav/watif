import type { Component, ComponentKind, Course, Rule, Settings } from '@watif/schema';

/** Manual-builder form state: one row per component. */
export interface DraftComponent {
  name: string;
  weight: number;
  kind: ComponentKind;
  isBonus: boolean;
  itemCount: number;
  /** Keep the best N of the items (a bestOf rule); ignored unless 1 <= keep < itemCount. */
  keep?: number;
}

export interface CourseDraft {
  code: string;
  title?: string;
  section?: string;
  units: number;
  components: DraftComponent[];
  /** Defaults to manual. Imports pass outline-html or paste plus provenance. */
  source?: Course['source'];
}

export function draftWeightTotal(components: readonly DraftComponent[]): number {
  return components.reduce((sum, c) => (c.isBonus ? sum : sum + c.weight), 0);
}

export type IdFactory = () => string;

export function buildCourse(
  termId: string,
  draft: CourseDraft,
  newId: IdFactory,
  defaults?: Pick<Settings, 'defaultAssumption'>,
): Course {
  const rules: Rule[] = [];
  const components: Component[] = draft.components.map((d) => {
    const count = Math.max(1, Math.floor(d.itemCount));
    const id = newId();
    const name = d.name.trim();
    if (d.keep !== undefined && d.keep >= 1 && d.keep < count) {
      rules.push({ type: 'bestOf', componentId: id, keep: d.keep });
    }
    return {
      id,
      name,
      weight: d.weight,
      kind: d.kind,
      isBonus: d.isBonus,
      itemWeighting: 'equal',
      items: Array.from({ length: count }, (_, i) => ({
        id: newId(),
        name: count === 1 ? name : `${name} ${i + 1}`,
        status: 'pending' as const,
      })),
    };
  });
  const title = draft.title?.trim();
  return {
    id: newId(),
    termId,
    schemaVersion: 1,
    code: draft.code.trim(),
    ...(title ? { title } : {}),
    ...(draft.section?.trim() ? { section: draft.section.trim() } : {}),
    units: draft.units,
    includeInAverage: true,
    assumption: defaults?.defaultAssumption ?? { mode: 'courseAverage', fallback: 75 },
    components,
    rules,
    source: draft.source ?? { kind: 'manual' },
  };
}
