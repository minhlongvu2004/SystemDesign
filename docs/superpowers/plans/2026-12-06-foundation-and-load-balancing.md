# Foundation + Load Balancing Lesson Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the site's foundation: the app shell, the simulation engine, the lesson-file format, the progress store and the home page. Prove it by porting the approved Load Balancing prototype into a real lesson that the owner can play locally.

**Architecture:**
- **Simulation (`src/sim/`):** a pure TypeScript engine with no DOM. It uses seeded randomness and a fixed time step, so a design always gets the same grade.
- **Rendering (`src/render/`):** canvas drawing that reads the simulation's state.
- **Lessons (`src/lessons/*.tsx`):** each lesson is one `.tsx` data file. A generic React lesson page (`src/lesson/`) builds the six parts from it.
- **Building blocks:** the extension point for later lessons. Each part (shoppers, server, balancer) is a behaviour plus a drawing, registered by kind.

**Tech Stack:** Vite, React 18+, TypeScript (strict), Vitest, @testing-library/react, @testing-library/user-event, jsdom, vitest-canvas-mock. No other runtime dependencies.

**Spec:** `docs/superpowers/specs/2026-12-06-system-design-learning-site-design.md`

**Visual and behaviour reference:** `docs/prototypes/load-balancing-lesson-prototype.html`. Open it in a browser before Tasks 6 to 10.
- Its drawing code is the source for colours, shapes and state rules: `draw()`, `face()`, `rackIcon()`, `MOODS`, `drawChart()`.
- Its CSS is the source for the page styling.
- Port its look and feel, not its structure.

**Scope:** this plan covers only the foundation and lesson 3. Lessons 1, 2, 4, 5 and 6 each get their own plan later, after the owner approves this one in use (spec §9).

## Global Constraints

- **Look:** light only, with a white page and dark text. No neon, no glow on text, no dark panels and no dark mode (spec §2, §8).
- **Fonts:** Inter for reading text, at about 16px. JetBrains Mono only for labels, numbers and code (spec §3, §8).
- **Hosting:** browser only, with no backend. It must build to static files that work from any sub-path (Vite `base: './'`) (spec §3).
- **2D only:** canvas 2D, with no 3D libraries (spec §3).
- **Progress:** stored in `localStorage` with no login. Losing it is acceptable (spec §3).
- **Grading:** must be deterministic. The same design always gets the same verdict (spec §5.4).
- **Metrics:** come from the simulation of the learner's design, never scripted (spec §2).
- **Wording:** nothing copied from Designed to Scale, whether text, titles or step headings (spec §2).
- **Accessibility:**
  - every control works with the keyboard
  - text meets WCAG AA contrast
  - colour is never the only signal
  - `prefers-reduced-motion` turns off the shake and pulse
- **Screens:** desktop first, but nothing may break at 375px wide.
- **Files:** one responsibility per file. The simulation code must not import React or touch the DOM.

## Review Focus

These failure modes are implied by the spec but no feature test covers them naturally. Each one has a pinning test, added in the task named.

1. **Worksheet answers in everyday formats** ("3,000", "$450", " 300 ", "3000 req/s") must be read as numbers. Letters or an empty box must not count as wrong answers. → Task 10 `parseAnswer` tests.
2. **Background tab or slow frames:** when the browser pauses animation and resumes with a huge time gap, there must be no flood of dots and no freeze. The grade must not change. → Task 8 `frameSteps` test.
3. **Leaving Submit mid-run, or reloading:** the run stops cleanly. Parts can't be edited while a run is active, and a half-finished run is never saved as accepted. → Task 9 tests.
4. **`localStorage` missing, full or holding corrupt JSON** (private mode, a hand-edited value): the site still works and starts with empty progress. → Task 11 store tests.
5. **A deep link to a locked lesson, an unknown lesson or a bad tab number** goes to the home page with a short note. It never shows a blank page. → Task 11 route tests.

---

## File Structure

```
index.html                     Vite entry; loads fonts
vite.config.ts                 base './', vitest config (jsdom, setup file)
src/main.tsx                   mounts <App/>
src/app/App.tsx                hash routing → HomePage | LessonPage
src/app/route.ts               parseHash / lessonHash
src/app/Nav.tsx                terminal-prompt nav
src/styles/tokens.css          colours, fonts, spacing (from prototype CSS)
src/styles/app.css             layout and components
src/sim/constants.ts           engine constants
src/sim/rng.ts                 seeded random numbers
src/sim/types.ts               Topology, NodeSpec, World, LiveStats, CaseEvent…
src/sim/layout.ts              node positions on the 760×420 canvas
src/sim/world.ts               createWorld, stepWorld, setTraffic, killNode, liveStats
src/sim/blocks/index.ts        BLOCKS registry (the extension point)
src/sim/blocks/shoppers.ts     spawning requests
src/sim/blocks/server.ts       queue, service, time-based drop
src/sim/blocks/balancer.ts     rules + health checks
src/sim/runner.ts              test cases: startRun, stepRun, gradeAll
src/render/palette.ts          all drawing colours
src/render/icons.ts            rackIcon, balancerIcon, face
src/render/mood.ts             moodTarget, createMoodTracker
src/render/drawWorld.ts        draws a World
src/render/drawChart.ts        rolling traffic chart
src/lessons/types.ts           the lesson-file format
src/lessons/designs.ts         designCost, canAdd (generic over PartDef)
src/lessons/load-balancing.tsx lesson 3 content
src/lessons/index.ts           LESSONS + SECTIONS (home page order, planned lessons)
src/lesson/useSimulation.ts    rAF loop + SimController
src/lesson/useLessonState.ts   reducer for one lesson's UI state
src/lesson/LessonPage.tsx      header, tabs, two columns
src/lesson/SimPanel.tsx        canvas, metrics row, chart
src/lesson/stages/ProblemStage.tsx
src/lesson/stages/LearnStage.tsx
src/lesson/stages/BuildStage.tsx
src/lesson/stages/SubmitStage.tsx
src/lesson/stages/MathStage.tsx
src/lesson/stages/QuizStage.tsx
src/progress/store.ts          load/save/isUnlocked
src/progress/useProgress.ts    React hook over the store
src/home/HomePage.tsx          sections, lesson cards, lock state
tests/…                        mirrors src/ (e.g. tests/sim/world.test.ts)
```

