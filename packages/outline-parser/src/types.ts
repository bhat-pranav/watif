// Parser output types. These are transient (never persisted); the web app maps a reviewed
// draft into the schema's Course via buildCourse, so persisted shapes still come from @watif/schema.

export type ComponentKind =
  'assignment' | 'quiz' | 'lab' | 'midterm' | 'final' | 'project' | 'participation' | 'other';

export interface DraftComponent {
  name: string;
  /** 0..100 percent of the course grade. */
  weight: number;
  kind: ComponentKind;
  isBonus: boolean;
  itemCount: number;
  dueDate?: string;
}

export interface CourseDraft {
  code: string;
  title?: string;
  section?: string;
  term?: string;
  outlineId?: string;
  components: DraftComponent[];
}

interface HintBase {
  id: string;
  /** Index into draft.components, or null when no component could be matched. */
  componentIndex: number | null;
  /** The source sentence, at most 200 characters. */
  quote: string;
}

export type RuleHint =
  | (HintBase & { type: 'bestOf'; keep: number; of?: number })
  | (HintBase & { type: 'itemCount'; count: number; perItem: number })
  | (HintBase & { type: 'bonus' });

export interface ParseWarning {
  code:
    | 'no-table'
    | 'no-weight-column'
    | 'weight-range'
    | 'weight-missing'
    | 'weight-sum'
    | 'multiple-tables'
    | 'item-weight-mismatch'
    | 'conflicting-item-weights'
    | 'adjustment';
  message: string;
}

export type Confidence = 'high' | 'medium' | 'low';

export interface ParseResult {
  draft: CourseDraft;
  hints: RuleHint[];
  warnings: ParseWarning[];
  confidence: Confidence;
}
