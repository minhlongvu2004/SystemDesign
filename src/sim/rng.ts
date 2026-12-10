export interface Rng {
  /** Uniform in [0, 1). */
  next(): number
  /** Exponential wait for a Poisson process with the given rate (events per second). */
  expo(rate: number): number
  /** Wait for the k-th event of a Poisson process with the given rate: the gap between dots that each carry k requests. */
  gamma(k: number, rate: number): number
}

/** mulberry32: small, fast, seedable. */
export function createRng(seed: number): Rng {
  let a = seed >>> 0
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const expo = (rate: number) => -Math.log(1 - next()) / rate
  const gamma = (k: number, rate: number) => {
    let t = 0
    for (let i = 0; i < k; i++) t += expo(rate)
    return t
  }
  return { next, expo, gamma }
}
