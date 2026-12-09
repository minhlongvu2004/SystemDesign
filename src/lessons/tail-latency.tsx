import type { CaseEvent, NodeSpec, Topology } from '../sim/types'
import type { TrafficCase } from '../sim/runner'
import { SERVER_COLORS } from '../render/palette'
import { designCost } from './designs'
import { burst, fmt } from './shop'
import type { Design, Lesson, PartDef } from './types'

const BUDGET = 700
const MAX_P95 = 200
const SMALL = { cap: 1000, price: 80 }
const BIG = { cap: 2000, price: 150 }
/** how much longer the slow server takes over every answer (s) */
const SLOW_S = 0.4
const NAMES = 'ABCDEFGHIJ'

const parts: PartDef[] = [
  { type: 'count', id: 'big', icon: '🗄', label: 'Large server', spec: `$${BIG.price}/mo · ~${fmt(BIG.cap)} req/s`, price: BIG.price, max: 5 },
  { type: 'count', id: 'small', icon: '🖥', label: 'Small server', spec: `$${SMALL.price}/mo · ~${fmt(SMALL.cap)} req/s`, price: SMALL.price, max: 8 },
  { type: 'toggle', id: 'eject', icon: '🚫', label: 'Eject slow servers', spec: 'free · a balancer setting: stop sending to a server that answers far slower than the rest', price: 0 },
]

/** Shoppers → load balancer (least busy) → servers. */
function shop(caps: number[], eject = false): Topology {
  const ids = caps.map((_, i) => `s${i}`)
  const nodes: NodeSpec[] = [
    { id: 'shop', kind: 'shoppers', col: 0, label: 'Shoppers', to: ['lb'] },
    { id: 'lb', kind: 'balancer', col: 1, label: 'Load balancer', rule: 'least', ejectSlow: eject, to: ids },
    ...ids.map((id, i) => ({ id, kind: 'server' as const, col: 2, label: `${caps[i] > SMALL.cap ? 'Large' : 'Small'} ${NAMES[i]}`, capacity: caps[i], color: SERVER_COLORS[i % SERVER_COLORS.length] })),
  ]
  return { colX: [90, 300, 560], nodes }
}
const bigs = (n: number) => Array<number>(n).fill(BIG.cap)
/** Large servers first: the slow one is always Server A, so it's a large one when there is one. */
const capsOf = (d: Design) => [...bigs(Number(d.big)), ...Array<number>(Number(d.small)).fill(SMALL.cap)]
const topology = (d: Design) => shop(capsOf(d), d.eject === true)

const slow = (at: number): CaseEvent => ({ at, kind: 'lag', node: 's0', s: SLOW_S })
const peak = (t: number) => Math.min(1, t) * 4800 * burst(t)
const hidden: TrafficCase[] = [
  { name: 'Lunch rush', desc: '4,800 req/s, wobbling up to 5,280', need: 5280, at: peak, dur: 7, from: 2 },
  { name: 'One slow server', desc: 'Server A’s disk starts failing: every answer it gives takes 0.4 s longer (measured after the health check notices)', need: 5280, at: peak, dur: 9, from: 3.6, events: [slow(1.5)] },
]

const examples: TrafficCase[] = [
  { name: 'Example 1', desc: '2,000 req/s', need: 2000, at: () => 2000, dur: 4, from: 1.5 },
  { name: 'Example 2', desc: '2,000 req/s, Server A gets slow', need: 2000, at: () => 2000, dur: 7, from: 3.6, events: [slow(1.5)] },
]

