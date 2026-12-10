# Simulation Engine Fidelity Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make busy % and reply time mean the same thing on every part size, make every lesson's verdict hold on every seed, and re-tune all 22 lessons to match.

**Architecture:** Keep 1 dot = 50 requests. Dots arrive with Gamma(50) gaps (the time 50 Poisson requests take), servers still use `50 / capacity` s of capacity per dot, but the reply time they report is queue wait + a fixed per-hop work time. Fairness tests grade on a seed sweep.

**Tech Stack:** TypeScript, React 19, Vite, Vitest, oxlint.

**Spec:** `docs/superpowers/specs/2026-12-10-sim-engine-fidelity-design.md`

## Global Constraints

- No visual changes: `REQ_PER_DOT` stays 50.
- `lag`, pools, call timeouts, breakers, dedupe, eject-slow keep their meaning.
- No lesson's intended answer changes without owner sign-off; record any forced change in `HANDOFF-ui-build.md` under "Open owner decisions".
- Commits: plain messages, author Minh Long Vu, **no Claude co-author or session trailers**.
- Done means: `npx vitest run` all green, `npx oxlint` 0 errors, `npm run build` clean, lesson pages still fit 1912x948 with no overflow.

## Review Focus

- A lesson at low traffic (e.g. 100 req/s, ~2 dots/s): Gamma gaps must still give a sensible stream, not long silences. Test in Task 1.
- A tiny part (capacity 250-300) at 70% busy must not fail more than 0.5% over 10 seeds. Test in Task 2.
- Reply time through a chain (web -> cache -> db) must add one work time per hop, not per-capacity time. Test in Task 2.
- Traffic changes mid-case (`setTraffic`) must restart the gap at the new rate, not keep a long Gamma gap from a quiet period. Test in Task 1.
- Lessons whose text quotes ms numbers or busy % (Caching, Tail Latency, CDN, Zones, Circuit Breakers) must quote numbers the new engine actually shows. Checked in Task 4 by a grep of quoted numbers against measured values.

---

### Task 1: Smooth arrivals

**Files:**
- Modify: `src/sim/rng.ts` (add `gamma`), `src/sim/world.ts` (shopper spawn in `setTraffic`/`stepWorld`, bot spawn in `setBots`/`stepWorld`)
- Test: `tests/sim/arrivals.test.ts` (new)

**Interfaces:**
- Produces: `Rng.gamma(k: number, rate: number): number` (sum of `k` exponentials of `rate`); `const dotGap = (w: World, reqPerSec: number) => w.rng.gamma(REQ_PER_DOT, reqPerSec)` used for every shopper and bot spawn.

- [ ] **Step 1: Write the failing tests** in `tests/sim/arrivals.test.ts`:
  - `gamma(50, 1000)` over 5,000 draws: mean within 2% of 0.05, coefficient of variation within 0.12-0.16 (1/sqrt 50 = 0.141).
  - A world at 2,000 req/s for 20 s: dots spawned within 3% of 800; std-dev of dots per 1-s window below 3 (Poisson-of-dots would be ~6.3).
  - A world at 100 req/s, then `setTraffic(w, 2000)` at t=5: dots in t=5..10 within 10% of 200.