---

### Task 1: Project skeleton, site chrome and git

**Files:**
- Create: everything Vite scaffolds, plus `src/app/App.tsx`, `src/app/Nav.tsx`, `src/styles/tokens.css`, `src/styles/app.css`, `tests/setup.ts`, `tests/app/App.test.tsx`, `.gitignore`

**Interfaces:**
- Produces: `<App/>`; CSS custom properties in `tokens.css` that later tasks use. Port the names from the prototype's `:root` and `[data-theme=day]` blocks (`--text`, `--muted`, `--accent`, `--line2`, `--card`, `--bad`, `--ok`, …), using only the day values.

- [ ] **Step 1: Initialise the repository.** Run `git init` in the project root. Add `.gitignore` with `node_modules/`, `dist/`, `.superpowers/` and `coverage/`. Commit `docs/` as the first commit: `git add docs .gitignore && git commit -m "docs: spec, inspiration, prototype"`.
- [ ] **Step 2: Scaffold.**
  - Run `npm create vite@latest scaffold-tmp -- --template react-ts`.
  - Move its contents into the project root and delete `scaffold-tmp`.
  - Install `vitest @testing-library/react @testing-library/user-event @testing-library/jest-dom jsdom vitest-canvas-mock` as dev dependencies.
  - In `vite.config.ts`, set `base: './'` and `test: { environment: 'jsdom', setupFiles: ['tests/setup.ts'] }`. `tests/setup.ts` imports `@testing-library/jest-dom/vitest` and `vitest-canvas-mock`.
  - Add the script `"test": "vitest run"`.
  - Delete the Vite demo content.
- [ ] **Step 3: Write the failing test** `tests/app/App.test.tsx`:
  ```tsx
  it('renders the nav prompt and a Lessons link', () => {
    render(<App />);
    expect(screen.getByText(/mlv@sysdesign/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'LESSONS' })).toBeInTheDocument();
  });
  ```
- [ ] **Step 4: Run** `npm test`. Expected: FAIL (nav missing).
- [ ] **Step 5: Implement `Nav` and `App`.**
  - `Nav` takes `{ command: string }` and renders `<b>mlv@sysdesign</b>:~$ {command}` plus a single `LESSONS` link to `#/`. Don't add SANDBOX or PROGRESS links: sandbox isn't in v1.
  - `App` renders `Nav` with `command="./lessons"` and an empty `<main>`.
  - `index.html` loads Inter (400–700) and JetBrains Mono (400–700) from Google Fonts. Copy the prototype's `<link>` lines.
  - Port the prototype's page CSS into `tokens.css` and `app.css`: nav, kicker, h1, lede, tabs, the two-column `.main` grid (`grid-template-columns: 430px minmax(0,1fr)`), cards, buttons, callouts, worksheet rows and case list.
  - Below 900px, `.main` becomes one column.
- [ ] **Step 6: Run** `npm test` and `npm run build`. Expected: PASS, and the build writes `dist/`.
- [ ] **Step 7: Commit:** `git commit -am "feat: app skeleton and site chrome"` (add new files first).

---

### Task 2: Engine core: random numbers, topology, layout, world

**Files:**
- Create: `src/sim/constants.ts`, `src/sim/rng.ts`, `src/sim/types.ts`, `src/sim/layout.ts`, `src/sim/world.ts`, `src/sim/blocks/index.ts`, `src/sim/blocks/shoppers.ts`
- Test: `tests/sim/rng.test.ts`, `tests/sim/layout.test.ts`, `tests/sim/world.test.ts`

**Interfaces:**
- Produces, in `constants.ts`: `W = 760`, `H = 420`, `STEP = 1/60`, `REQ_PER_DOT = 50`, `TIMEOUT_S = 0.5`, `NET_MS = 40`, `HEALTH_DETECT_S = 1.6`, `STATS_WINDOW_S = 1`.
- Produces, in `rng.ts`: `interface Rng { next(): number; expo(rate: number): number }` and `createRng(seed: number): Rng`. Use mulberry32. `expo(rate)` returns `-Math.log(1 - next()) / rate`.
- Produces, in `types.ts`:
  - `type NodeId = string`
  - `type BlockKind = 'shoppers' | 'server' | 'balancer'`
  - `type BalanceRule = 'rr' | 'random' | 'least'`
  - `interface NodeSpec { id: NodeId; kind: BlockKind; col: number; label: string; to?: NodeId[]; capacity?: number; color?: string; rule?: BalanceRule }`
  - `interface Topology { colX: number[]; nodes: NodeSpec[] }`
  - `type CaseEvent = { at: number; kind: 'kill'; node: NodeId } | { at: number; kind: 'killBiggestServer' }`
  - `interface LiveStats { served: number; dropped: number; dropPct: number; ms: number | null }`. `served` and `dropped` are in req/s.
  - `World`: `now`, `rng`, `topology`, `pos: Record<NodeId, {x,y}>`, `nodes: Record<NodeId, NodeState>`, `dots`, `falling`, `events` (the rolling window), `counters: { served: number; dropped: number }` (cumulative dots), `traffic`, `nextSpawn`, `scheduled: CaseEvent[]`. `Dot` and `NodeState` are exported from `types.ts` too. Their shapes are the implementer's choice, except for the server fields Task 3 lists.
- Produces, in `layout.ts`: `layout(t: Topology): Record<NodeId, {x: number; y: number}>`. `x` is `t.colX[node.col]`. Nodes in the same column stack around `H/2`: one node sits at `H/2`, otherwise `gap = min(92, 340/(n-1))` and `y = H/2 + (i - (n-1)/2) * gap`.
- Produces, in `world.ts`:
  - `createWorld(t: Topology, seed: number, scheduled?: CaseEvent[]): World`
  - `stepWorld(w: World): void`, which advances exactly `STEP`
  - `setTraffic(w: World, reqPerSec: number): void`, which only reschedules the next arrival when the value actually changes
  - `killNode(w: World, id: NodeId): void`
  - `liveStats(w: World): LiveStats`