export const tailLatency: Lesson = {
  id: 'tail-latency',
  section: 'reliability',
  order: 20,
  kicker: 'RELIABILITY',
  title: 'Tail Latency',
  lede: 'An average can look fine while one shopper in four waits half a second. Measure the slow ones.',
  command: './learn tail-latency',
  times: ['~1 min', '~4 min', '~3 min', '~2 min', '~3 min', '~3 min'],
  difficulty: 2,
  brief: { job: 'Peak 4,800 req/s. Keep the p95 under 200 ms, even when one server turns slow, within $700/month.' },

  problem: {
    text: (
      <>
        <p>
          Four large servers share your traffic, and replies average well under 100 ms. The dashboard is green. Then shoppers start complaining that
          the shop is <b>sometimes</b> slow.
        </p>
        <p>
          <b>Watch the response figure for a few seconds.</b> The big number is the <b>p95</b>: 95% of replies take that long or less.
        </p>
      </>
    ),
    brokenText: (
      <>
        💥 <b>One server’s disk is failing, and a quarter of all replies now take half a second.</b> The average rose to about 180 ms, which still looks acceptable, but one shopper in
        four waits, and a page that loads 20 things almost always hits the slow server.
        <br />
        <br />
        The average said everything was fine. What should you have been watching?
      </>
    ),
    topology: shop(bigs(4)),
    slider: { min: 1000, max: 10000, step: 200, start: 4800 },
    breakAt: { failPct: 0.08, forSeconds: 1, p95Ms: 300 },
    events: [slow(4)],
  },

  learn: [
    {
      title: 'The average hides the slow',
      text: (
        <>
          Server A gets slow: each of its answers takes 0.4 s longer. With six servers, only a sixth of requests go there, so the <b>average</b>{' '}
          rises from about 75 to 140 ms, still under a 200 ms target. But those shoppers wait half a second.
        </>
      ),
      topology: shop(bigs(6)),
      traffic: 4800,
      events: [slow(2)],
      replayLabel: '↻ Slow it down again',
    },
    {
      title: 'Percentiles',
      text: (
        <>
          Sort every reply time. The <b>p95</b> is the one 95% of replies beat; the slowest 5% are the <b>tail</b>. Here a sixth of replies are slow,
          more than 5%, so the p95 jumps to the slow time. Tails matter more than they look: even if only 5% of replies are slow, a page that
          loads 20 things hits at least one about 64% of the time (here, with a sixth slow, 97%).
        </>
      ),
      topology: shop(bigs(6)),
      traffic: 4800,
      events: [slow(2)],
      replayLabel: '↻ Slow it down again',
    },
    {
      title: 'Dilute it?',
      text: (
        <>
          With 20 servers, the slow one gets only 1 request in 20, which fits inside the 5% the p95 ignores, so the p95 looks fine again. But that’s
          many servers for this traffic, and the p99 (the 1% tail) would still see it.
        </>
      ),
      topology: shop(Array<number>(20).fill(SMALL.cap)),
      traffic: 4800,
      events: [slow(2)],
      replayLabel: '↻ Slow it down again',
    },
    {
      title: 'Eject the outlier',
      text: (
        <>
          Better: let the load balancer compare servers, and <b>stop sending</b> to one that answers far slower than the rest, for a while. Some balancers
          do this by tracking each server’s recent reply times; we’ll call it <b>outlier ejection</b>. Once it notices, the tail is gone.
        </>
      ),
      topology: shop(bigs(4), true),
      traffic: 4800,
      events: [slow(2)],
      replayLabel: '↻ Slow it down again',
    },
    {
      title: 'Ejecting needs room',
      text: (
        <>
          With only three large servers, ejecting one leaves 4,000 req/s for 4,800. The rest are overloaded, and requests wait in their queues or
          fail. Ejection is a kind of failure: plan for one spare, just like for a crash.
        </>
      ),
      topology: shop(bigs(3), true),
      traffic: 4800,
      events: [slow(2)],
      replayLabel: '↻ Slow it down again',
    },
    {
      title: 'Recap',
      text: (
        <>
          Set targets on <b>percentiles</b> (p95, p99), not averages. A slow part makes a tail when it gets more than the share the percentile
          ignores. <b>Eject</b> slow servers, and keep a spare so ejecting doesn’t overload the rest. Servers that run nearly full grow a tail too,
          because requests queue.
        </>
      ),
      topology: shop(bigs(4), true),
      traffic: 4800,
    },
  ],

  build: {
    task: (
      <>
        <b>The job.</b> Peak <b>4,800 req/s</b>, wobbling up to <b>5,280</b>. Keep the p95 under <b>{MAX_P95} ms</b> (all but the slowest 5% of replies), even after
        one server turns slow, and failed requests under <b>2%</b>, within <b>${BUDGET}/month</b>.
      </>
    ),
    budget: BUDGET,
    parts,
    start: { big: 4, small: 0, eject: false },
    topology,
    isEmpty: d => Number(d.big) + Number(d.small) === 0,
    describe: d => {
      const n = Number(d.big) + Number(d.small)
      return `${n} server${n === 1 ? '' : 's'}${d.eject ? ' · ejecting slow ones' : ''} · $${designCost(parts, d)}/mo`
    },
    practice: { min: 500, max: 2000, step: 100, start: 2000, note: 'Your load-testing tool only goes up to 2,000 req/s. Watch the p95, not the average.' },
    examples,
  },

  submit: {
    cases: hidden,
    maxFailPct: 0.02,
    maxP95: MAX_P95,
    seed: 20,
    best: { big: 0, small: 7, eject: true },
    hint: (d, failedAt, r) => {
      const cs = capsOf(d), total = cs.reduce((a, b) => a + b, 0)
      if (failedAt === 0)
        return (
          <>
            Your servers handle about <b>{fmt(total)} req/s</b> together, for up to {fmt(5280)}. Running that close to full, requests queue and the slowest
            ones wait {r.p95 != null ? <>about <b>{fmt(r.p95)} ms</b></> : 'too long'}.
          </>
        )
      if (!d.eject)
        return (
          <>
            Server A kept getting about {Math.round((cs[0] / total) * 100)}% of requests, and each took 0.4 s longer. That’s more than the 5% the p95 ignores, so the p95 rose to about{' '}
            <b>{fmt(r.p95 ?? 0)} ms</b>.
          </>
        )
      return (
        <>
          The balancer ejected Server A, which left about <b>{fmt(total - cs[0])} req/s</b> for up to {fmt(5280)}. The others queued up, and the slowest
          replies took about <b>{fmt(r.p95 ?? 0)} ms</b>.
        </>
      )
    },
  },

  math: {
    intro: <>Check whether the slow server shows up in the p95, then size for losing it.</>,
    scenario: (
      <>
        ⏱ Peak <b>5,280 req/s</b> · p95 limit <b>{MAX_P95} ms</b> · the slow server adds <b>400 ms</b> · large <b>{fmt(BIG.cap)}</b> req/s for <b>${BIG.price}</b> · small{' '}
        <b>{fmt(SMALL.cap)}</b> for <b>${SMALL.price}</b> · keep servers under about <b>90%</b> busy or queues grow a tail · the slow one is the largest · budget <b>${BUDGET}/mo</b>.
      </>
    ),
    rows: [
      {
        id: 'share', label: 'Share of requests on the slow server, 4 servers', formula: '100 ÷ 4', unit: '%', answer: 25, accept: v => v === 25 || v === 0.25,
        hint: () => 'Each of 4 equal servers gets a quarter of the requests.', note: 'Over 5% ✗: the p95 lands in the slow part',
      },
      {
        id: 'dilute', label: 'Servers needed to hide it inside the 5%', formula: '100 ÷ 5', unit: 'servers', answer: 20, accept: v => v === 20,
        hint: () => 'The slow one must get at most 1 request in 20.', note: 'Too many for this budget ✗: eject it instead',
      },
      {
        id: 'need', label: 'Small servers for the peak, under 90% busy, plus one to eject', formula: '5,280 ÷ 900, rounded up, + 1', unit: 'servers', answer: 7, accept: v => v === 7,
        hint: v => (v === 6 ? <>5,280 ÷ 900 = 5.9, so 6 carry the peak. Then add the one that gets <b>ejected</b>.</> : '5,280 ÷ (0.9 × 1,000) = 5.9: round up to 6, then add one for the ejected server.'),
        note: 'After ejecting one, 6,000 req/s at 88% busy ✓',
      },
      {
        id: 'cost', label: 'Monthly cost', formula: '7 × $80', unit: '$', answer: 560, accept: v => v === 560,
        hint: () => 'Seven small servers; ejection is free.', note: 'The cheapest design that passes. 4 large ($600) pass too ✓',
      },
    ],
    plan: { big: 0, small: 7, eject: true },
    planText: '7 small servers, ejecting slow ones, $560/mo.',
  },

  quiz: [
    {
      tag: 'Basics',
      q: <>Replies take <b>p95 = 180 ms</b>. What does that mean?</>,
      options: [
        { text: 'Replies average 180 ms', why: 'That’s the mean. The p95 is about the slow end.' },
        { text: '95% of replies take 180 ms or less', correct: true, why: 'Only the slowest 5% take longer.' },
        { text: '5% of replies take 180 ms or less', why: 'It’s the other way round: 95% are at or under it.' },
        { text: 'The slowest reply took 180 ms', why: 'That’s the maximum, the p100.' },
      ],
    },
    {
      tag: '+ one slow server',
      q: <>4 servers share traffic evenly. One adds <b>400 ms</b> to every answer. Does the p95 notice?</>,
      options: [
        { text: 'No: one server in four is a small part', why: 'It’s 25% of requests, far more than the 5% the p95 ignores.' },
        { text: 'Yes: 25% of replies are slow, so the p95 lands in the slow part', correct: true, why: 'Any slow share bigger than 5% shows up in the p95.' },
        { text: 'Only the average notices', why: 'The average rises too, but the p95 jumps much more (about 110 → 490 ms).' },
        { text: 'Only if the server crashes', why: 'Slow is enough: its replies are in the sorted list.' },
      ],
    },
    {
      tag: '+ more servers',
      q: <>What’s the fewest equal servers that would hide one slow server <b>inside</b> the 5% the p95 ignores?</>,
      options: [
        { text: '5', why: 'One in 5 is 20%, still in the p95.' },
        { text: '10', why: 'One in 10 is 10%, still more than 5%.' },
        { text: '20', correct: true, why: 'One in 20 is exactly 5%, right on the edge: the p95 just barely misses it, and the p99 still sees it.' },
        { text: '100', why: 'That also hides it, but 20 is enough for the p95.' },
      ],
    },
    {
      tag: '+ ejection',
      q: <>Instead, the balancer <b>ejects</b> the slow server. You had 4 servers of 2,000 req/s, and peak is 5,280. What happens?</>,
      options: [
        { text: 'The tail goes away, and 3 servers carry the peak', correct: true, why: '3 × 2,000 = 6,000, enough for 5,280.' },
        { text: 'Requests to the slow server fail', why: 'Once ejected, it gets no requests at all.' },
        { text: 'The p95 gets worse', why: 'The slow replies are gone; the rest are fast.' },
        { text: 'Nothing: ejection only works for crashed servers', why: 'That’s a plain health check. Ejection also watches speed.' },
      ],
    },
    {
      tag: '+ no spare',
      q: <>Same, but with only <b>3</b> servers of 2,000. One is ejected. What now?</>,
      options: [
        { text: 'Fine: 2 servers are enough', why: '2 × 2,000 = 4,000, short of 5,280.' },
        { text: 'The other two are overloaded, so requests queue and the tail comes back, or worse, they fail', correct: true, why: 'Ejection is like a crash: you need a spare to absorb it.' },
        { text: 'The balancer keeps the slow server to be safe', why: 'Ejection doesn’t check whether the rest have room.' },
        { text: 'The slow server speeds up', why: 'Ejecting it doesn’t fix its disk.' },
      ],
    },
    {
      tag: '+ p99',
      q: <>With 20 servers, one slow server gets <b>5%</b> of requests. Your boss now asks for a <b>p99</b> target. What happens?</>,
      options: [
        { text: 'Nothing: 5% is hidden', why: 'The p99 ignores only the slowest 1%; 5% of replies are slow, so the p99 lands among them.' },
        { text: 'The slow server shows up again: the p99 lands in its 5%', correct: true, why: 'Tighter percentiles see smaller slow parts.' },
        { text: 'The p99 is always lower than the p95', why: 'It’s always at least as high: it looks further into the slow end.' },
        { text: 'You need 20 more servers', why: 'Hiding it from the p99 would take 100 servers (80 more); ejecting is far cheaper.' },
      ],
    },
  ],
}
