import type { DraftComponent, ParseWarning, RuleHint } from './types';

const MAX_QUOTE = 200;
// Words too generic to identify a component ("final grade" must not match "Final Team Project").
const STOP = new Set([
  'module',
  'modules',
  'course',
  'total',
  'with',
  'from',
  'that',
  'this',
  'final',
  'grade',
  'grades',
  'mark',
  'marks',
  'score',
  'scores',
  'point',
  'points',
]);

const TIMES = /(\d+(?:\.\d+)?)\s*%\s*[x×]\s*(\d+)/i;
const EACH = /(\d+(?:\.\d+)?)\s*%\s*each/i;
const HIGHEST = /\bhighest\s+(\d+)/i;
const BEST_OF = /\bbest\s+(\d+)\s+of\s+(\d+)/i;
const AT_LEAST = /\bat least\s+(\d+)\s+out of\s+(\d+)/i;
const TOTAL = /\(total\s+(\d+)\)/i;
const BONUS = /\bbonus\b/i;
const ADJUST = /peer[- ](?:evaluation|assessment|review)|scaled by|adjusted (?:by|based)/i;

export const quoteOf = (sentence: string): string =>
  sentence.length <= MAX_QUOTE ? sentence : `${sentence.slice(0, MAX_QUOTE - 1)}…`;

export function splitSentences(blocks: readonly string[]): string[] {
  return blocks
    .flatMap((b) => b.split(/(?<=[.!?])\s+(?=[A-Z(])|\n+/))
    .map((s) => s.trim())
    .filter((s) => s !== '');
}

/** Lower-cased word stems of 4+ letters ("Commentaries" and "commentary" both give "commentar"). */
function stems(text: string): Set<string> {
  const out = new Set<string>();
  for (const w of text.toLowerCase().match(/\p{L}{4,}/gu) ?? []) {
    if (STOP.has(w)) continue;
    out.add(w.replace(/(?:ies|y|es|s)$/, ''));
  }
  return out;
}

/** Index of the component whose name shares the most word stems with the sentence; null if none or tied. */
function guessComponent(sentence: string, components: readonly DraftComponent[]): number | null {
  const words = stems(sentence);
  let best = -1;
  let bestScore = 0;
  let tied = false;
  components.forEach((c, i) => {
    let score = 0;
    for (const s of stems(c.name)) if (words.has(s)) score += 1;
    if (score > bestScore) {
      best = i;
      bestScore = score;
      tied = false;
    } else if (score === bestScore && score > 0) {
      tied = true;
    }
  });
  return bestScore > 0 && !tied ? best : null;
}

export function extractHints(
  prose: readonly string[],
  components: readonly DraftComponent[],
): { hints: RuleHint[]; warnings: ParseWarning[] } {
  const hints: RuleHint[] = [];
  const warnings: ParseWarning[] = [];
  const perItem = new Map<number, Set<number>>();
  const totals = new Map<number, number>();
  let last: number | null = null;
  let n = 0;
  const nextId = () => `h${++n}`;

  const addBestOf = (
    componentIndex: number | null,
    keep: number,
    of: number | undefined,
    quote: string,
  ) => {
    if (of === undefined && componentIndex !== null) of = totals.get(componentIndex);
    const dup = hints.find(
      (h) =>
        h.type === 'bestOf' &&
        h.keep === keep &&
        (componentIndex === null ? h.quote === quote : h.componentIndex === componentIndex),
    );
    if (dup && dup.type === 'bestOf') {
      if (dup.of === undefined && of !== undefined) dup.of = of;
      return;
    }
    hints.push({
      id: nextId(),
      type: 'bestOf',
      componentIndex,
      keep,
      ...(of !== undefined ? { of } : {}),
      quote,
    });
  };

  for (const sentence of splitSentences(prose)) {
    const quote = quoteOf(sentence);
    const own = guessComponent(sentence, components);
    // Outline prose runs on across sentences ("complete at least 5 of them. The highest 5 count"),
    // so a sentence naming no component inherits the last one named. Bonus and adjustment hints
    // stay with their own sentence.
    const guess = own ?? last;
    if (own !== null) last = own;
    const total = TOTAL.exec(sentence);
    if (total && own !== null) totals.set(own, Number(total[1]));

    const times = TIMES.exec(sentence);
    if (times) {
      const per = Number(times[1]);
      const count = Number(times[2]);
      // Fall back to the one component whose weight equals per * count.
      let idx = guess;
      if (idx === null) {
        const matches = components.flatMap((c, i) =>
          Math.abs(c.weight - per * count) < 0.01 ? [i] : [],
        );
        idx = matches.length === 1 ? (matches[0] ?? null) : null;
      }
      hints.push({
        id: nextId(),
        type: 'itemCount',
        componentIndex: idx,
        count,
        perItem: per,
        quote,
      });
      if (idx !== null) {
        const c = components[idx];
        if (c && Math.abs(c.weight - per * count) > 0.01) {
          warnings.push({
            code: 'item-weight-mismatch',
            message: `${c.name}: "${per}% x ${count}" is ${per * count}%, but the table says ${c.weight}%.`,
          });
        }
        perItem.set(idx, (perItem.get(idx) ?? new Set()).add(per));
      }
    }

    const each = EACH.exec(sentence);
    if (each && guess !== null) {
      perItem.set(guess, (perItem.get(guess) ?? new Set()).add(Number(each[1])));
    }

    const bestOf = BEST_OF.exec(sentence);
    if (bestOf) addBestOf(guess, Number(bestOf[1]), Number(bestOf[2]), quote);
    const atLeast = AT_LEAST.exec(sentence);
    if (atLeast) addBestOf(guess, Number(atLeast[1]), Number(atLeast[2]), quote);
    const highest = HIGHEST.exec(sentence);
    if (highest) addBestOf(guess, Number(highest[1]), undefined, quote);

    if (BONUS.test(sentence)) {
      hints.push({ id: nextId(), type: 'bonus', componentIndex: own, quote });
    }
    if (ADJUST.test(sentence)) {
      const name = own !== null ? `${components[own]?.name}: ` : '';
      warnings.push({
        code: 'adjustment',
        message: `${name}grade may be adjusted ("${quote}"). WatIf does not model this; enter a score override if needed.`,
      });
    }
  }

  for (const [idx, values] of perItem) {
    if (values.size > 1) {
      warnings.push({
        code: 'conflicting-item-weights',
        message: `${components[idx]?.name}: the outline gives different per-item weights (${[...values].join('%, ')}%). Check the item count and weights.`,
      });
    }
  }
  // "4% x 5" next to "best 5 of 7" describes the counted items, not the total. An item-count
  // hint equal to keep would shrink the total to keep and silently drop the bestOf rule.
  const redundant = (h: RuleHint) =>
    h.type === 'itemCount' &&
    h.componentIndex !== null &&
    hints.some(
      (o) => o.type === 'bestOf' && o.componentIndex === h.componentIndex && o.keep === h.count,
    );
  return { hints: hints.filter((h) => !redundant(h)), warnings };
}
