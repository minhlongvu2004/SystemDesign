import type { NodeSpec, Topology } from '../sim/types'
import type { CaseResult, TrafficCase } from '../sim/runner'
import { designCost } from './designs'
import { fmt, steadyExamples } from './shop'
import type { Design, Lesson, PartDef } from './types'

const BUDGET = 390
const CAP = 1000
const POOL = 6
const BOOT_S = 2
/** the cloud bills an extra server by the minute; in the tests, every second stands for one minute of a real rush */
const RATE = 0.08
/** how many times a month each hidden case happens: the bill adds up server-minutes over a month */
const MONTHLY = [30, 30, 4, 2]
const TARGETS = {
  t30: { label: 'Add servers at 30% busy', target: 0.3 },
  t45: { label: 'Add servers at 45% busy', target: 0.45 },
  t60: { label: 'Add servers at 60% busy', target: 0.6 },
  t65: { label: 'Add servers at 65% busy', target: 0.65 },
  t85: { label: 'Add servers at 85% busy', target: 0.85 },
} as const
type TargetId = keyof typeof TARGETS

const parts: PartDef[] = [
  { type: 'count', id: 'always', icon: '🖥', label: 'Always-on server', spec: `$100/mo · ~${fmt(CAP)} req/s`, price: 100, max: 4 },
  { type: 'toggle', id: 'auto', icon: '📈', label: 'Autoscaler', spec: `$40/mo · adds servers (up to ${POOL}) when busy, pay per minute`, price: 40 },
  {
    type: 'choice', id: 'target', label: 'Autoscaler rule', showIf: d => d.auto === true,
    options: (Object.keys(TARGETS) as TargetId[]).map(value => ({ value, label: TARGETS[value].label })),
  },
]

/** Shoppers → load balancer → servers; with an autoscaler, spare servers wait switched off until needed. */
function shop(always: number, target: number | null): Topology {
  const n = target == null ? always : Math.max(always, POOL)
  const ids = Array.from({ length: n }, (_, i) => `s${i}`)
  const lb: NodeSpec = {
    id: 'lb', kind: 'balancer', col: 1, label: 'Load balancer', rule: 'least', to: ids,
    ...(target == null ? {} : { autoscale: { min: always, target, bootS: BOOT_S } }),
  }
  return {
    colX: [100, 330, 590],
    nodes: [
      { id: 'shop', kind: 'shoppers', col: 0, label: 'Shoppers', to: ['lb'] },
      lb,
      ...ids.map((id, i) => ({ id, kind: 'server' as const, col: 2, label: `Server ${String.fromCharCode(65 + i)}`, capacity: CAP, color: '#3b82f6' })),
    ],
  }
}
const targetOf = (d: Design) => (d.auto ? TARGETS[d.target as TargetId].target : null)
const topology = (d: Design) => shop(Number(d.always), targetOf(d))

/** What the autoscaler's extra servers cost in a month: server-minutes in each case, times how often it happens, times the rate. */
const usage = (d: Design, results: CaseResult[]) =>
  d.auto ? Math.round(results.reduce((sum, r, i) => sum + r.spareSec * (MONTHLY[i] ?? 0) * RATE, 0)) : 0

/** traffic that sits at `base`, then jumps to `peak` at `at` seconds */
const jump = (base: number, peak: number, at: number) => (t: number) => (t < at ? Math.min(base, base * t) : peak)
const climb = (base: number, peak: number, from: number, perSec: number) => (t: number) => Math.min(base * t, base + Math.max(0, t - from) * perSec, peak)
const hidden: TrafficCase[] = [
  { name: 'Normal morning', desc: '1,500 req/s', need: 1500, at: t => Math.min(1500, 1500 * t), dur: 6, from: 1.5 },
  { name: 'Lunch rush', desc: '1,500 → 3,600 req/s, climbing over 18 seconds', need: 3600, at: climb(1500, 3600, 3, 120), dur: 23, from: 1.5 },
  { name: 'Viral post', desc: '1,500 → 2,500 req/s in an instant', need: 2500, at: jump(1500, 2500, 14), dur: 21, from: 1.5 },
  { name: 'Flash sale', desc: '1,500 → 4,500 req/s, climbing fast', need: 4500, at: climb(1500, 4500, 10, 200), dur: 27, from: 1.5 },
]