- Produces, in `blocks/index.ts`: `interface BlockBehavior { create(spec: NodeSpec): NodeState; receive(w: World, id: NodeId, dot: Dot): void; step?(w: World, id: NodeId): void }` and `BLOCKS: Record<BlockKind, BlockBehavior>`. Adding a building block later means adding one entry here.
- **Request travel:** a dot moving between two nodes takes `clamp(distance / 600, 0.3, 0.6)` seconds. When it arrives, the engine calls `BLOCKS[target.kind].receive`. A served request sends a reply dot back to the shoppers node; it is visual only.
- **Arrivals:** Poisson, at `traffic / REQ_PER_DOT` dots per second, drawn from `w.rng`.
- **Scheduled events:** `stepWorld` fires `scheduled` events whose `at` has passed. Times are measured from world creation. `killBiggestServer` kills the alive server with the highest capacity; on a tie it kills the first in topology order.
- **`liveStats`:** counts serve and drop events in the last `STATS_WINDOW_S`. `ms` is the mean queue wait × 1000 + `NET_MS`, or `null` when nothing was served.

- [ ] **Step 1: Write the failing tests.**
  - `rng.test.ts`: `createRng(7)` gives the same first 5 values twice. `createRng(7)` and `createRng(8)` differ. All values are in `[0,1)`.
  - `layout.test.ts`:
    - One server at col 2 with `colX [80,320,620]` lands at `{x:620, y:210}`.
    - Three servers land at `y = 118, 210, 302`.
    - Six servers have a gap of `68`.
  - `world.test.ts`: use a topology of shoppers → one server with capacity 1000 (the server block comes in Task 3, so this test file starts with only these assertions):
    - With traffic 0, after 120 steps no dots exist.
    - `setTraffic(w, 500)` twice in a row does not change `w.nextSpawn` the second time.
    - Two worlds made with the same seed and steps match on `counters` and `dots.length` after 600 steps.
- [ ] **Step 2: Run** `npx vitest run tests/sim`. Expected: FAIL (modules missing).
- [ ] **Step 3: Implement** the modules above. Add a stub server block that only counts arrivals, so the world tests can run.
- [ ] **Step 4: Run** `npx vitest run tests/sim`. Expected: PASS.
- [ ] **Step 5: Commit:** `feat(sim): seeded world, layout, block registry`.

---

### Task 3: Server block: queue, service, time-based drop

**Files:**
- Create: `src/sim/blocks/server.ts` (replaces the stub)
- Test: `tests/sim/server.test.ts`

**Interfaces:**
- Consumes: `BlockBehavior`, `World`, `REQ_PER_DOT`, `TIMEOUT_S` (Task 2).
- Produces: a server `NodeState` with these fields, which Task 4's least-busy rule and Task 6's drawing read: `capacity`, `service` (= `REQ_PER_DOT / capacity` seconds per dot), `qmax` (= `round(TIMEOUT_S * capacity / REQ_PER_DOT)`), `queue: number[]` (enqueue times), `busy: {enq, end} | null`, `freeAt`, `inflight` (dots on their way to this server), `util` (smoothed: `util += (busy?1:0 - util) * min(1, STEP*2.5)`), `alive`, `killedAt`, `detected`, `lastDrop`, `lastServe`.
- **Behaviour:**
  - A request is dropped on arrival if the server is dead or `queue.length >= qmax`.
  - Otherwise it is queued and served first-in, first-out.
  - When service finishes, it counts as a serve with `wait = now - enq`.
  - Killing a server empties its queue and its busy slot.

- [ ] **Step 1: Write the failing tests**, each with shoppers → one server of capacity 1000, seed 1, measured over steps 2 s to 10 s:
  - At 800 req/s, `dropPct < 0.01`.
  - At 1,500 req/s, `dropPct` is between `0.28` and `0.38`. This is the capacity ceiling: about 1/3 is dropped.
  - At 1,500 req/s, the average `ms` is above 200.
  - After `killNode`, every new arrival is dropped and the queue is empty.
- [ ] **Step 2: Run** `npx vitest run tests/sim/server.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the server block. Within one step, loop "finish → start next" so a fast server can serve several dots per step (the prototype's inner loop, guarded at 40).
- [ ] **Step 4: Run** the tests. Expected: PASS.
- [ ] **Step 5: Commit:** `feat(sim): server block`.

---

### Task 4: Balancer block: rules and health checks

**Files:**
- Create: `src/sim/blocks/balancer.ts`
- Test: `tests/sim/balancer.test.ts`

**Interfaces:**
- Consumes: the server state fields from Task 3.
- Produces: `pickTarget(w: World, balancerId: NodeId): NodeId | null`.
  - Candidates are the balancer's `to` servers whose `detected` is false.
  - `'rr'` cycles through them using a counter kept on the balancer.
  - `'random'` uses `w.rng`.
  - `'least'` picks the lowest `(queue.length + (busy?1:0) + inflight) * service`; on a tie it picks the first.
  - No candidates means the request is dropped at the balancer.
- **Health checks:** in `stepWorld`, a dead server becomes `detected` once `now - killedAt > HEALTH_DETECT_S`. Requests routed to it before then are dropped on arrival.

- [ ] **Step 1: Write the failing tests:**
  - Round robin over 3 servers: 300 picks give exactly 100 each.
  - Least busy with one server of capacity 3000 and one of 1000, at 3,000 req/s for 10 s: `dropPct < 0.02`.
  - Round robin with the same two servers at 3,000 req/s: `dropPct > 0.1` (the small one overloads).
  - Three servers at 1,500 req/s with round robin, killing server C at t = 2 s:
    - some drops happen in 2.0–3.6 s
    - `detected` is true by 3.7 s
    - no drops happen in 4.5–8 s
  - No servers left: every request is dropped and nothing throws.
- [ ] **Step 2: Run** `npx vitest run tests/sim/balancer.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the balancer. Increment the server's `inflight` when a dot leaves the balancer and decrement it when the dot arrives.
- [ ] **Step 4: Run** the tests. Expected: PASS.
- [ ] **Step 5: Commit:** `feat(sim): balancer rules and health checks`.