- [ ] **Step 2:** `npx vitest run tests/sim/arrivals.test.ts`; expected FAIL (`gamma` not a function).
- [ ] **Step 3:** Implement `gamma` in `rng.ts`, switch shopper and bot spawns to `dotGap`.
- [ ] **Step 4:** Run the new test; expected PASS. Run `npx vitest run tests/sim`; note (don't fix yet) any sim tests whose numbers moved.
- [ ] **Step 5:** Commit `sim: dots arrive with request-level roughness (Gamma(50) gaps)`.

### Task 2: Reply time independent of server size

**Files:**
- Modify: `src/sim/constants.ts` (add `WORK_S`, `QUEUE_MIN_DOTS`), `src/sim/blocks/server.ts:6-17, 45-50, 82-106`
- Test: `tests/sim/fidelity.test.ts` (new); update numbers in existing `tests/sim/*.test.ts` that assumed per-capacity latency

**Interfaces:**
- Consumes: Task 1 spawns.
- Produces: `WORK_S` (start at 0.012 s, matching the "~12 work" comment in `tests/sim/latency.test.ts`), `QUEUE_MIN_DOTS` (start at 4). Server queue items record `start` time; the reported `total` = `acc + (start - enq) + WORK_S (+ lag)`. `qmax = Math.max(QUEUE_MIN_DOTS, Math.round(TIMEOUT_S * capacity / REQ_PER_DOT))`.

- [ ] **Step 1: Write the failing tests** in `tests/sim/fidelity.test.ts` (use `direct`/`server` from `tests/sim/helpers.ts`, 25 s steady load, seeds 1-10):
  - at 50% busy, the average reply time of a 300-capacity server and a 3,000-capacity server differ by under 10 ms;
  - a 300-capacity server at 70% busy fails under 0.5% on every seed; at 90% under 2%;
  - a 300-capacity server at 130% busy fails over 15% (overload still shows);
  - web -> db chain at 30% busy: reply time = 40 ms network + 2 x `WORK_S` within 8 ms.
- [ ] **Step 2:** Run it; expected FAIL on the size and 70% checks.
- [ ] **Step 3:** Implement in `server.ts`. Keep occupancy (`service`) as is so busy % and the balancer's least-busy estimate stay correct.
- [ ] **Step 4:** Run `tests/sim/fidelity.test.ts` PASS; run `npx vitest run tests/sim tests/render` and update expected numbers that moved for the right reason (state the reason in the test comment). If the 70% check cannot pass with A, stop and report: the spec's fallback is approach B.
- [ ] **Step 5:** Commit `sim: reply time is queue wait + fixed work; queue floor for small parts`.

### Task 3: Seed-sweep fairness

**Files:**
- Modify: `tests/lessons/fairness.ts`, every `tests/lessons/*.fairness.test.tsx`

**Interfaces:**
- Produces: `export const SEEDS = [1..10]`; `export function verdictOnAllSeeds(L: Lesson, d: Design, accepted: boolean): number[]` returns the seeds that disagree (empty = holds).

- [ ] **Step 1:** Add the helper. In each lesson's fairness test, add `it('keeps its verdicts on every seed')`: the lesson's intended answers (from its existing `checkOneCheapest`/`passingDesigns` expectations) and named traps return `[]`. Replace looser allowances such as first-server's `midFailed >= 13`.
- [ ] **Step 2:** Run `npx vitest run tests/lessons`; expected: failures. Save the failing list (lesson, design, seeds) as the Task 4 worklist in `../HANDOFF-ui-build.md`.
- [ ] **Step 3:** Commit `test: lesson verdicts must hold on 10 seeds` (red tests allowed on this commit only if Task 4 follows on the same branch; otherwise mark them `it.fails` with the worklist).

### Task 4: Re-tune lessons (four batches)

**Files:** `src/lessons/<lesson>.tsx` and its fairness test. Batches: (a) first-server, scaling-up, load-balancing, caching, rate-limiting, failover; (b) message-queues, cdn, read-replicas, sharding, autoscaling; (c) retries, estimation, zones, circuit-breakers; (d) sessions, cold-caches, consistent-hashing, replication, tail-latency, idempotency, bulkheads.

For each lesson, in order:
- [ ] Run its fairness test; for each disagreeing seed, fix the *case* (longer busy plateau, wider margin, threshold) rather than the intended answer.
- [ ] Re-measure every number the lesson's text, worksheet, hints and quiz quote (ms, busy %, fail %) and update them; worksheet answers must still compute from the stated inputs.
- [ ] Check the Problem and Learn demos look right (audit: lesson 1 Learn step, lesson 4 Problem were broken by the engine fault; confirm they now behave as the text says).
- [ ] Run its fairness test + `tests/lesson` green; commit per batch `lessons: re-tune <batch> for the new engine`.

### Task 5: Verify and hand off

- [ ] `npx vitest run` (all green), `npx oxlint` (0 errors), `npm run build`.
- [ ] Screen-fit check of every lesson's stages at 1912x948 (existing helper in `../shots/tools`).
- [ ] Update `../HANDOFF-ui-build.md` and memory: what changed, any intended-answer changes needing owner sign-off.
- [ ] Commit; fast-forward `main` only after the owner has looked at it.
