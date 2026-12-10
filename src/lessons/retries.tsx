import type { NodeSpec, Topology } from '../sim/types'
import type { TrafficCase } from '../sim/runner'
import { designCost } from './designs'
import { fmt, steadyExamples } from './shop'
import type { Design, Lesson, PartDef } from './types'

const CAP = 2000
const EXTRA_CAP = 1000
const EXTRA_PRICE = 100
const BUDGET = 300
const TIMEOUT_S = 0.45
type Policy = 'none' | 'instant' | 'backoff' | 'budget'
const POLICIES: Record<Policy, { label: string; retry?: NonNullable<NodeSpec['retry']> }> = {
  none: { label: 'Don’t retry: show an error' },
  instant: { label: 'Retry at once, up to 3 times', retry: { max: 3, delayS: 0.05, backoff: false, jitter: false } },
  backoff: { label: 'Retry with backoff + jitter, up to 3 times', retry: { max: 3, delayS: 0.5, backoff: true, jitter: true } },
  budget: { label: 'Backoff + jitter + retry budget (≤ 50% extra)', retry: { max: 3, delayS: 0.5, backoff: true, jitter: true, budget: 0.5 } },
}

const parts: PartDef[] = [
  { type: 'choice', id: 'policy', label: 'When a request fails, the app should', options: (Object.keys(POLICIES) as Policy[]).map(value => ({ value, label: POLICIES[value].label })) },
  { type: 'count', id: 'extra', icon: '🖥', label: 'Extra server', spec: `$${EXTRA_PRICE}/mo · +${fmt(EXTRA_CAP)} req/s`, price: EXTRA_PRICE, max: 3 },
]

/** Shoppers' app (with a retry rule and a timeout) → the checkout server. */
function shop(policy: Policy, cap = CAP): Topology {
  return {
    colX: [120, 460],
    nodes: [
      { id: 'shop', kind: 'shoppers', col: 0, label: 'Shoppers’ app', app: true, to: ['srv'], retry: POLICIES[policy].retry, timeoutS: TIMEOUT_S },
      { id: 'srv', kind: 'server', col: 1, label: 'Checkout server', capacity: cap, color: '#3b82f6' },
    ],
  }
}
const topology = (d: Design) => shop(d.policy as Policy, CAP + Number(d.extra ?? 0) * EXTRA_CAP)

const steady = (v: number) => (t: number) => Math.min(v, v * t)
const hidden: TrafficCase[] = [
  { name: 'Normal day', desc: '1,000 req/s', need: 1000, at: steady(1000), dur: 6, from: 1.5 },
  {
    name: 'Server hiccup', desc: '1,000 req/s; the server blinks off for 0.4 s', need: 1000, at: steady(1000), dur: 8, from: 1.5,
    events: [{ at: 3, kind: 'kill', node: 'srv' }, { at: 3.4, kind: 'revive', node: 'srv' }],
  },
  { name: 'Flash spike', desc: '1,000 → 3,500 req/s for 2 s, then back; measured after it ends', need: 1000, at: t => (t >= 3 && t < 5 ? 3500 : Math.min(1000, 1000 * t)), dur: 13.5, from: 7.5 },
  { name: 'Busy afternoon', desc: '1,400 req/s', need: 1400, at: steady(1400), dur: 6, from: 1.5 },
]