---

### Task 5: Test runner: cases, grading, determinism

**Files:**
- Create: `src/sim/runner.ts`
- Test: `tests/sim/runner.test.ts`

**Interfaces:**
- Consumes: `createWorld`, `stepWorld`, `setTraffic`, `CaseEvent`.
- Produces:
  - `interface TrafficCase { name: string; desc: string; need: number; dur: number; from: number; at(t: number): number; events?: CaseEvent[] }`. `from` is when measuring starts within the case. `need` is the req/s the case requires, which hints use.
  - `interface CaseResult { pass: boolean; failPct: number; served: number; dropped: number }`
  - `interface RunOptions { mode: 'examples' | 'submit'; cases: TrafficCase[]; topology: Topology; seed: number; maxFailPct: number }`
  - `interface Run { opts: RunOptions; index: number; elapsed: number; world: World; results: CaseResult[]; done: boolean; failedAt: number | null; accepted: boolean }`
  - `startRun(opts: RunOptions): Run`
  - `stepRun(run: Run): void`
  - `gradeAll(opts: RunOptions): Run`, which is `startRun` followed by `stepRun` until `done`.
- **Rules:**
  - Each case starts a fresh `createWorld(topology, seed + index, case.events)`.
  - Every step sets traffic to `case.at(elapsed)` before stepping the world.
  - The case counts the dots served and dropped from `from` to `dur`.
  - `pass = failPct < maxFailPct && served > 0`.
  - **Submit** stops at the first failed case (`failedAt`). **Examples** always run every case.
  - `accepted` is true only when submit mode finishes with every case passing.

- [ ] **Step 1: Write the failing tests**, using fixture cases (a flat 800 req/s for 5 s, and a flat 3,000 req/s for 5 s) on a one-small-server topology:
  - Submit stops at case index 1: `results.length === 2` (case 0 passed, case 1 failed), `failedAt === 1`, `accepted === false`.
  - Examples mode with the same cases finishes with `results.length === 2`.
  - `gradeAll` called twice with the same options returns deep-equal `results`.
  - Stepping `startRun` manually gives the same results as `gradeAll`.
  - A `killBiggestServer` event at 1.5 s kills the server with capacity 3000 in a 3000 + 1000 topology.
- [ ] **Step 2: Run** `npx vitest run tests/sim/runner.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the runner.
- [ ] **Step 4: Run** the tests. Expected: PASS.
- [ ] **Step 5: Commit:** `feat(sim): deterministic test runner`.

---

### Task 6: Drawing: friendly icons, shopper face, mood, chart

**Files:**
- Create: `src/render/palette.ts`, `src/render/icons.ts`, `src/render/mood.ts`, `src/render/drawWorld.ts`, `src/render/drawChart.ts`
- Test: `tests/render/mood.test.ts`, `tests/render/drawWorld.test.ts`

**Interfaces:**
- Consumes: `World`, `LiveStats`, the server state fields.
- Produces:
  - `type Mood = 0 | 1 | 2` (happy, waiting, angry)
  - `moodTarget(s: LiveStats): Mood`: `dropPct > 0.05` → 2; `dropPct > 0.005 || (ms ?? 0) > 200` → 1; otherwise 0.
  - `createMoodTracker(): { update(target: Mood, dt: number): Mood }`. A change to a worse mood applies after the target has held for 0.4 s, a change to a better mood after 1.2 s. The hold resets whenever the target equals the current mood.
  - `drawWorld(ctx: CanvasRenderingContext2D, w: World, view: { mood: Mood; reducedMotion: boolean }): void`
  - `interface Sample { traffic: number; served: number; dropped: number }`
  - `drawChart(ctx, samples: Sample[], boundaries: number[], width: number, height: number): void`
- **Port from the prototype's drawing section:**
  - the white dot grid
  - the shoppers card with `face()` and `MOODS` (exact colours)
  - the balancer card (`#f4efff` / `#dccbff`, purple split-arrow icon)
  - the server cards with the rack icon and load bar
  - the link curves
  - dot colours (`DOTC`): one per server colour, grey `#64748b` on the way in, red `#ef4444` when dropped
- **Server card state rules** (from the prototype):
  - dead: faded
  - hot when `now - lastDrop < 0.6`: red, with a pulsing "!" and the subtitle "overloaded!"
  - idle when `now - lastServe > 1` and nothing is queued or busy
  - busy when `util > 0.85`: amber
  - otherwise healthy: green
- **Reduced motion:** with `reducedMotion`, the face does not shake and the "!" is drawn solid.
- **Scale note:** draw "1 dot ≈ 50 req/s" small, in the faint label colour, at the canvas's bottom-left.
- The four server colours come from `palette.ts`: `SERVER_COLORS = ['#3b82f6','#10b981','#f59e0b','#8b5cf6','#f97316','#0ea5e9']`.

- [ ] **Step 1: Write the failing tests.**
  - `mood.test.ts`:
    - `moodTarget({dropPct:0.06,…})` → 2
    - `{dropPct:0.01}` → 1
    - `{dropPct:0, ms:250}` → 1
    - `{dropPct:0, ms:60}` → 0
    - Tracker: target 2 held for 0.3 s → still 0; at 0.45 s → 2. Then target 0 held for 1.0 s → still 2; at 1.25 s → 0.
  - `drawWorld.test.ts` (canvas mock):
    - Drawing a world with a balancer and 4 servers mid-run does not throw.
    - The `fillText` calls include `"Shoppers"`, `"Server A"` and `"angry!"` when `view.mood === 2`.
