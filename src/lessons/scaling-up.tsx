import type { TrafficCase } from '../sim/runner'
import { designCost } from './designs'
import { burst, directTopology, fmt, steadyExamples, type ServerPick } from './shop'
import type { Design, Lesson, PartDef } from './types'

const BUDGET = 1300
const SIZES = {
  small: { name: 'Small', capacity: 1000, price: 100, racks: 1 },
  medium: { name: 'Medium', capacity: 2000, price: 200, racks: 2 },
  big: { name: 'Big', capacity: 3000, price: 300, racks: 3 },
  huge: { name: 'Huge', capacity: 8000, price: 1200, racks: 5 },
} as const
type Size = keyof typeof SIZES
const ORDER = Object.keys(SIZES) as Size[]
const NAMES = 'ABC'

const parts: PartDef[] = [
  { type: 'count', id: 'small', icon: '🖥', label: 'Small server', spec: `$100/mo · ~1,000 req/s`, price: 100, max: 3 },
  { type: 'count', id: 'medium', icon: '🖥', label: 'Medium server', spec: `$200/mo · ~2,000 req/s`, price: 200, max: 3 },
  { type: 'count', id: 'big', icon: '🗄', label: 'Big server', spec: `$300/mo · ~3,000 req/s`, price: 300, max: 3 },
  { type: 'count', id: 'huge', icon: '🏢', label: 'Huge server (the biggest sold)', spec: `$1,200/mo · ~8,000 req/s`, price: 1200, max: 1 },
]

/** Smalls first, then bigs, then huge; named A, B, C. Only Server A gets traffic: there's no load balancer yet. */
function picks(d: Design): ServerPick[] {
  const list = ORDER.flatMap(s => Array.from({ length: Number(d[s]) || 0 }, () => s))
  return list.map((s, i) => ({ label: `${s === 'small' ? 'Server' : SIZES[s].name + ' server'} ${NAMES[i]}`, capacity: SIZES[s].capacity, racks: SIZES[s].racks }))
}
const topology = (d: Design) => directTopology(picks(d))
const one = (s: Size, label = `${SIZES[s].name} server A`) => directTopology([{ label, capacity: SIZES[s].capacity, racks: SIZES[s].racks }])

const hidden: TrafficCase[] = [
  { name: 'Normal day', desc: '1,200 req/s', need: 1200, at: t => Math.min(1200, 1200 * t), dur: 5, from: 1.5 },
  { name: 'Busy afternoon', desc: '2,000 req/s', need: 2000, at: t => Math.min(2000, 2000 * t), dur: 6, from: 1.5 },
  { name: 'Evening peak', desc: '2,500 req/s, wobbling up to 2,750', need: 2750, at: t => Math.min(1, t) * 2500 * burst(t), dur: 7, from: 1.5 },
  { name: 'Sudden spike', desc: '500 → 2,500+ req/s in an instant', need: 2750, at: t => (t < 1.5 ? 500 : 2500 * burst(t)), dur: 7, from: 1.5 },
]