export const retries: Lesson = {
  id: 'retries',
  section: 'going-further',
  order: 12,
  kicker: 'LESSON 12 // GOING FURTHER',
  title: 'Retries & Backoff',
  lede: 'Trying again helps, until everyone tries again at once.',
  command: './learn retries',
  times: ['~1 min', '~3 min', '~3 min', '~3 min', '~3 min', '~2 min'],
  difficulty: 2,
  brief: { job: 'A server for 2,000 req/s that blinks and spikes. Recover every time, within $300/month.' },

  problem: {
    text: (
      <>
        <p>
          Your app gives up on a request after <b>{TIMEOUT_S} seconds</b>, then tries again straight away, up to 3 times. The checkout server
          handles about <b>{fmt(CAP)} req/s</b>.
        </p>
        <p>
          <b>Drag the traffic past 2,000 for a moment, then back down to 1,000.</b> Watch whether the shop recovers.
        </p>
      </>
    ),
    brokenText: (
      <>
        💥 <b>Overloaded.</b> Now <b>drag the traffic back down to 1,000</b> and watch: it doesn’t recover. Each slow request times out and comes
        straight back, so the server spends its time on requests whose shoppers already gave up. Amber dots are retries.
        <br />
        <br />
        This is a <b>retry storm</b>. Retrying isn’t wrong, but how you retry matters.
      </>
    ),
    topology: shop('instant'),
    slider: { min: 200, max: 3000, step: 100, start: 1000 },
    breakAt: { failPct: 0.08, forSeconds: 1 },
  },

  learn: [
    {
      title: 'Why retry at all?',
      text: (
        <>
          Servers have tiny hiccups: a restart, a network blip. Without retries, every request that hits the hiccup becomes an error on a
          shopper’s screen. Watch the server blink off: red dots are requests that failed for good.
        </>
      ),
      topology: shop('none'),
      traffic: 1000,
      events: [{ at: 2.5, kind: 'kill', node: 'srv' }, { at: 2.9, kind: 'revive', node: 'srv' }],
      replayLabel: 'Replay the hiccup',
    },
    {
      title: 'Timeouts',
      text: (
        <>
          An app can’t wait forever, so it sets a <b>timeout</b>: here {TIMEOUT_S} s. If no reply comes in time, it gives up. But the server
          doesn’t know: it still finishes the work, for a shopper who already left. That wasted work is the seed of a storm.
        </>
      ),
      topology: shop('none'),
      traffic: 1000,
    },
    {
      title: 'Backoff and jitter',
      text: (
        <>
          <b>Backoff</b>: wait before retrying, and wait longer each time (0.5 s, then 1 s, then 2 s), so a struggling server gets room to recover.{' '}
          <b>Jitter</b>: add a random amount to each wait, so thousands of apps don’t all retry in the same instant.
        </>
      ),
      topology: shop('backoff'),
      traffic: 1000,
      events: [{ at: 2.5, kind: 'kill', node: 'srv' }, { at: 2.9, kind: 'revive', node: 'srv' }],
      replayLabel: 'Replay the hiccup',
    },
    {
      title: 'When backoff isn’t enough',
      text: (
        <>
          At a calm 1,000 req/s, backoff looks perfect, as it does here. The trouble comes after a <b>big</b> overload: thousands of requests have
          timed out, and with backoff they come back later, but they <b>all</b> still come back, up to 3 times each. The server is fed more retries
          than it can clear and never catches up. You saw that storm in the Problem; the hidden tests include one.
        </>
      ),
      topology: shop('backoff'),
      traffic: 1000,
    },
    {
      title: 'A retry budget',
      text: (
        <>
          A <b>retry budget</b> caps retries at a share of normal traffic: here, retries may add at most <b>50%</b>. When the server is truly
          overloaded, extra retries are dropped instead of piling on. A short hiccup still gets fixed; a storm can’t start.
        </>
      ),
      topology: shop('budget'),
      traffic: 1000,
      events: [{ at: 2.5, kind: 'kill', node: 'srv' }, { at: 2.9, kind: 'revive', node: 'srv' }],
      replayLabel: 'Replay the hiccup',
    },
    {
      title: 'Recap',
      text: (
        <>
          Retry to survive short hiccups, but retry politely: <b>back off</b>, add <b>jitter</b>, and keep a <b>retry budget</b> so retries can
          never multiply an overload. A timeout without these is how a two-second spike becomes an hour-long outage.
        </>
      ),
      topology: shop('budget'),
      traffic: 1200,
    },
  ],

  build: {
    task: (
      <>
        <b>The job.</b> The checkout server handles about <b>{fmt(CAP)} req/s</b>; normal traffic is 1,000–1,400. It sometimes blinks off for a
        moment, and traffic sometimes spikes far past its limit.
        <br />
        Choose how the app handles a failed request, and whether to rent extra servers. Keep failures under <b>2%</b>, make sure the shop{' '}
        <b>recovers</b> after a spike, and stay within <b>${BUDGET}/month</b>.
      </>
    ),
    budget: BUDGET,
    parts,
    start: { policy: 'instant', extra: 0 },
    topology,
    isEmpty: () => false,
    describe: d => `${POLICIES[d.policy as Policy].label}${Number(d.extra) ? ` · ${d.extra} extra server${Number(d.extra) === 1 ? '' : 's'}` : ''} · $${designCost(parts, d)}/mo`,
    practice: { min: 100, max: 500, step: 100, start: 300, note: 'Your load-testing tool only goes up to 500 req/s.' },
    examples: steadyExamples([200, 300, 500]),
  },

  submit: {
    cases: hidden,
    maxFailPct: 0.02,
    seed: 12,
    best: { policy: 'budget', extra: 0 },
    hint: d => {
      const p = d.policy as Policy
      if (p === 'none')
        return <>When the server blinked off, every request that hit it failed, and nobody tried again. Those shoppers all saw an error.</>
      if (p === 'instant')
        return (
          <>
            After the spike, timed-out requests came straight back, three times each. The server spent its time on shoppers who had already given
            up: a retry storm.
          </>
        )
      if (p === 'backoff')
        return (
          <>
            Backoff spread the retries out, but every timed-out request still came back up to 3 times. The server never caught up after the spike.
          </>
        )
      return <>Look at which case failed and how much traffic it sent.</>
    },
  },

  math: {
    intro: <>Count what a hiccup costs, and how much extra load each retry rule can create.</>,
    scenario: (
      <>
        🔁 Traffic <b>1,000 req/s</b> · the server handles <b>{fmt(CAP)}</b> · a hiccup lasts <b>0.4 s</b> · up to <b>3 retries</b> per request
        · a retry budget allows <b>50%</b> extra.
      </>
    ),
    rows: [
      {
        id: 'lost', label: 'Requests caught in the hiccup', formula: '1,000 × 0.4', unit: 'requests', answer: 400, accept: v => v === 400,
        hint: () => 'Traffic per second times the length of the hiccup.', note: 'Without retries, 400 shoppers see an error',
      },
      {
        id: 'storm', label: 'Worst load if every attempt fails (no budget)', formula: '1,000 × (1 + 3)', unit: 'req/s', answer: 4000, accept: v => v === 4000,
        hint: () => 'Each request is tried once plus 3 retries.', note: 'Double the server’s limit ✗',
      },
      {
        id: 'cap', label: 'Most retries per second with the budget', formula: '1,000 × 0.5', unit: 'req/s', answer: 500, accept: v => v === 500,
        hint: () => '50% of normal traffic.',
      },
      {
        id: 'worst', label: 'Worst load with the budget', formula: '1,000 + 500', unit: 'req/s', answer: 1500, accept: v => v === 1500,
        hint: () => 'Normal traffic plus the most retries allowed.', note: 'Under 2,000, so the server can always catch up ✓',
      },
      {
        id: 'hardware', label: 'Cost of carrying the worst-case 4,000 req/s storm with servers instead', formula: '(4,000 − 2,000) ÷ 1,000 extra servers × $100', unit: '$', answer: 200, accept: v => v === 200,
        hint: () => 'You need 2,000 more req/s: two extra servers at $100.', note: 'The sim may pass with fewer, but you pay for them every month. The retry budget costs $0: the cheapest design that passes ✓',
      },
    ],
    plan: { policy: 'budget', extra: 0 },
    planText: 'Retry with backoff + jitter, within a 50% retry budget, no extra servers: $0/mo.',
  },

  quiz: [
    {
      tag: 'Basics',
      q: <>What is a retry storm?</>,
      options: [
        { text: 'Too many shoppers arriving at once', why: 'That’s a spike. A storm is what retries do afterwards.' },
        { text: 'Failed requests retrying so much that the extra load keeps the server overloaded', correct: true, why: 'Retries multiply the load just when the server has the least room, so it can’t recover.' },
        { text: 'A server that restarts itself', why: 'Restarts can cause hiccups, but the storm comes from the clients.' },
        { text: 'A burst of bad weather in a data centre', why: 'Nice try. It’s about software, not weather.' },
      ],
    },
    {
      tag: 'Jitter',
      q: <>Why add random <b>jitter</b> to the wait before a retry?</>,
      options: [
        { text: 'To make retries faster', why: 'Jitter doesn’t speed anything up; it spreads retries out.' },
        { text: 'So many apps don’t all retry at the same instant', correct: true, why: 'Without it, everyone who failed together retries together, hitting the server in waves.' },
        { text: 'To hide errors from shoppers', why: 'It only changes when the retry happens.' },
        { text: 'Servers need random numbers', why: 'The randomness is for the clients’ timing.' },
      ],
    },
    {
      tag: 'Math',
      q: <>Backoff waits <b>0.5 s</b>, then doubles each time. How long has a request waited in total before its <b>third</b> retry?</>,
      options: [
        { text: '1.5 s', why: 'That’s 0.5 + 1, the wait before the second retry finishes. Add the third wait.' },
        { text: '3.5 s', correct: true, why: '0.5 + 1 + 2 = 3.5 seconds of waiting.' },
        { text: '2 s', why: 'That’s only the third wait on its own.' },
        { text: '1.5 s per retry', why: 'The waits grow: 0.5, 1, then 2.' },
      ],
    },
    {
      tag: 'Budget',
      q: <>Normal traffic is <b>2,000 req/s</b> with a <b>10%</b> retry budget. At most how many retries per second?</>,
      options: [
        { text: '20', why: 'That’s 1%, not 10%.' },
        { text: '200', correct: true, why: '10% of 2,000. Above that, failed requests fail instead of piling on.' },
        { text: '2,000', why: 'That would be a 100% budget, doubling the load.' },
        { text: 'Unlimited, if backoff is on', why: 'Backoff spreads retries out; the budget caps how many there are.' },
      ],
    },
  ],
}