- [ ] **Step 2: Run** `npx vitest run tests/render`. Expected: FAIL.
- [ ] **Step 3: Implement** the drawing modules.
- [ ] **Step 4: Run** the tests. Expected: PASS.
- [ ] **Step 5: Commit:** `feat(render): friendly-icon drawing and shopper mood`.

---

### Task 7: Lesson format and the Load Balancing lesson file

**Files:**
- Create: `src/lessons/types.ts`, `src/lessons/designs.ts`, `src/lessons/load-balancing.tsx`
- Test: `tests/lessons/designs.test.ts`, `tests/lessons/load-balancing.fairness.test.ts`

**Interfaces:**
- Consumes: `Topology`, `TrafficCase`, `CaseEvent`, `CaseResult`, `SERVER_COLORS`.
- Produces, in `types.ts`:
  - `type Design = Record<string, number | boolean | string>`
  - `PartDef`, a union of:
    - `{ type: 'count'; id; icon: string; label; spec: string; price: number; max: number }`
    - `{ type: 'toggle'; id; icon; label; spec; price }`
    - `{ type: 'choice'; id; label; options: { value: string; label: string }[]; showIf?: (d: Design) => boolean }`
  - `interface LearnStep { title: string; text: ReactNode; topology: Topology; traffic: number; events?: CaseEvent[]; replayLabel?: string }`
  - `interface WorksheetRow { id: string; label: string; formula: string; unit: string; answer: number; accept(v: number): boolean; hint(v: number): ReactNode; note?: ReactNode }`
  - `interface QuizQuestion { tag: string; q: ReactNode; options: { text: ReactNode; correct?: true; why: ReactNode }[] }`
  - `interface Lesson`, with these fields:
    - `id: string`, `section: string`, `order: number`, `kicker: string`, `title: string`, `lede: string`, `command: string`, `times: string[]` (6 entries)
    - `problem: { text: ReactNode; brokenText: ReactNode; topology: Topology; slider: { min; max; step; start }; breakAt: { failPct: number; forSeconds: number } }`
    - `learn: LearnStep[]`
    - `build: { task: ReactNode; budget: number; parts: PartDef[]; start: Design; group?: { parts: string[]; max: number }; topology(d: Design): Topology; isEmpty(d: Design): boolean; describe(d: Design): string; practice: { min; max; step; start; note: string }; examples: TrafficCase[] }`
    - `submit: { cases: TrafficCase[]; maxFailPct: number; seed: number; hint(d: Design, failedAt: number, r: CaseResult): ReactNode }`
    - `math: { intro: ReactNode; scenario: ReactNode; rows: WorksheetRow[]; plan: Design; planText: string }`
    - `quiz: QuizQuestion[]`
- Produces, in `designs.ts`:
  - `designCost(parts: PartDef[], d: Design): number`: counts × price, plus toggles that are on × price.
  - `canAdd(lesson: Lesson, d: Design, partId: string): boolean`: respects `max` and `group.max`.
  - `sameDesign(a: Design, b: Design, keys: string[]): boolean`
- **`load-balancing.tsx` values. Copy them from the prototype exactly:**
  - Budget is 500. Parts: small server $100 (~1,000 req/s, max 6), big server $300 (~3,000 req/s, max 6), load balancer toggle $50, and a rule choice (Round robin / Random / Least busy) shown only when the load balancer is on.
  - `group: { parts: ['small','big'], max: 6 }`. Start design: `{ small: 1, big: 0, lb: false, rule: 'rr' }`.
  - `colX: [80, 320, 620]`. Server labels go "Server A"…"F" with `SERVER_COLORS` in order: smalls first, then bigs.
  - Practice slider: 50–500, step 50, start 200, note "Your load-testing tool only goes up to 500 req/s."
  - Examples: 100, 300 and 500 req/s, each `dur 3, from 1`.
  - Hidden cases: Normal day, Lunch rush, Viral peak, Sudden spike and Server crash at peak, with the prototype's `need`, `at`, `dur` and `from`. Crash at peak uses `events: [{ at: 1.5, kind: 'killBiggestServer' }]`. `maxFailPct: 0.02`, `seed: 3`.
  - `hint`: port `hintFor()` in the same order of checks.
  - Worksheet rows, plan `{ small: 4, big: 0, lb: true }`, the scenario line and all 4 quiz questions: port verbatim.
  - Problem `breakAt: { failPct: 0.08, forSeconds: 1 }`. Slider 100–5000, step 100, start 400.
- **New wording.** The spec requires the story to continue from lesson 2 and drops phrases copied from Designed to Scale. Use this copy:
  - kicker `LESSON 03 // SCALING BASICS`, title `Load Balancing`, lede (keep) "Spread traffic across many servers so no single machine melts.", command `./learn load_balancing`.
  - **Problem.** Topology: **3 small servers, no load balancer**. Text: "Your shop now runs on <b>three servers</b>, like you set up last lesson. Each one handles about <b>1,000 requests per second</b>. Each dot is a batch of shoppers' requests. <b>Watch the shopper's face</b>: it gets unhappy when the site slows down, and angry when requests fail. Then a video about your shop goes viral. <b>Drag the traffic up</b> and see what happens." brokenText: "💥 <b>Server A can't keep up</b>, while B and C sit idle. Requests pile up in A's queue (the bar under the server), then get <b>dropped</b>. Real shoppers see errors. Why aren't B and C helping?"
  - **Learn 1, "Why B and C sit idle":** "Shoppers only know <b>one address</b>, your shop's main one, and it points at Server A. B and C are ready to work, but no request ever reaches them." Topology: 3 small, no load balancer, 1,500 req/s.
  - **Learn 2, "A traffic director at the front door":** "Give shoppers a new single address: a <b>load balancer</b>. It does no shop work itself. It hands each request to one of your servers, so all three share the work." Topology: 3 small + load balancer, round robin, 1,500.
  - **Learn 3, "Taking turns: round robin":** the prototype's step-3 text, unchanged.
  - **Learn 4, "Noticing a broken server: health checks":** "Every moment or so, the load balancer checks that each server still answers. In a moment <b>Server C will crash</b>. A few requests get lost before the check notices, then traffic flows only to A and B." Events `[{ at: 2, kind: 'kill', node: <Server C's id> }]`, replayLabel "↻ Crash Server C again".
  - **Learn 5, "Recap":** the prototype's recap text, unchanged.

