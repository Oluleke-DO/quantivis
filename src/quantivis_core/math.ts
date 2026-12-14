import type { DistributionStats, ExceedancePoint, ThreePointEstimate } from "./types";

/**
 * Deterministic 32-bit PRNG (Mulberry32) so every simulation is reproducible
 * when given the same seed.
 */
export function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Standard normal sample via Box-Muller transform. */
function sampleNormal(rng: () => number): number {
  let u1 = rng();
  while (u1 <= 1e-12) u1 = rng();
  const u2 = rng();
  return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
}

/** Marsaglia and Tsang's method for Gamma(shape, 1). */
export function sampleGamma(shape: number, rng: () => number): number {
  if (shape <= 0) {
    throw new Error(`Gamma shape must be > 0, got ${shape}`);
  }
  if (shape < 1) {
    const u = Math.max(rng(), 1e-12);
    return sampleGamma(shape + 1, rng) * Math.pow(u, 1 / shape);
  }
  const d = shape - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);
  while (true) {
    const x = sampleNormal(rng);
    const v = Math.pow(1 + c * x, 3);
    if (v <= 0) continue;
    const u = rng();
    if (u < 1 - 0.0331 * Math.pow(x, 4)) return d * v;
    if (Math.log(Math.max(u, 1e-12)) < 0.5 * x * x + d * (1 - v + Math.log(v))) {
      return d * v;
    }
  }
}

/** Beta(alpha, beta) sample in [0, 1]. */
export function sampleBeta(alpha: number, beta: number, rng: () => number): number {
  const x = sampleGamma(alpha, rng);
  const y = sampleGamma(beta, rng);
  if (x + y === 0) return 0.5;
  return x / (x + y);
}

/**
 * Modified PERT distribution sample for 3-point estimates (low, likely, high).
 * Default lambda = 4 matches standard PERT weighting.
 */
export function samplePert(
  estimate: ThreePointEstimate,
  rng: () => number,
  lambda = 4
): number {
  const { low, likely, high } = estimate;
  if (high <= low) return low;
  const clampedLikely = Math.min(Math.max(likely, low), high);
  const mean = (low + lambda * clampedLikely + high) / (lambda + 2);
  const alpha =
    mean === clampedLikely
      ? 1 + lambda / 2
      : ((mean - low) * (2 * clampedLikely - low - high)) /
        ((clampedLikely - mean) * (high - low));
  const safeAlpha = Math.max(alpha, 0.05);
  const safeBeta = Math.max((safeAlpha * (high - mean)) / Math.max(mean - low, 1e-9), 0.05);
  const unit = sampleBeta(safeAlpha, safeBeta, rng);
  return low + unit * (high - low);
}

/** Poisson(rate) sample using Knuth for small rates and normal approx for large rates. */
export function samplePoisson(rate: number, rng: () => number): number {
  if (rate <= 0) return 0;
  if (rate > 50) {
    return Math.max(0, Math.round(rate + Math.sqrt(rate) * sampleNormal(rng)));
  }
  const l = Math.exp(-rate);
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= rng();
  } while (p > l);
  return k - 1;
}

function quantile(sorted: Float64Array, q: number): number {
  if (sorted.length === 0) return 0;
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (base + 1 < sorted.length) {
    return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
  }
  return sorted[base];
}

export function computeDistributionStats(
  rawSamples: Float64Array,
  curvePoints = 25
): DistributionStats {
  const n = rawSamples.length;
  if (n === 0) {
    return {
      mean: 0,
      median: 0,
      p90: 0,
      p95: 0,
      min: 0,
      max: 0,
      lossEventProbability: 0,
      exceedanceCurve: [],
    };
  }

  let sum = 0;
  let nonZeroCount = 0;
  for (let i = 0; i < n; i++) {
    sum += rawSamples[i];
    if (rawSamples[i] > 0) nonZeroCount++;
  }

  const sorted = Float64Array.from(rawSamples).sort();
  const min = sorted[0];
  const max = sorted[n - 1];
  const p99 = quantile(sorted, 0.99);
  const upperBound = Math.max(p99, max * 0.8, 1);

  const exceedanceCurve: ExceedancePoint[] = [];
  for (let i = 0; i <= curvePoints; i++) {
    const threshold = (upperBound * i) / curvePoints;
    // Binary search for first element > threshold
    let lo = 0;
    let hi = n;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (sorted[mid] <= threshold) lo = mid + 1;
      else hi = mid;
    }
    exceedanceCurve.push({
      threshold,
      probability: (n - lo) / n,
    });
  }

  return {
    mean: sum / n,
    median: quantile(sorted, 0.5),
    p90: quantile(sorted, 0.9),
    p95: quantile(sorted, 0.95),
    min,
    max,
    lossEventProbability: nonZeroCount / n,
    exceedanceCurve,
  };
}
