// Paired bootstrap for small-n ablation studies. Runs are paired by
// (caseKey, repetition); blocked/unresolved runs must be dropped before
// calling this function, never counted as zero.
export interface PairedBootstrapOptions {
  resamples?: number;
  seed?: number;
  /** Two-sided confidence level; 0.95 gives the 2.5/97.5 percentiles. */
  confidence?: number;
}

export interface PairedBootstrapResult {
  leftMean: number;
  rightMean: number;
  /** right - left on the observed pairs. */
  delta: number;
  lower: number;
  upper: number;
  resamples: number;
  pairs: number;
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6D2B79F5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
  };
}

function mean(values: readonly number[]): number {
  return values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length;
}

function percentile(sorted: readonly number[], p: number): number {
  if (sorted.length === 0) return 0;
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(sorted.length * p) - 1));
  return sorted[index] ?? 0;
}

/**
 * Resample paired units with replacement, compute right-left delta each time,
 * and return the percentile interval. A CI that includes 0 means the effect is
 * not distinguishable at this sample size.
 */
export function pairedBootstrap(
  left: readonly number[],
  right: readonly number[],
  options: PairedBootstrapOptions = {}
): PairedBootstrapResult {
  if (left.length !== right.length) throw new Error("pairedBootstrap 需要等长的配对样本");
  const pairs = left.length;
  const resamples = Math.max(1, Math.trunc(options.resamples ?? 2_000));
  const confidence = Math.min(0.999, Math.max(0.5, options.confidence ?? 0.95));
  const observedDelta = mean(right) - mean(left);
  if (pairs === 0) {
    return { leftMean: 0, rightMean: 0, delta: 0, lower: 0, upper: 0, resamples, pairs: 0 };
  }
  const random = mulberry32(options.seed ?? 42);
  const deltas: number[] = [];
  for (let sample = 0; sample < resamples; sample += 1) {
    let leftSum = 0;
    let rightSum = 0;
    for (let index = 0; index < pairs; index += 1) {
      const pick = Math.floor(random() * pairs);
      leftSum += left[pick] ?? 0;
      rightSum += right[pick] ?? 0;
    }
    deltas.push((rightSum - leftSum) / pairs);
  }
  deltas.sort((a, b) => a - b);
  const tail = (1 - confidence) / 2;
  return {
    leftMean: mean(left),
    rightMean: mean(right),
    delta: observedDelta,
    lower: percentile(deltas, tail),
    upper: percentile(deltas, 1 - tail),
    resamples,
    pairs
  };
}

/** Paired sign test: how many pairs improved, worsened or tied. */
export function pairedDirection(left: readonly number[], right: readonly number[]): { improved: number; worsened: number; tied: number } {
  if (left.length !== right.length) throw new Error("pairedDirection 需要等长的配对样本");
  let improved = 0;
  let worsened = 0;
  let tied = 0;
  for (let index = 0; index < left.length; index += 1) {
    const delta = (right[index] ?? 0) - (left[index] ?? 0);
    if (delta > 0) improved += 1;
    else if (delta < 0) worsened += 1;
    else tied += 1;
  }
  return { improved, worsened, tied };
}