- [ ] **Step 1: Write the failing tests.**
  - `designs.test.ts`:
    - `designCost` of `{small:4,big:0,lb:true}` is 450, and of `{small:1,big:1,lb:true}` is 450.
    - `canAdd` refuses a 7th server across small + big.
    - The rule choice adds no cost.
  - `load-balancing.fairness.test.ts` covers spec §5.4. Enumerate every design with small 0–6, big 0–6, small + big ≤ 6, small + big ≥ 1, lb on/off and the 3 rules (only when lb is on), keeping those with cost ≤ 500. For each, run `gradeAll` in submit mode with the lesson's cases and seed.
    - Every accepted design has `small === 4 && big === 0 && lb === true`.
    - `{4, 0, lb, rr}` and `{4, 0, lb, least}` are accepted.
    - `{3, 0, lb, rr}` fails at Viral peak (index 2).
    - `{1, 1, lb, rr}` fails, and its hint text mentions "same share".
    - Re-running the two accepted designs with seeds 3, 11 and 29 still accepts them (clear margin).
- [ ] **Step 2: Run** `npx vitest run tests/lessons`. Expected: FAIL.
- [ ] **Step 3: Implement** the types, `designs.ts` and the lesson file.
- [ ] **Step 4: Run** the tests. Expected: PASS.
  - **If the fairness table fails:** don't change the lesson's numbers. The owner approved them. Compare engine behaviour with the prototype (open it, use the same design and traffic) and fix the engine difference. Travel time and in-flight counting are the likeliest causes.
  - **If the engine truly matches and it still fails:** stop and report the failing designs.
- [ ] **Step 5: Commit:** `feat(lessons): lesson format and load balancing content`.

---

### Task 8: Lesson page shell, live simulation panel, Problem and Learn

**Files:**
- Create: `src/lesson/useSimulation.ts`, `src/lesson/useLessonState.ts`, `src/lesson/LessonPage.tsx`, `src/lesson/SimPanel.tsx`, `src/lesson/stages/ProblemStage.tsx`, `src/lesson/stages/LearnStage.tsx`
- Modify: `src/app/App.tsx` (temporarily render the lesson page for `#/lesson/load-balancing`; Task 11 adds real routing)
- Test: `tests/lesson/useSimulation.test.ts`, `tests/lesson/LessonPage.test.tsx`

**Interfaces:**
- Consumes: the engine (Tasks 2–5), the drawing (Task 6), `Lesson` (Task 7).
- Produces, in `useSimulation.ts`:
  - `frameSteps(accumulator: number, frameDt: number): { steps: number; accumulator: number }`. It adds `min(frameDt, 0.25)` and returns at most 15 steps of `STEP`.
  - `useSimulation(): SimController`, where `SimController` is:
    - `canvasRef`, `chartRef`
    - `show(t: Topology, opts?: { traffic?: number; events?: CaseEvent[]; seed?: number }): void`, which replaces the world
    - `setTraffic(v: number): void`
    - `startRun(o: RunOptions): void`, `stopRun(): void`, `skipRun(): void` (finishes instantly via `gradeAll`; the result is identical by determinism)
    - `run: Run | null`, which re-renders when a case starts, a case finishes or the run ends
    - `stats: LiveStats`, refreshed every 0.2 s
    - `samples: Sample[]` and `boundaries: number[]`, collected only during submit runs, every 0.2 s
  - Seed: Problem and Learn use seed 1. Build practice uses seed 2.
- Produces, in `useLessonState.ts`: `useLessonState(lesson)` returns `[state, dispatch]`.
  - State: `{ stage: 0..5; learnStep: number; design: Design; practice: number; problemTraffic: number; problemBroken: boolean; exResults: CaseResult[] | null; lastSubmit: Run | null; ws: Record<string, { raw: string; ok: boolean }>; quiz: { i: number; picked: Record<number, number>; finished: boolean }; partsDone: boolean[] }`
  - Actions: `go`, `learnTo`, `setDesign`, `setPractice`, `setProblemTraffic`, `markBroken`, `examplesDone`, `submitDone`, `wsAnswer`, `wsReveal`, `quizPick`, `quizNext`, `quizRetry`, `completePart`.
- **LessonPage:**
  - Renders the kicker, h1, lede, the six tabs (`The problem · Learn · Build · Submit · The math · Quick check`, with `times`), a ✓ on finished tabs, and the left column for the current stage.
  - Every tab can be clicked at any time, as in the prototype.
  - Renders `<SimPanel>` on the right: a "LIVE SIMULATION" header, the canvas (`aria-label` describing the current setup), the metrics row (req/s in, served/s, failed % and response, each with a text label and not only colour) and the chart, shown only on Submit.
  - On Quick check the canvas area shows the quiz instead.
- **Problem and Learn behave like the prototype:**
  - Problem shows the "broken" callout and a "See how →" button once `liveStats.dropPct > breakAt.failPct` has held for `breakAt.forSeconds`.
  - Learn has step dots, Back / Next, and on the last step "Your turn →". A step with `replayLabel` shows a replay button that calls `show()` again with the same events.

- [ ] **Step 1: Write the failing tests.**
  - `useSimulation.test.ts`:
    - `frameSteps(0, 10)` returns `steps === 15`, and the leftover accumulator is under one `STEP` × 15 (Review Focus 2).
    - `frameSteps(0, 1/60)` returns 1 step.
  - `LessonPage.test.tsx` with the load-balancing lesson:
    - Renders the h1 "Load Balancing" and 6 tab buttons.
    - Clicking the "Learn" tab shows "Why B and C sit idle".
    - Clicking "Next →" four times reaches "Recap" and shows "Your turn →".
    - The step-4 replay button is labelled "↻ Crash Server C again".
