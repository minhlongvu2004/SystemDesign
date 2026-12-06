import type { Topology } from '../sim/types'
import type { TrafficCase } from '../sim/runner'
import { SERVER_COLORS } from '../render/palette'
import { designCost } from './designs'
import { burst, fmt, steadyExamples } from './shop'
import type { Design, Lesson, PartDef } from './types'

const BUDGET = 250
const CAP = 1000
const PRICE = 80

const parts: PartDef[] = [{ type: 'count', id: 'servers', icon: '🖥', label: 'Server', spec: `$${PRICE}/mo · ~${fmt(CAP)} req/s`, price: PRICE, max: 4 }]

/** Shoppers → load balancer → n servers. */
function shop(n: number): Topology {
  const ids = Array.from({ length: n }, (_, i) => `s${i}`)
  return {
    colX: [110, 340, 600],
    nodes: [
      { id: 'shop', kind: 'shoppers', col: 0, label: 'Shoppers', to: ['lb'] },
      { id: 'lb', kind: 'balancer', col: 1, label: 'Load balancer', rule: 'least', to: ids },
      ...ids.map((id, i) => ({ id, kind: 'server' as const, col: 2, label: `Server ${String.fromCharCode(65 + i)}`, capacity: CAP, color: SERVER_COLORS[i] })),
    ],
  }
}
const topology = (d: Design) => shop(Number(d.servers))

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
        Each server handles about <b>{fmt(CAP)} req/s</b>.
        <br />
        Keep failed requests under <b>2%</b>, within <b>${BUDGET}/month</b>.
      </>
    ),
    budget: BUDGET,
    parts,
    start: { servers: 1 },
    topology,
    isEmpty: d => Number(d.servers) === 0,
    describe: d => `${d.servers} server${Number(d.servers) === 1 ? '' : 's'} · $${designCost(parts, d)}/mo`,
    practice: { min: 100, max: 500, step: 100, start: 230, note: 'Your load-testing tool only goes up to 500 req/s.' },
    examples: steadyExamples([230, 400, 500]),
  },

  submit: {
    cases: hidden,
    maxFailPct: 0.02,
    seed: 13,
    hint: (d, failedAt) => {
      const c = hidden[failedAt], n = Number(d.servers)
      return (
        <>
          This case reached <b>{fmt(c.need)} req/s</b>; your {n} server{n === 1 ? '' : 's'} handle{n === 1 ? 's' : ''} about{' '}
          <b>{fmt(n * CAP)}</b>.{c.need > 2000 ? <> Sized for the average day, or for the peak with no headroom, isn’t enough.</> : ''}
        </>
      )
    },
  },

  math: {
    intro: <>Work the estimate step by step. Rough is fine; keep track of the units.</>,
    scenario: (
      <>
        📝 <b>2,000,000</b> users a day · <b>10</b> requests each · a day ≈ <b>100,000 s</b> (really 86,400) · peak ≈ <b>10×</b> average · add{' '}
        <b>25%</b> headroom · a server handles <b>{fmt(CAP)} req/s</b> for <b>${PRICE}</b>.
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
        id: 'servers', label: 'Servers to buy', formula: '2,500 ÷ 1,000, rounded up', unit: 'servers', answer: 3, accept: v => v === 3,
        hint: v => (v === 2 ? <>2 servers cover the bare peak but leave no headroom. Round <b>up</b>.</> : 'Divide by 1,000 and round up.'),
        note: '3 × $80 = $240, within budget ✓',
      },
    ],
    plan: { servers: 3 },
    planText: '3 servers behind a load balancer, $240/mo.',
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
