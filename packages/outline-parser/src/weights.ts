export interface WeightResult {
  weight: number;
  itemCount?: number;
  warning?: string;
}

const NUM = String.raw`(\d+(?:\.\d+)?)`;
const TIMES = new RegExp(`^${NUM}\\s*%?\\s*[x×]\\s*(\\d+)`, 'i');
const RANGE = new RegExp(`^${NUM}\\s*%?\\s*[-–—]\\s*${NUM}\\s*%?`);
const PLAIN = new RegExp(`^${NUM}\\s*%?`);

/** Parse an outline weight cell: "20%", "20", "10% x 2", "10-20%", "TBD". Never rounds. */
export function parseWeight(text: string): WeightResult {
  const t = text.trim();
  if (t === '') return { weight: 0, warning: 'Weight is empty; set to 0.' };

  const times = TIMES.exec(t);
  if (times) {
    const per = Number(times[1]);
    const count = Number(times[2]);
    if (count >= 1) return { weight: per * count, itemCount: count };
  }

  const range = RANGE.exec(t);
  if (range) {
    const lo = Number(range[1]);
    const hi = Number(range[2]);
    return {
      weight: (lo + hi) / 2,
      warning: `Weight range "${t}" replaced by its midpoint.`,
    };
  }

  const plain = PLAIN.exec(t);
  if (plain) return { weight: Number(plain[1]) };

  return { weight: 0, warning: `Could not read weight "${t.slice(0, 40)}"; set to 0.` };
}
