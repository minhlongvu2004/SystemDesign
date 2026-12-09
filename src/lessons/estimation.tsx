import type { Topology } from '../sim/types'
import type { TrafficCase } from '../sim/runner'
import { SERVER_COLORS } from '../render/palette'
import { designCost } from './designs'
import { burst, fmt, steadyExamples } from './shop'
import type { Design, Lesson, PartDef } from './types'

const BUDGET = 450
const CAP = 1000
const PRICE = 80
const MID = { cap: 2000, price: 180 }
const BIG = { cap: 3000, price: 250 }

const parts: PartDef[] = [
  { type: 'count', id: 'servers', icon: '🖥', label: 'Small server', spec: `$${PRICE}/mo · ~${fmt(CAP)} req/s`, price: PRICE, max: 4 },
  { type: 'count', id: 'mid', icon: '🖥', label: 'Medium server', spec: `$${MID.price}/mo · ~${fmt(MID.cap)} req/s`, price: MID.price, max: 2 },
  { type: 'count', id: 'big', icon: '🗄', label: 'Big server', spec: `$${BIG.price}/mo · ~${fmt(BIG.cap)} req/s`, price: BIG.price, max: 2 },
]

/** Shoppers → load balancer → n servers. */
function shop(servers: number | number[]): Topology {
  const caps = typeof servers === 'number' ? Array<number>(servers).fill(CAP) : servers
  const ids = caps.map((_, i) => `s${i}`)
  return {
    colX: [110, 340, 600],
    nodes: [
      { id: 'shop', kind: 'shoppers', col: 0, label: 'Shoppers', to: ['lb'] },
      { id: 'lb', kind: 'balancer', col: 1, label: 'Load balancer', rule: 'least', to: ids },
      ...ids.map((id, i) => ({ id, kind: 'server' as const, col: 2, label: `${caps[i] === BIG.cap ? 'Big server' : caps[i] === MID.cap ? 'Medium server' : 'Server'} ${String.fromCharCode(65 + i)}`, capacity: caps[i], color: SERVER_COLORS[i] })),
    ],
  }
}
/** Smalls first, then mediums, then bigs. */
const capsOf = (d: Design) => [...Array(Number(d.servers)).fill(CAP), ...Array(Number(d.mid ?? 0)).fill(MID.cap), ...Array(Number(d.big ?? 0)).fill(BIG.cap)] as number[]
const topology = (d: Design) => shop(capsOf(d))

const ramp = (v: number) => (t: number) => Math.min(v, v * t)
const hidden: TrafficCase[] = [
  { name: 'An average hour', desc: '230 req/s', need: 230, at: ramp(230), dur: 5, from: 1.5 },
  { name: 'Busy evening', desc: '1,600 req/s', need: 1600, at: ramp(1600), dur: 6, from: 1.5 },
  { name: 'Launch night', desc: '2,300 req/s for a long stretch', need: 2300, at: ramp(2300), dur: 11, from: 2 },
  { name: 'Launch, wobbling', desc: '2,100 req/s wobbling up to 2,310', need: 2310, at: t => Math.min(1, t) * 2100 * burst(t), dur: 8, from: 1.5 },
]