- [ ] **Step 2: Run** `npx vitest run tests/lesson`. Expected: FAIL.
- [ ] **Step 3: Implement** the files above.
  - The rAF loop lives in `useSimulation`. Each frame it runs `frameSteps`, then the world steps (or `stepRun` when a run is active), then the mood tracker updates, then `drawWorld`.
  - Read `prefers-reduced-motion` with `matchMedia`.
  - Size the canvas for `devicePixelRatio` and scale it to fit the column width with CSS.
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Look at it.** Run `npm run dev` and open `/#/lesson/load-balancing` next to the prototype in a browser. Drag Problem's traffic to 1,900. Server A turns red, B and C stay idle, and the face turns angry. Then step through Learn. Fix any visual differences.
- [ ] **Step 6: Commit:** `feat(lesson): page shell, live sim panel, problem and learn`.

---

### Task 9: Build and Submit

**Files:**
- Create: `src/lesson/stages/BuildStage.tsx`, `src/lesson/stages/SubmitStage.tsx`
- Test: `tests/lesson/BuildSubmit.test.tsx`

**Interfaces:**
- Consumes: `SimController` and `useLessonState` (Task 8), `designCost`, `canAdd` and `sameDesign` (Task 7).
- Produces: `onAccepted(design: Design)`, a callback prop on `LessonPage` that Task 11 wires to progress.
- **Build matches the prototype:**
  - The task callout.
  - Part rows with −/+ counters (disabled at 0 / by `canAdd`), Off/On toggles and the rule select. Every control has an accessible name, such as "Add small server".
  - A budget bar with "$X / $500 per month", and "Over budget by $Y. Remove something." in text as well as colour.
  - The practice slider, "▶ Run examples" with a live case list, and "Submit: run 5 hidden cases ▶".
  - The practice slider, Run examples and Submit are disabled when `build.isEmpty(design)` is true. Submit is also disabled when the design is over budget.
  - Changing the design re-shows the topology at the practice traffic and clears the example results.
- **Submit:**
  - Shows "Your design: …" from `build.describe`.
  - Runs `startRun` in submit mode. The case list shows ✓/✗/▶ and "🔒 Hidden case N" for cases not yet run, as in the prototype.
  - Shows "Skip animation ⏭" while a run is going.
  - Accepted shows the prototype's ✅ callout and "The math behind it →".
  - Failed shows "❌ Failed on case N of 5", the case name and desc, the % dropped, and a 💡 callout with `submit.hint(...)`, plus "← Back to build" and "↻ Submit again".
  - **Leaving the Submit tab while running calls `stopRun()`, and no result is saved** (Review Focus 3).

