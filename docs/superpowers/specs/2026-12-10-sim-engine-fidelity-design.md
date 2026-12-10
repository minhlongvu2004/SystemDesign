# Simulation engine fidelity fix (approved 2026-12-10)

## Why
The audit (`../audit/SUMMARY.md`, items 1 and 2; details in `audit/lessons-01-04.md` C1 and C4) found two engine faults that make
several lessons teach the wrong thing or grade by luck:

1. **Batch distortion.** One dot = 50 requests, and dots arrive as a Poisson stream *of dots*. Arrival bursts are therefore
   ~7x (sqrt 50) rougher than real traffic. Servers serve one dot at a time in `50 / capacity` seconds and report that as the reply time.
   - small parts drop requests at 50-70% busy (qmax is only 3 dots at 300 req/s);
   - the "safe" busy % depends on part size;
   - a bigger server answers each request faster (17 ms vs 167 ms per dot), which mixes up throughput and latency.
2. **Seed luck.** Hidden cases are short (5-11 s), so near-miss designs pass on some seeds and fail on others (lessons 5, 9, 10, 11).
   The fairness tests mostly grade one seed.

## Goals
- Busy % means the same thing on every part size: a part at 70% busy does not drop requests.
- Reply time per request does not depend on server size; a bigger server handles *more* requests, not each one faster.
- Every lesson's verdicts (intended answers pass, named traps fail) hold on every seed tested, not just the shipped seed.
- All 22 lessons re-tuned so their text, worksheet numbers and hints match the new engine.

## Non-goals
- No visual changes: 1 dot still stands for 50 req/s on screen.
- The per-lesson content fixes from the audit (wrong quiz key, Rate Limiting priority bug, CDN "cache everything", etc.) are the
  next project, not this one, unless a re-tune forces the same edit.
- "Make it more fun / varied" is a separate project, still being discussed with the owner.

## Anti-goals
- Grading that becomes slower enough to make Submit feel laggy, or the test suite unusably slow.
- Old lessons silently changing meaning: each lesson's intended answer stays the intended answer unless the owner agrees.

## Approaches
- **A (chosen): smooth arrivals + fixed per-request work time.** Keep 50 requests per dot. Space dots by the time 50 Poisson requests
  take (Gamma(50, rate) gaps instead of exponential), so arrival roughness matches real request-level traffic. A server still needs
  `50 / capacity` s of capacity per dot (throughput), but the reply time it reports is queue wait + a fixed per-request work time that
  does not depend on capacity. Queue limit stays time-based, with a small floor so tiny parts are not cut off at 2-3 dots.
  Cheap, keeps visuals and run speed.
- **B: finer grain** (e.g. 5-10 requests per unit, draw a fraction). Most faithful, but 5-10x more objects per run, slower grading and
  fairness tests, and reply time still tracks capacity unless the server model also changes.
- **C: only floor the queue size.** Fixes early drops but leaves rough arrivals, size-dependent latency and seed luck.

Owner approved the direction in chat ("yes"); A is the builder's pick for how. If measurement shows A cannot make busy % size-independent,
fall back to B and say so.

## Design
- `world.ts`: shopper and bot dot spawns use Gamma(50) gaps (sum of 50 exponentials of the request rate; add `gamma`/`erlang` to `rng.ts`).
  Traffic bursts stay as explicit lesson events.
- `server.ts`: per-dot occupancy stays `REQ_PER_DOT / capacity`. Reply time accumulates the time the dot waited in the queue plus a
  fixed `WORK_S` per hop (constant in `constants.ts`; databases may use their own), not the occupancy. `lag`, pools, call timeouts and
  breakers keep their meaning.
- Queue limit: still `TIMEOUT_S` of work, floored at a few dots.
- Fairness: every lesson's fairness test checks its intended answers and named traps on a seed sweep (at least 10 seeds). Short hidden
  cases get longer busy plateaus or wider margins until that holds.
- Re-tune each lesson: thresholds (`maxMs`, `maxP95`, fail %), quoted ms and busy % in text, worksheet answers, hints, mood thresholds.

## Left to the builder
- Exact `WORK_S` values, the queue floor, seed count, and per-lesson re-tune numbers.
- Whether `maxMs` targets in old lessons shift (they will, since base reply time changes); keep each lesson's story true.
- Verification: full test suite, lint, build, and the lesson pages still fit one screen.
