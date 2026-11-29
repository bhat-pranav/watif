import type { Course } from '@watif/schema';

/** Plain-English sentence for a rule, naming components via `name`. */
export function describeRule(
  rule: Course['rules'][number],
  name: (id: string) => string,
  itemCount: (componentId: string) => number,
): string {
  switch (rule.type) {
    case 'bestOf':
      return `Only your best ${rule.keep} of ${itemCount(rule.componentId)} in ${name(rule.componentId)} count.`;
    case 'replaceIfHigher':
      return `${name(rule.source)} replaces ${name(rule.target)} if it is higher.`;
    case 'passRequirement':
      return `You must score at least ${rule.minPercent}% on ${rule.componentIds.map(name).join(', ')}.`;
    case 'weightTransfer':
      return `Weight of ${name(rule.from)} moves to ${rule.to.map(name).join(', ')}.`;
  }
}

export function ruleText(course: Course, rule: Course['rules'][number]): string {
  return describeRule(
    rule,
    (id) => course.components.find((k) => k.id === id)?.name ?? 'a component',
    (id) => course.components.find((k) => k.id === id)?.items.length ?? 0,
  );
}