export const scalingUp: Lesson = {
  id: 'scaling-up',
  section: 'scaling-basics',
  order: 2,
  kicker: 'LESSON 02 // SCALING BASICS',
  title: 'Outgrowing Your Server',
  lede: 'Your small server is full. A bigger one fixes that; adding a second one doesn’t, yet.',
  command: './learn scaling_up',
  times: ['~1 min', '~3 min', '~3 min', '~2 min', '~3 min', '~2 min'],
  difficulty: 1,
  brief: { job: 'Traffic peaks at 2,500 req/s with bursts. Keep failures under 2%, within $1,300/month.' },

  problem: {
    text: (
      <>
        <p>
          Your shop still runs on the <b>1,000 req/s server</b> you picked last lesson. Business is good: customers tell their friends, and traffic
          keeps growing month after month.
        </p>
        <p>
          <b>Drag the traffic up</b> to where the shop is heading.
        </p>
      </>
    ),
    brokenText: (
      <>
        💥 <b>The shop has outgrown its server.</b> No setting can fix this: the machine simply can’t answer more than about 1,000 requests a
        second.
        <br />
        <br />
        You need more power. But how do you add it?
      </>
    ),
    topology: one('small', 'Server A'),
    slider: { min: 100, max: 4000, step: 100, start: 600 },
    breakAt: { failPct: 0.08, forSeconds: 1 },
  },

  learn: [
    {
      title: 'Your shop outgrew its server',
      text: (
        <>
          At <b>1,500 req/s</b> the 1,000 req/s server is swamped. A third of the requests have nowhere to go, so they’re dropped and the shopper is
          angry.
        </>
      ),
      topology: one('small', 'Server A'),
      traffic: 1500,
    },
    {
      title: 'Scale up: a bigger machine',
      text: (
        <>
          The simplest fix is to swap in a more powerful server. This one handles <b>3,000 req/s</b>, so 1,500 is easy. Replacing a machine with a
          bigger one is called <b>scaling up</b>, or <b>vertical scaling</b>.
        </>
      ),
      topology: one('big'),
      traffic: 1500,
    },
    {
      title: 'Bigger gets pricey, then stops',
      text: (
        <>
          Up to a point, double the power costs double the money. Near the top it costs <b>more</b>: the huge server is 8× a small one but costs
          12×. And there’s a <b>ceiling</b>: this is the biggest machine for sale, and at <b>9,000 req/s</b> even it drops requests.
        </>
      ),
      topology: one('huge'),
      traffic: 9000,
    },
    {
      title: 'All your eggs in one basket',
      text: (
        <>
          One server, however big, is a <b>single point of failure</b>. Machines do break: a disk dies, an update goes wrong. In a moment this server
          will crash, and the whole shop goes down with it.
        </>
      ),
      topology: one('big'),
      traffic: 1500,
      events: [{ at: 2, kind: 'kill', node: 's0' }],
      replayLabel: '↻ Crash it again',
    },
    {
      title: 'What about more machines?',
      text: (
        <>
          The other way to grow is <b>scaling out</b> (<b>horizontal scaling</b>): add more servers instead of bigger ones. So here’s a second
          server… but look. <b>Server B sits idle</b> while A is swamped. Shoppers only know one address, and it points at A.
        </>
      ),
      topology: directTopology([{ label: 'Server A', capacity: 1000 }, { label: 'Server B', capacity: 1000 }]),
      traffic: 1500,
    },
    {
      title: 'Recap',
      text: (
        <>
          <b>Scaling up</b> is simple but gets expensive, has a ceiling, and leaves one point of failure. <b>Scaling out</b> needs a way to share
          traffic between machines; that’s the next lesson. Until you have that, one bigger server is the only fix.
        </>
      ),
      topology: one('big'),
      traffic: 1500,
    },
  ],

  build: {
    task: (
      <>
        <b>The job.</b> Traffic now peaks around <b>2,500 req/s</b>, with bursts above that. Choose the server(s) your shop runs on.
        <br />
        Keep failed requests under <b>2%</b>, within <b>${BUDGET}/month</b>. Remember: shoppers only reach <b>Server A</b>.
      </>
    ),
    budget: BUDGET,
    parts,
    start: { small: 1, medium: 0, big: 0, huge: 0 },
    group: { parts: ORDER, max: 3 },
    topology,
    isEmpty: d => picks(d).length === 0,
    describe: d => {
      const p = picks(d)
      const counts = ORDER.filter(s => Number(d[s])).map(s => `${d[s]} ${SIZES[s].name.toLowerCase()}`)
      return `${counts.join(' + ')} server${p.length > 1 ? 's' : ''} · $${designCost(parts, d)}/mo`
    },
    practice: { min: 100, max: 800, step: 100, start: 300, note: 'Your load-testing tool only goes up to 800 req/s.' },
    examples: steadyExamples([300, 500, 800]),
  },

  submit: {
    cases: hidden,
    maxFailPct: 0.02,
    seed: 2,
    best: { small: 0, medium: 0, big: 1, huge: 0 },
    hint: (d, failedAt) => {
      const c = hidden[failedAt], p = picks(d), cap = p[0]?.capacity ?? 0
      if (p.length > 1 && cap < c.need)
        return (
          <>
            Only <b>Server A</b> got traffic; your other servers <b>sat idle</b>. Shoppers only know one address. Until you can spread traffic, one
            server has to carry it all.
          </>
        )
      if (cap < c.need)
        return (
          <>
            This case needs about <b>{fmt(c.need)} req/s</b>, and Server A handles about <b>{fmt(cap)}</b>.
          </>
        )
      return 'Server A is almost 100% busy here. Traffic comes in bursts, so leave some room to spare.'
    },
  },

  math: {
    intro: <>Work it out on paper first: how big does one server need to be, and what does the very biggest really cost?</>,
    scenario: (
      <>
        📈 <b>21.6 million requests a day</b> · busiest hour is <b>10× the average</b> · bursts <b>+10%</b> · servers: <b>1,000 req/s for $100</b>,{' '}
        <b>2,000 for $200</b>, <b>3,000 for $300</b>, <b>8,000 for $1,200</b> · budget <b>${BUDGET}/mo</b>.
      </>
    ),
    rows: [
      {
        id: 'avg', label: 'Average traffic', formula: '21,600,000 requests ÷ 86,400 seconds in a day', unit: 'req/s', answer: 250,
        accept: v => v >= 245 && v <= 255,
        hint: v => (Math.abs(v - 6000) < 300 ? <>That divides by 3,600, the seconds in an <b>hour</b>. A day has 86,400.</> : 'Requests per day ÷ seconds per day (86,400).'),
      },
      {
        id: 'peak', label: 'Peak traffic', formula: 'average × 10', unit: 'req/s', answer: 2500, accept: v => v >= 2450 && v <= 2550,
        hint: () => 'Your average × 10.',
      },
      {
        id: 'burst', label: 'Room for bursts (+10%)', formula: 'peak × 1.1', unit: 'req/s', answer: 2750, accept: v => v >= 2700 && v <= 2800,
        hint: () => 'Add 10%: peak × 1.1.',
      },
      {
        id: 'size', label: 'Smallest single server that fits', formula: 'first size ≥ your burst number', unit: 'req/s', answer: 3000, accept: v => v === 3000,
        hint: v => (v === 1000 || v === 2000 ? `A ${fmt(v)} req/s server is below 2,750.` : v === 8000 ? 'That works, but it’s 4× the price you need to pay.' : 'Which of 1,000 / 2,000 / 3,000 / 8,000 is the first one above 2,750?'),
        note: 'The big server, $300/mo: the cheapest design that passes ✓',
      },
      {
        id: 'huge', label: 'Huge server: price per 1,000 req/s', formula: '$1,200 ÷ 8', unit: '$', answer: 150, accept: v => v === 150,
        hint: () => 'It handles 8 × 1,000 req/s for $1,200. Divide the price by 8.',
        note: 'vs $100 for the small and big ones: the top end costs 50% more for the same work.',
      },
    ],
    plan: { small: 0, medium: 0, big: 1, huge: 0 },
    planText: 'One big server (~3,000 req/s), $300/mo.',
  },

  quiz: [
    {
      tag: 'Words',
      q: <>Replacing your server with a <b>more powerful one</b> is called…</>,
      options: [
        { text: 'Scaling up (vertical scaling)', correct: true, why: 'Same number of machines, each one bigger: you grow “upwards”.' },
        { text: 'Scaling out (horizontal scaling)', why: 'Scaling out means adding more machines, not making one bigger.' },
        { text: 'Load balancing', why: 'Load balancing spreads traffic across several servers. Here there’s still only one.' },
        { text: 'Queueing', why: 'A queue is the waiting line inside a server. It doesn’t add any power.' },
      ],
    },
    {
      tag: 'Risk',
      q: <>Your shop runs on <b>one huge server</b> with lots of spare capacity. What’s the biggest risk?</>,
      options: [
        { text: 'It will be too slow', why: 'With lots of spare capacity, replies stay fast.' },
        { text: 'If it breaks, the whole shop goes down', correct: true, why: <>One machine is a <b>single point of failure</b>. Size doesn’t help when it crashes.</> },
        { text: 'Its queue is too short', why: 'The queue only matters when the server is overloaded, and this one has room to spare.' },
        { text: 'Shoppers can’t find it', why: 'Shoppers reach it fine through your shop’s address. The risk is what happens when it fails.' },
      ],
    },
    {
      tag: 'Ceilings',
      q: <>Traffic is heading for <b>20,000 req/s</b>, and the biggest server you can buy handles <b>8,000</b>. What has to change?</>,
      options: [
        { text: 'Keep upgrading to a bigger server', why: 'There is no bigger server. That’s the ceiling of scaling up.' },
        { text: 'Make the queue longer', why: 'A longer queue only makes shoppers wait longer before the same requests fail.' },
        { text: 'Use several servers and share the traffic between them', correct: true, why: 'Past the ceiling you have to scale out, which means something must spread traffic across machines.' },
        { text: 'Nothing: 8,000 is close enough', why: '20,000 is 2.5× what it can handle. Most requests would be dropped.' },
      ],
    },
    {
      tag: 'Diagnose',
      q: <>You add a second server, but it shows <b>idle</b> while the first one is still overloaded. Why?</>,
      options: [
        { text: 'The second server is broken', why: 'An idle server is waiting for work. A broken one would show as crashed.' },
        { text: 'It needs time to warm up', why: 'It’s ready right away. It just isn’t getting any requests.' },
        { text: 'Shoppers only know one address, so every request goes to the first server', correct: true, why: 'Adding a machine isn’t enough: something has to send traffic to it. That’s the next lesson.' },
        { text: 'The second server is too small', why: 'Size wouldn’t matter: it gets no requests at all.' },
      ],
    },
  ],
}