export const autoscaling: Lesson = {
  id: 'autoscaling',
  section: 'going-further',
  order: 11,
  kicker: 'LESSON 11 // GOING FURTHER',
  title: 'Autoscaling',
  lede: 'Rent extra servers the moment the shop gets busy.',
  command: './learn autoscaling',
  times: ['~1 min', '~3 min', '~3 min', '~3 min', '~3 min', '~2 min'],
  difficulty: 3,
  brief: { job: 'Normal 1,500 req/s, rushes up to 4,500. Servers plus the usage bill within $390/month.' },

  problem: {
    text: (
      <>
        <p>
          Your shop is quiet at night and packed at lunch. You run <b>2 servers</b> around the clock, about <b>2,000 req/s</b> together. Buying
          enough for the busiest minute of the year would leave most of them idle, and you’d pay for all of them every month.
        </p>
        <p>
          <b>Drag the traffic up</b> to lunchtime.
        </p>
      </>
    ),
    brokenText: (
      <>
        💥 <b>Lunch broke the shop.</b> Two servers were plenty all morning and far too few at noon.
        <br />
        <br />
        What if servers could appear when you need them, and disappear when you don’t?
      </>
    ),
    topology: shop(2, null),
    slider: { min: 200, max: 4000, step: 100, start: 800 },
    breakAt: { failPct: 0.08, forSeconds: 1 },
  },

  learn: [
    {
      title: 'An autoscaler',
      text: (
        <>
          An <b>autoscaler</b> watches how busy your servers are. When they get too busy it starts more; cloud providers rent them by the minute.
          The faded servers are <b>spares</b>: switched off and costing nothing until needed.
        </>
      ),
      topology: shop(2, 0.6),
      traffic: 800,
    },
    {
      title: 'Watch it add a server',
      text: (
        <>
          At <b>1,500 req/s</b> the two servers are about 75% busy, above the <b>60%</b> rule, so the autoscaler starts a third. It takes{' '}
          <b>{BOOT_S} seconds</b> to start up before it can help.
        </>
      ),
      topology: shop(2, 0.6),
      traffic: 1500,
    },
    {
      title: 'Starting takes time',
      text: (
        <>
          A new server isn’t instant: it has to boot, load your code and warm up. Here that’s {BOOT_S} seconds; in real life it can be minutes.
          The autoscaler also waits a moment to be sure the traffic is real, not a blip. Until then, the servers already running must cope.
        </>
      ),
      topology: shop(2, 0.6),
      traffic: 2600,
    },
    {
      title: 'Headroom',
      text: (
        <>
          With an <b>85%</b> rule, servers run nearly full before help is called. A sudden jump hits before the new servers are ready, and requests
          fail. A lower rule keeps <b>headroom</b>: spare room in the running servers to absorb a jump while more start.
        </>
      ),
      topology: shop(2, 0.85),
      traffic: 2600,
    },
    {
      title: 'Headroom isn’t free',
      text: (
        <>
          Every extra server is billed by the minute while it’s on. A <b>30%</b> rule starts servers almost at once, so you’re paying for a crowd
          of half-idle machines. The rule is a trade: <b>just enough</b> headroom for the biggest jump, and no more.
        </>
      ),
      topology: shop(2, 0.3),
      traffic: 1500,
    },
    {
      title: 'The minimum matters too',
      text: (
        <>
          The <b>always-on</b> servers are your floor. They have to carry the normal load on their own, and they’re all you have the moment a jump
          arrives. Too few, and every rush starts with failures.
        </>
      ),
      topology: shop(1, 0.6),
      traffic: 1500,
    },
    {
      title: 'Recap',
      text: (
        <>
          An <b>autoscaler</b> adds servers when they get busy (and, in real life, removes them later when it’s quiet, so you pay for what you
          use; this simulation only shows the adding). New servers take
          time to start, so keep <b>headroom</b>: enough running servers to absorb the biggest jump while more start. Too little and requests
          fail; too much and the bill grows. Work out <b>how many servers must already be running</b>, then pick the laziest rule that gets there.
        </>
      ),
      topology: shop(2, 0.6),
      traffic: 2000,
    },
  ],

  build: {
    task: (
      <>
        <b>The job.</b> Normal traffic is <b>1,500 req/s</b>, with rushes up to <b>4,500 req/s</b>, some climbing, some in an instant.
        Each server handles about <b>{fmt(CAP)}</b>.
        <br />
        Keep failed requests under <b>2%</b>. The <b>${BUDGET}/month</b> pays for the always-on servers, the autoscaler <b>and the usage
        bill</b>: each server it adds costs <b>${RATE.toFixed(2)} a minute</b> while it’s on, and rushes come round every month. The bill
        only shows once you submit, so many designs will pass. Not all of them are good ones.
      </>
    ),
    budget: BUDGET,
    parts,
    start: { always: 2, auto: false, target: 't85' },
    topology,
    isEmpty: d => Number(d.always) === 0,
    describe: d => {
      const n = Number(d.always)
      const a = d.auto ? ` + autoscaler at ${TARGETS[d.target as TargetId].target * 100}%` : ''
      return `${n} always-on${a} · $${designCost(parts, d)}/mo + usage`
    },
    practice: { min: 100, max: 500, step: 100, start: 300, note: 'Your load-testing tool only goes up to 500 req/s.' },
    examples: steadyExamples([200, 300, 500]),
  },

  submit: {
    cases: hidden,
    maxFailPct: 0.02,
    seed: 11,
    bill: { extra: usage, label: 'usage bill for the servers it added' },
    best: { always: 2, auto: true, target: 't65' },
    hint: (d, failedAt) => {
      const c = hidden[failedAt], n = Number(d.always), t = targetOf(d)
      if (t == null)
        return (
          <>
            Your {n} server{n === 1 ? '' : 's'} handle about <b>{fmt(n * CAP)} req/s</b>, and nothing adds more. This case reached <b>{fmt(c.need)}</b>.
          </>
        )
      if (n * CAP < 1500 * 1.15)
        return (
          <>
            Each case starts at about <b>1,500 req/s</b>, but only {n} server{n === 1 ? ' was' : 's were'} on: about <b>{fmt(n * CAP)}</b>. New
            servers took {BOOT_S} seconds to start.
          </>
        )
      const running = Math.max(n, Math.ceil(1500 / (CAP * t) - 1e-9))
      return (
        <>
          At normal traffic your rule only called for <b>{running} running server{running === 1 ? '' : 's'}</b>: about <b>{fmt(running * CAP)} req/s</b>.
          This case reached <b>{fmt(c.need)}</b>, and a new server needs {BOOT_S} seconds to start, so requests waited too long in the meantime.
        </>
      )
    },
  },

  math: {
    intro: <>Passing is easy; passing cheaply takes a calculation. Work out how many servers must already be running when the worst jump hits.</>,
    scenario: (
      <>
        📈 Normal <b>1,500 req/s</b> · the sharpest jump is <b>instant, to 2,500</b> · a server handles <b>{fmt(CAP)}</b> · new servers take {BOOT_S} s to
        start · the menu offers rules at <b>30, 45, 60, 65 and 85%</b> · a later rule means fewer servers on, so a smaller bill.
      </>
    ),
    rows: [
      {
        id: 'busy', label: 'How busy are 2 servers at normal traffic?', formula: '1,500 ÷ (2 × 1,000)', unit: '%', answer: 75, accept: v => v === 75 || v === 0.75,
        hint: () => 'Two servers handle 2,000 between them; the traffic is 1,500.', note: 'A rule above 75% never calls for a third server at normal traffic.',
      },
      {
        id: 'need', label: 'Servers that must already be running when the jump hits', formula: '2,500 ÷ 1,000, rounded up', unit: 'servers', answer: 3, accept: v => v === 3,
        hint: () => '2,500 ÷ 1,000 = 2.5, and you can’t run half a server. The jump is instant, so waiting for new ones is too late.',
      },
      {
        id: 'rule', label: 'The latest rule on the menu that still calls for a third server', formula: 'the highest of 30, 45, 60, 65, 85 that is below 75', unit: '%', answer: 65, accept: v => v === 65,
        hint: () => 'It has to be below 75%, or the two servers never look busy enough. Later rules mean a smaller bill.', note: 'Check: 1,500 ÷ (1,000 × 0.65) = 2.3, rounded up to 3 ✓ (85% gives only 2 ✗)',
      },
      {
        id: 'cost', label: 'Monthly cost of the parts', formula: '2 always-on × $100 + $40 autoscaler', unit: '$', answer: 240, accept: v => v === 240,
        hint: () => 'Two servers at $100 plus the autoscaler.', note: 'Plus the usage bill when it adds servers. A rule earlier than 65% adds them sooner, and you pay for every minute.',
      },
    ],
    plan: { always: 2, auto: true, target: 't65' },
    planText: '2 always-on servers + an autoscaler that adds servers at 65% busy: the latest rule that still has 3 servers running before the jump, so the smallest bill.',
  },

  quiz: [
    {
      tag: 'Basics',
      q: <>What does an autoscaler do?</>,
      options: [
        { text: 'Makes each server faster when it’s busy', why: 'Servers stay the same size. The autoscaler changes how many there are.' },
        { text: 'Adds servers when they’re busy and removes them when it’s quiet', correct: true, why: 'You pay for extra servers only while you need them.' },
        { text: 'Blocks traffic above a limit', why: 'That’s a rate limiter.' },
        { text: 'Copies the database', why: 'That’s replication.' },
      ],
    },
    {
      tag: 'Timing',
      q: <>Traffic doubles in one second. The autoscaler reacts. Why do some requests still fail?</>,
      options: [
        { text: 'Autoscalers only work at night', why: 'They work any time.' },
        { text: 'New servers take time to start, and the running ones are overloaded meanwhile', correct: true, why: 'Booting takes seconds to minutes. Headroom in the running servers covers that gap.' },
        { text: 'The load balancer refuses new servers', why: 'It starts sending to them as soon as they’re ready.' },
        { text: 'Doubling is impossible to handle', why: 'With enough headroom, or enough servers already on, it’s fine.' },
      ],
    },
    {
      tag: 'Math',
      q: <>Traffic is <b>2,400 req/s</b>, each server handles <b>1,000</b>, and the autoscaler aims for <b>60%</b> busy. How many servers run?</>,
      options: [
        { text: '3', why: 'Three servers would be 80% busy, above the 60% aim.' },
        { text: '4', correct: true, why: '2,400 ÷ (1,000 × 0.6) = 4.' },
        { text: '6', why: 'Six would be 40% busy; the autoscaler stops at 4.' },
        { text: '2', why: 'Two servers can only handle 2,000.' },
      ],
    },
    {
      tag: 'Trade-off',
      q: <>Why not set the rule to add servers at <b>20% busy</b>, just to be safe?</>,
      options: [
        { text: 'It would be slower', why: 'It would be fast, just wasteful.' },
        { text: 'You’d run many mostly idle servers and pay for all of them', correct: true, why: 'Headroom costs money. Pick enough to cover the time a new server takes to start.' },
        { text: 'The autoscaler can’t go that low', why: 'Most can. The problem is the bill.' },
        { text: 'Servers break below 20%', why: 'Idle servers are fine, just expensive.' },
      ],
    },
    {
      tag: 'Headroom',
      q: <>Normal traffic is <b>1,500 req/s</b>, with <b>2</b> always-on servers (<b>1,000</b> each) and an <b>80%</b> rule. Traffic jumps instantly to <b>2,500</b>. What happens?</>,
      options: [
        { text: 'A third server is already running, so it’s fine', why: 'Two servers at 1,500 are 75% busy, below the 80% rule, so nothing was added.' },
        { text: 'Requests fail until a new server finishes starting', correct: true, why: 'Only 2 servers (2,000 req/s) were running when 2,500 arrived. The rule never saw a reason to start a third.' },
        { text: 'The autoscaler starts one before the jump', why: 'It can’t see the future. It reacts to how busy the running servers are.' },
        { text: 'Nothing, servers can run above 100%', why: 'A server can’t handle more than it can handle.' },
      ],
    },
  ],
}