export const estimation: Lesson = {
  id: 'estimation',
  section: 'going-further',
  order: 13,
  kicker: 'LESSON 13 // GOING FURTHER',
  title: 'Back-of-the-Envelope Estimates',
  lede: 'Turn “two million users” into a number of servers, before launch day.',
  command: './learn estimation',
  times: ['~1 min', '~3 min', '~2 min', '~2 min', '~4 min', '~2 min'],
  difficulty: 2,
  brief: { job: '2 million users a day, 10 requests each, peaks of 10×. Size it within $450/month.' },

  problem: {
    text: (
      <>
        <p>
          Marketing says the new app will have <b>2 million users a day</b>, each making about <b>10 requests</b>. Someone divided by the seconds in
          a day, got about 230 req/s, and bought <b>one server</b> “with room to spare”.
        </p>
        <p>
          <b>Drag the traffic</b> to see what launch evening looks like.
        </p>
      </>
    ),
    brokenText: (
      <>
        💥 <b>The estimate was right, and still wrong.</b> 230 req/s is the <b>average</b> over the whole day. Nobody shops at 4 a.m.; everybody
        shops at 8 p.m.
        <br />
        <br />
        Plan for the busiest moment, not the average one.
      </>
    ),
    topology: shop(1),
    slider: { min: 100, max: 3000, step: 100, start: 230 },
    breakAt: { failPct: 0.08, forSeconds: 1 },
  },

  learn: [
    {
      title: 'Estimate first',
      text: (
        <>
          Engineers size systems with quick, rough sums called <b>back-of-the-envelope estimates</b>. The goal isn’t an exact answer; it’s the
          right ballpark: is this one server, ten, or a thousand?
        </>
      ),
      topology: shop(1),
      traffic: 230,
    },
    {
      title: 'A handy trick',
      text: (
        <>
          A day has 86,400 seconds. Call it <b>100,000</b>: the sums get easy and you’re within 15%. 2 million users × 10 requests = 20 million a
          day; ÷ 100,000 ≈ <b>200 req/s</b> on average (the exact answer is about 230).
        </>
      ),
      topology: shop(1),
      traffic: 230,
    },
    {
      title: 'Peak, not average',
      text: (
        <>
          Traffic bunches up in the evening. A common rule of thumb: the <b>peak</b> is around <b>10×</b> the daily average for a consumer app. So
          plan for about <b>2,300 req/s</b>, not 230.
        </>
      ),
      topology: shop(1),
      traffic: 2300,
    },
    {
      title: 'Leave headroom',
      text: (
        <>
          Real traffic wobbles, estimates are rough, and running at 100% means long waits. Add about <b>25% headroom</b> on top of the peak. Two
          servers would sit exactly at the limit; three leave room.
        </>
      ),
      topology: shop(3),
      traffic: 2300,
    },
    {
      title: 'Check your units',
      text: (
        <>
          Most estimate mistakes are unit slips: per day versus per second, requests versus users, megabytes versus gigabytes. Write the unit next
          to every number and the mistakes jump out.
        </>
      ),
      topology: shop(3),
      traffic: 1600,
    },
    {
      title: 'Recap',
      text: (
        <>
          <b>Users × requests ÷ 100,000</b> gives the average per second. Multiply by a <b>peak factor</b>, add <b>headroom</b>, then divide by
          what one server handles. Round up.
        </>
      ),
      topology: shop(3),
      traffic: 2000,
    },
  ],

  build: {
    task: (
      <>
        <b>The job.</b> Launch week: <b>2 million users a day</b>, about 10 requests each, peaking around <b>10×</b> the average, with wobbles.
        A small server handles about <b>{fmt(CAP)} req/s</b>; medium and big ones handle <b>{fmt(MID.cap)}</b> and <b>{fmt(BIG.cap)}</b>.
        <br />
        Keep failed requests under <b>2%</b>, within <b>${BUDGET}/month</b>.
      </>
    ),
    budget: BUDGET,
    parts,
    start: { servers: 1, mid: 0, big: 0 },
    group: { parts: ['servers', 'mid', 'big'], max: 4 },
    topology,
    isEmpty: d => capsOf(d).length === 0,
    describe: d => {
      const counts = [[Number(d.servers), 'small'], [Number(d.mid), 'medium'], [Number(d.big), 'big']].filter(([n]) => n).map(([n, k]) => `${n} ${k}`)
      const total = capsOf(d).reduce((a, x) => a + x, 0)
      return `${counts.join(' + ')} · ~${fmt(total)} req/s · $${designCost(parts, d)}/mo`
    },
    practice: { min: 100, max: 500, step: 100, start: 230, note: 'Your load-testing tool only goes up to 500 req/s.' },
    examples: steadyExamples([230, 400, 500]),
  },

  submit: {
    cases: hidden,
    maxFailPct: 0.02,
    seed: 13,
    best: { servers: 3, mid: 0, big: 0 },
    hint: (d, failedAt) => {
      const c = hidden[failedAt], caps = capsOf(d), n = caps.length, total = caps.reduce((a, x) => a + x, 0)
      return (
        <>
          This case reached <b>{fmt(c.need)} req/s</b>; your {n} server{n === 1 ? '' : 's'} handle{n === 1 ? 's' : ''} about{' '}
          <b>{fmt(total)}</b>.{c.need > 2000 ? <> Sized for the average day, or for the peak with no headroom, isn’t enough.</> : ''}
        </>
      )
    },
  },

  math: {
    intro: <>Work the estimate step by step. Rough is fine; keep track of the units.</>,
    scenario: (
      <>
        📝 <b>2,000,000</b> users a day · <b>10</b> requests each · a day ≈ <b>100,000 s</b> (really 86,400) · peak ≈ <b>10×</b> average · add{' '}
        <b>25%</b> headroom · a small server handles <b>{fmt(CAP)} req/s</b> for <b>${PRICE}</b>, a medium <b>{fmt(MID.cap)}</b> for <b>${MID.price}</b>, a big <b>{fmt(BIG.cap)}</b> for <b>${BIG.price}</b>.
      </>
    ),
    rows: [
      {
        id: 'perDay', label: 'Requests per day', formula: '2,000,000 × 10', unit: 'requests', answer: 20000000, accept: v => v === 20000000,
        hint: () => 'Users times requests each.',
      },
      {
        id: 'avg', label: 'Average per second', formula: '20,000,000 ÷ 100,000', unit: 'req/s', answer: 200, accept: v => v >= 200 && v <= 232,
        hint: () => 'Divide by the seconds in a day (about 100,000).', note: 'Exact: ≈ 231',
      },
      {
        id: 'peak', label: 'Peak per second', formula: 'average × 10', unit: 'req/s', answer: 2000, accept: v => v >= 2000 && v <= 2320,
        hint: () => 'Ten times the average.',
      },
      {
        id: 'withRoom', label: 'Peak with 25% headroom', formula: 'peak × 1.25', unit: 'req/s', answer: 2500, accept: v => v >= 2500 && v <= 2900,
        hint: () => 'Add a quarter on top of the peak.',
      },
      {
        id: 'servers', label: 'Capacity to buy, in whole thousands', formula: '2,500 ÷ 1,000, rounded up', unit: 'thousand req/s', answer: 3, accept: v => v === 3,
        hint: v => (v === 2 ? <>2,000 covers the bare peak but leaves no headroom. Round <b>up</b>.</> : 'Divide by 1,000 and round up.'),
        note: 'Three small servers, or the same 3,000 in bigger boxes.',
      },
      {
        id: 'small3', label: 'Cost as 3 small servers', formula: '3 × $80', unit: '$', answer: 240, accept: v => v === 240,
        hint: () => 'Three small servers at $80 each.',
      },
      {
        id: 'big', label: 'Cost as one big server (3,000 req/s)', formula: 'the big server’s price', unit: '$', answer: 250, accept: v => v === 250,
        hint: () => 'One big server handles all 3,000 for $250.', note: 'More than 3 small servers ($240): bigger boxes cost a little more per req/s ✗ (medium + small is $260)',
      },
    ],
    plan: { servers: 3, mid: 0, big: 0 },
    planText: '3 small servers behind a load balancer, $240/mo: the cheapest way to buy 3,000 req/s.',
  },

  quiz: [
    {
      tag: 'Trick',
      q: <>Why round a day to <b>100,000 seconds</b>?</>,
      options: [
        { text: 'Because a day really has 100,000 seconds', why: 'It has 86,400. The round number just makes the sums easy.' },
        { text: 'It makes the division easy and stays within about 15%', correct: true, why: 'Estimates aim for the right ballpark; easy arithmetic beats exact arithmetic.' },
        { text: 'Servers count time in 100,000s', why: 'It’s purely a mental-maths shortcut.' },
        { text: 'To overestimate on purpose', why: 'It actually lowers the average slightly; headroom handles the safety margin.' },
      ],
    },
    {
      tag: 'Math',
      q: <><b>500,000</b> users a day, <b>20</b> requests each. Roughly how many requests per second on average?</>,
      options: [
        { text: '10', why: 'Check the multiplication: 500,000 × 20 = 10 million.' },
        { text: '100', correct: true, why: '10,000,000 ÷ 100,000 = 100 req/s (exactly about 116).' },
        { text: '1,000', why: 'That’s ten times too many. Divide 10 million by 100,000.' },
        { text: '10,000,000', why: 'That’s per day, not per second.' },
      ],
    },
    {
      tag: 'Peak',
      q: <>Why plan for the peak instead of the average?</>,
      options: [
        { text: 'The average is always wrong', why: 'The average is fine; it just isn’t what breaks things.' },
        { text: 'Traffic bunches up, and the busiest minute is what overloads servers', correct: true, why: 'A shop that survives the average day can still crash every evening.' },
        { text: 'Peaks are easier to calculate', why: 'They’re usually a guess built on the average.' },
        { text: 'Servers are cheaper at peak time', why: 'You pay for them all month either way.' },
      ],
    },
    {
      tag: 'Headroom',
      q: <>The peak is <b>1,800 req/s</b> and a server handles <b>1,000</b>. With 25% headroom, how many servers?</>,
      options: [
        { text: '2', why: '2 servers give 2,000, but the target with headroom is 2,250.' },
        { text: '3', correct: true, why: '1,800 × 1.25 = 2,250; ÷ 1,000 = 2.25, rounded up to 3.' },
        { text: '1', why: 'One server can’t even cover the bare peak.' },
        { text: '5', why: 'That works but is far more than needed.' },
      ],
    },
  ],
}