- [ ] **Step 1: Write the failing tests** (`BuildSubmit.test.tsx`; use `skipRun` so tests don't wait for real time):
  - Start design: cost "$100 / $500".
  - Clicking "Add small server" 3 times and turning the load balancer On shows "$450 / $500".
  - Adding a big server to that shows "Over budget by $300", and the Submit button is disabled.
  - Submit with 4 small + load balancer + Round robin, then skip, shows "✅ Accepted" and calls `onAccepted` once with that design.
  - Submit with 3 small + load balancer, then skip, shows "❌ Failed on case 3 of 5" and "Viral peak".
  - While a run is active (not skipped), the "Add small server" button is disabled.
  - Switching to the Build tab mid-run, then back, shows no verdict, and `onAccepted` was not called.
- [ ] **Step 2: Run** `npx vitest run tests/lesson/BuildSubmit.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement** both stages.
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Look at it.** In `npm run dev`, play a full submit at normal speed with 4 small + load balancer. Check that the chart, the case boundaries and the crash moment look like the prototype.
- [ ] **Step 6: Commit:** `feat(lesson): build and submit stages`.

---

### Task 10: The math worksheet and the quick check

**Files:**
- Create: `src/lesson/stages/MathStage.tsx`, `src/lesson/stages/QuizStage.tsx`, `src/lessons/parseAnswer.ts`
- Test: `tests/lessons/parseAnswer.test.ts`, `tests/lesson/MathQuiz.test.tsx`

**Interfaces:**
- Consumes: `WorksheetRow`, `QuizQuestion`, the reducer actions (Task 8).
- Produces: `parseAnswer(raw: string): number | null`. It removes `$`, commas, spaces and a trailing unit word, then parses. It returns `null` for empty or non-numeric input.
- **Math:**
  - Rows match the prototype: label, formula, an input with the unit as placeholder, and ✓/✗.
  - A row is checked on Enter or blur. A wrong answer shows ✗, `hint(v)` and a "show answer" button.
  - **A `null` parse shows "Enter a number" and is not marked wrong.**
  - When every row is correct, it shows "The math says: …" (`planText`), then "That's exactly what you built…" when `sameDesign(state.design, plan)` holds, otherwise "Compare that with what you built…", and "Quick check →".
- **Quiz:**
  - One question at a time, with a progress list.
  - Picking an option locks it and shows its `why`, whether right or wrong.
  - "Next question →" moves on. At the end, results show "X / 4 correct" and offer "Retry the ones I missed".

- [ ] **Step 1: Write the failing tests.**
  - `parseAnswer`:
    - `"3,000"` → 3000, `"$450"` → 450, `" 300 "` → 300, `"3000 req/s"` → 3000, `"3.3"` → 3.3
    - `""` → null, `"abc"` → null (Review Focus 1)
  - `MathQuiz.test.tsx`:
    - Typing `7222` in "Average traffic" and pressing Enter shows the hint containing "86,400".
    - Typing `300` shows ✓.
    - Typing `abc` shows "Enter a number" and no ✗.
    - Filling all six rows correctly with the build design `{4,0,lb}` shows "exactly what you built".
    - Quiz: picking "1 server" on Q1 shows its explanation containing "average".
    - Finishing all four with three right shows "3 / 4 correct".
- [ ] **Step 2: Run** `npx vitest run tests/lessons/parseAnswer.test.ts tests/lesson/MathQuiz.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement** the stages and `parseAnswer`.
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Commit:** `feat(lesson): math worksheet and quick check`.

---

### Task 11: Progress, routing and the home page

**Files:**
- Create: `src/progress/store.ts`, `src/progress/useProgress.ts`, `src/app/route.ts`, `src/home/HomePage.tsx`, `src/lessons/index.ts`
- Modify: `src/app/App.tsx`, `src/lesson/LessonPage.tsx` (wire `onAccepted` and part completion to progress; restore the saved design and finished parts on open)
- Test: `tests/progress/store.test.ts`, `tests/app/route.test.ts`, `tests/home/HomePage.test.tsx`

**Interfaces:**
- Consumes: `Lesson`, the `onAccepted` callback, the `completePart` action.
- Produces, in `store.ts`:
  - `interface LessonProgress { parts: boolean[]; accepted: boolean; design?: Design; quizBest?: number }`
  - `interface Progress { version: 1; lessons: Record<string, LessonProgress> }`
  - Storage key `"sdl.progress.v1"`
  - `loadProgress(storage?: Storage): Progress`. Missing storage, a thrown exception, bad JSON or a wrong version all give the empty progress.
  - `saveProgress(p: Progress, storage?: Storage): void`, which swallows storage exceptions.
  - `isUnlocked(id: string, lessons: Lesson[], p: Progress): boolean`. A lesson is unlocked when every lesson with a lower `order` in `lessons` is accepted.
- Produces, in `route.ts`:
  - `type Route = { page: 'home'; note?: string } | { page: 'lesson'; id: string; stage: number }`
  - `parseHash(hash: string, lessons: Lesson[], p: Progress): Route`:
    - `#/` or empty → home
    - `#/lesson/<id>` → stage 0
    - `#/lesson/<id>/<0-5>` → that stage
    - an unknown id → home with note "That lesson doesn't exist yet."
    - a locked lesson → home with note "Finish the lessons before it to unlock this one."
    - a bad stage → stage 0
  - `lessonHash(id: string, stage: number): string`
- Produces, in `index.ts`:
  - `LESSONS: Lesson[] = [loadBalancing]`
  - `SECTIONS = [{ id: 'scaling-basics', title: 'Scaling basics', planned: [{order:1,title:'Your first server'},{order:2,title:"One server isn't enough"},{order:4,title:'Caching'},{order:5,title:'Rate limiting'},{order:6,title:'When a server dies'}] }]`
- **Home page:**
  - The nav command is `./lessons`.
  - It has a short intro sentence and a "Scaling basics" section.
  - Lesson cards are in `order`, with the left accent bar. They show the number, title, lede and a status: "Start", "Continue", "✓ Complete" or "🔒 Locked".
  - Planned lessons appear as muted "Coming soon" cards.
  - A route `note` shows as a dismissible callout.
- **Saving progress:**
  - The stage is kept in the hash, so reload returns to the same tab.
  - "Complete" means accepted with all six parts done; "Continue" means started but not complete.
  - Saved: accepted (on `onAccepted`), the design (on every change), finished parts (on `completePart`) and the best quiz score.

- [ ] **Step 1: Write the failing tests.**
  - `store.test.ts`, using a fake `Storage`:
    - save then load round-trips
    - `"{not json"` → empty progress
    - a storage whose `getItem` throws → empty progress, no exception
    - `setItem` throwing (quota) doesn't throw
    - `isUnlocked`, with two fixture lessons of order 1 and 2: the second is locked until the first is accepted (Review Focus 4)
  - `route.test.ts`:
    - `#/lesson/load-balancing/2` → stage 2
    - `#/lesson/nope` → home with the "doesn't exist" note
    - a locked fixture lesson → home with the unlock note
    - `#/lesson/load-balancing/9` → stage 0 (Review Focus 5)
  - `HomePage.test.tsx`:
    - shows "Scaling basics", a "Load Balancing" card with "Start", and 5 "Coming soon" cards
    - with saved accepted progress and all parts done, shows "✓ Complete"
- [ ] **Step 2: Run** `npx vitest run tests/progress tests/app tests/home`. Expected: FAIL.
- [ ] **Step 3: Implement** the modules and the wiring above.
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Commit:** `feat: progress, routing and home page`.

---

### Task 12: Accessibility, small screens, production build and the owner's review

**Files:**
- Modify: whatever the checks below find
- Test: `tests/a11y/keyboard.test.tsx`

**Interfaces:**
- Consumes: the whole app.
- Produces: a `dist/` that works when opened from any sub-path, and the owner's sign-off on lesson 3.

- [ ] **Step 1: Write the failing test** `keyboard.test.tsx` with user-event, using only `tab` and `keyboard`:
  - from the lesson page, reach the "Build" tab and activate it with Enter
  - reach "Add small server" and press it 3 times
  - reach the load-balancer "On" toggle and press it
  - expect "$450 / $500"
  - every tab button has `aria-selected` set correctly
- [ ] **Step 2: Run** `npx vitest run tests/a11y`. Expected: FAIL until focus order, roles (`role="tablist"`/`"tab"`) and labels are right.
- [ ] **Step 3: Fix** focus order, roles and labels. Also:
  - Check every text and background pair from `tokens.css` reaches AA (4.5:1 for body text, 3:1 for large text). Darken any that fail.
  - Visible focus ring on all controls.
  - At 375px wide: one column, the canvas scales down, nothing scrolls sideways.
- [ ] **Step 4: Run** `npm test` and `npm run build`, then `npx vite preview` and click through the whole lesson once. Expected: all tests pass, and the built site works at `http://localhost:4173/`.
- [ ] **Step 5: Commit:** `chore: accessibility and responsive pass`.
- [ ] **Step 6: Owner review (spec §9).** Start `npm run dev` and give the owner the URL.
  - Ask them to play lesson 3 end to end and judge the look, the new wording and the difficulty.
  - Record their changes as follow-up tasks.
  - The plan is done only when the owner approves.
  - **Publishing to the web is a separate step.** It needs the owner's choice of host account, so do not deploy without asking.
