import type { NodeSpec, Topology } from '../sim/types'
import type { TrafficCase } from '../sim/runner'
import { SERVER_COLORS } from '../render/palette'
import { designCost } from './designs'
import type { Design, Lesson, PartDef } from './types'

const BUDGET = 700
const CAP = { small: 1000, medium: 2000, big: 3000 } as const
const PRICE = { small: 100, medium: 200, big: 300, lb: 50 } as const
const NAMES = 'ABCDEF'
const RULE_LABEL: Record<string, string> = { rr: 'Round robin', random: 'Random', least: 'Least busy' }
const COLS = [80, 320, 620]
const fmt = (n: number) => Math.round(n).toLocaleString('en-US')

const parts: PartDef[] = [
  { type: 'count', id: 'small', icon: '🖥', label: 'Small server', spec: `$${PRICE.small}/mo · ~1,000 req/s`, price: PRICE.small, max: 6 },
  { type: 'count', id: 'medium', icon: '🖥', label: 'Medium server', spec: `$${PRICE.medium}/mo · ~2,000 req/s`, price: PRICE.medium, max: 6 },
  { type: 'count', id: 'big', icon: '🗄', label: 'Big server', spec: `$${PRICE.big}/mo · ~3,000 req/s`, price: PRICE.big, max: 6 },
  { type: 'toggle', id: 'lb', icon: '⚖️', label: 'Load balancer', spec: `$${PRICE.lb}/mo`, price: PRICE.lb },
  {
    type: 'choice', id: 'rule', label: 'Balancing rule', showIf: d => d.lb === true,
    options: Object.entries(RULE_LABEL).map(([value, label]) => ({ value, label })),
  },
]

type Kind = keyof typeof CAP
const kinds = (d: Design): Kind[] => [...Array(Number(d.small)).fill('small'), ...Array(Number(d.medium ?? 0)).fill('medium'), ...Array(Number(d.big)).fill('big')]

/** Shoppers → (balancer) → servers. Smalls first, then bigs, named A–F. */
function topology(d: Design): Topology {
  const servers: NodeSpec[] = kinds(d).map((k, i) => ({
    id: `s${i}`, kind: 'server', col: 2, capacity: CAP[k], color: SERVER_COLORS[i],
    label: `${k === 'big' ? 'Big server' : k === 'medium' ? 'Medium server' : 'Server'} ${NAMES[i]}`,
  }))
  if (d.lb) {
    return {
      colX: COLS,
      nodes: [
        { id: 'shop', kind: 'shoppers', col: 0, label: 'Shoppers', to: ['lb'] },
        { id: 'lb', kind: 'balancer', col: 1, label: 'Load balancer', rule: d.rule as 'rr' | 'random' | 'least', to: servers.map(s => s.id) },
        ...servers,
      ],
    }
  }
  return { colX: COLS, nodes: [{ id: 'shop', kind: 'shoppers', col: 0, label: 'Shoppers', to: servers.length ? [servers[0].id] : [] }, ...servers] }
}

const smalls = (n: number, lb: boolean, rule = 'rr') => topology({ small: n, medium: 0, big: 0, lb, rule })

function capacity(d: Design): number {
  const l = kinds(d)
  if (!l.length) return 0
  return d.lb ? l.reduce((a, k) => a + CAP[k], 0) : CAP[l[0]]
}

const burst = (t: number) => 1 + 0.1 * Math.sin(t * 2.3)
const examples: TrafficCase[] = [100, 300, 500].map((v, i) => ({ name: `Example ${i + 1}`, desc: `${v} req/s`, need: v, at: () => v, dur: 3, from: 1 }))
const hidden: TrafficCase[] = [
  { name: 'Normal day', desc: '800 req/s', need: 800, at: t => Math.min(800, 800 * t), dur: 5, from: 1.5 },
  { name: 'Lunch rush', desc: '2,000 req/s', need: 2000, at: t => Math.min(2000, 2000 * t), dur: 6, from: 1.5 },
  { name: 'Viral peak', desc: '3,000 req/s, bursting to 3,300', need: 3300, at: t => Math.min(1, t) * 3000 * burst(t), dur: 8, from: 1.5 },
  { name: 'Sudden spike', desc: '300 → 3,000+ req/s in an instant', need: 3300, at: t => (t < 1.5 ? 300 : 3000 * burst(t)), dur: 7, from: 1.5 },
  {
    name: 'Server crash at peak', desc: '2,500 req/s, then your biggest server dies', need: 2500,
    at: t => Math.min(2500, 2500 * t), dur: 8, from: 3.5, events: [{ at: 1.5, kind: 'killBiggestServer' }],
  },
]

export const loadBalancing: Lesson = {
  id: 'load-balancing',
  section: 'scaling-basics',
  order: 3,
  kicker: 'LESSON 03 // SCALING BASICS',
  title: 'Load Balancing',
  lede: 'Spread traffic across many servers so no single machine melts.',
  command: './learn load_balancing',
  times: ['~1 min', '~3 min', '~4 min', '~2 min', '~3 min', '~2 min'],
  difficulty: 2,
  brief: { job: 'Peak 3,000 req/s, survive losing one server, and stay within $700/month.' },

  problem: {
    text: (
      <>
        <p>
          Last lesson you scaled up: your shop runs on <b>one big server</b>, good for about <b>3,000 requests per second</b>. Each dot is a batch
          of shoppers’ requests. <b>Watch the shopper’s face</b>: it gets unhappy when the site slows down, and angry when requests fail.
        </p>
        <p>
          Then a video about your shop goes viral. <b>Drag the traffic up</b> and see what happens.
        </p>
      </>
    ),
    brokenText: (
      <>
        💥 <b>Your big server can’t keep up.</b> The only bigger machine costs <b>$1,200</b>, four times the price. And it’s still one machine:
        when it breaks, the whole shop goes down.
        <br />
        <br />
        What if you used more machines instead?
      </>
    ),
    topology: topology({ small: 0, medium: 0, big: 1, lb: false, rule: 'rr' }),
    slider: { min: 100, max: 5000, step: 100, start: 400 },
    breakAt: { failPct: 0.08, forSeconds: 1 },
  },

  learn: [
    {
      title: 'Scale out: three small servers',
      text: (
        <>
          So you <b>scale out</b>: three small servers for the same $300 as your big one. But <b>B and C sit idle</b>. Shoppers only know <b>one
          address</b>, and it points at Server A.
        </>
      ),
      topology: smalls(3, false),
      traffic: 1500,
    },
    {
      title: 'A traffic director at the front door',
      text: (
        <>
          Give shoppers a new single address: a <b>load balancer</b>. It does no shop work itself. It hands each request to one of your servers, so
          all three share the work.
        </>
      ),
      topology: smalls(3, true),
      traffic: 1500,
    },
    {
      title: 'Taking turns: round robin',
      text: (
        <>
          Watch the colours: <b>A, B, C, A, B, C…</b> Each new request goes to the next server in line. It’s simple, and fair when the servers are
          the same size.
        </>
      ),
      topology: smalls(3, true),
      traffic: 1500,
    },
    {
      title: 'Noticing a broken server: health checks',
      text: (
        <>
          Every moment or so, the load balancer checks that each server still answers. In a moment <b>Server C will crash</b>. A few requests get
          lost before the check notices, then traffic flows only to A and B.
        </>
      ),
      topology: smalls(3, true),
      traffic: 1500,
      events: [{ at: 2, kind: 'kill', node: 's2' }],
      replayLabel: '↻ Crash Server C again',
    },
    {
      title: 'Recap',
      text: (
        <>
          <b>Servers</b> do the work. A <b>load balancer</b> spreads requests across them. <b>Health checks</b> route around broken servers. Now
          it’s your turn, with a real budget.
        </>
      ),
      topology: smalls(3, true),
      traffic: 1500,
    },
  ],

  build: {
    task: (
      <>
        <b>The job.</b> Your shop’s traffic peaks around <b>3,000 req/s</b>, and real traffic bursts above that. Servers crash sometimes, so you
        must survive <b>losing one</b> during a busy spell.
        <br />
        Keep failed requests under <b>2%</b>, within <b>${BUDGET}/month</b>.
      </>
    ),
    budget: BUDGET,
    parts,
    start: { small: 1, medium: 0, big: 0, lb: false, rule: 'rr' },
    group: { parts: ['small', 'medium', 'big'], max: 6 },
    topology,
    isEmpty: d => Number(d.small) + Number(d.medium) + Number(d.big) === 0,
    describe: d => {
      const counts = [[Number(d.small), 'small'], [Number(d.medium), 'medium'], [Number(d.big), 'big']].filter(([n]) => n).map(([n, k]) => `${n} ${k}`)
      const total = Number(d.small) + Number(d.medium) + Number(d.big)
      const servers = `${counts.join(' + ')} server${total > 1 ? 's' : ''}`
      const lb = d.lb ? ` + load balancer (${RULE_LABEL[String(d.rule)].toLowerCase()})` : ', no load balancer'
      return `${servers}${lb} · $${designCost(parts, d)}/mo`
    },
    practice: { min: 50, max: 500, step: 50, start: 200, note: 'Your load-testing tool only goes up to 500 req/s.' },
    examples,
  },

  submit: {
    cases: hidden,
    maxFailPct: 0.02,
    seed: 3,
    best: { small: 4, medium: 0, big: 0, lb: true, rule: 'rr' },
    hint: (d, failedAt) => {
      const c = hidden[failedAt], n = Number(d.small) + Number(d.medium ?? 0) + Number(d.big), cap = capacity(d)
      if (n > 1 && !d.lb) return 'Your extra servers sat idle. Shoppers only know one address, so something has to spread the traffic.'
      if (c.events?.length) {
        const l = kinds(d)
        const rest = d.lb ? l.reduce((a, k) => a + CAP[k], 0) - Math.max(...l.map(k => CAP[k])) : 0
        return (
          <>
            When one machine dies, the others must carry its load. Without your biggest server you can handle about <b>{fmt(rest)} req/s</b>, but
            this case needs <b>{fmt(c.need)}</b>.
          </>
        )
      }
      if (d.lb && new Set(kinds(d)).size > 1 && d.rule === 'rr')
        return (
          <>
            Round robin gives every server the <b>same share</b>, even the small ones. Is there a rule that sends more to whoever has room?
          </>
        )
      if (cap < c.need)
        return (
          <>
            Quick maths: this case needs <b>{fmt(c.need)} req/s</b>, and your design handles about <b>{fmt(cap)}</b>.
          </>
        )
      if (cap < c.need * 1.15) return 'Your servers would be almost 100% busy. Real traffic comes in bursts, so leave some headroom.'
      return 'Look at which server turned red first.'
    },
  },

  math: {
    intro: (
      <>
        You found a working design by trying things. Engineers <b>estimate it on paper first</b>, which is cheaper than finding out in production.
        Start from the raw numbers a business would actually give you:
      </>
    ),
    scenario: (
      <>
        📈 <b>26 million requests a day</b> · busiest hour is <b>10× the average</b> · bursts <b>+10%</b> above that · must survive{' '}
        <b>losing one server</b> (~2,500 req/s) · budget <b>${BUDGET}/mo</b> · a small server handles <b>~1,000 req/s</b>.
      </>
    ),
    rows: [
      {
        id: 'avg', label: 'Average traffic', formula: '26,000,000 requests ÷ 86,400 seconds in a day', unit: 'req/s', answer: 300,
        accept: v => v >= 290 && v <= 310,
        hint: v => (Math.abs(v - 7222) < 400 ? <>That divides by 3,600, the seconds in an <b>hour</b>. A day has 86,400.</> : 'Requests per day ÷ seconds per day (86,400).'),
      },
      {
        id: 'peak', label: 'Peak traffic', formula: 'average × 10', unit: 'req/s', answer: 3000, accept: v => v >= 2900 && v <= 3100,
        hint: v => (v < 1000 ? <>The busiest hour is <b>10×</b> the average. Multiply by 10.</> : 'Your average × 10.'),
      },
      {
        id: 'burst', label: 'Room for bursts (+10%)', formula: 'peak × 1.1', unit: 'req/s', answer: 3300, accept: v => v >= 3250 && v <= 3350,
        hint: () => 'Real traffic wobbles above the peak. Add 10%: peak × 1.1.',
      },
      {
        id: 'servers', label: 'Small servers needed', formula: 'bursts ÷ 1,000 per server, rounded up', unit: 'servers', answer: 4, accept: v => v === 4,
        hint: v =>
          (v > 3 && v < 4) || v === 3 ? <>3,300 ÷ 1,000 = 3.3. You can’t buy 0.3 of a server, so round <b>up</b>.</> : 'Divide by what one server handles (1,000), then round up.',
      },
      {
        id: 'spare', label: 'Capacity left if one crashes', formula: '(servers − 1) × 1,000', unit: 'req/s', answer: 3000, accept: v => v === 3000,
        hint: () => 'Take one server away, then multiply what’s left by 1,000.', note: 'Enough for the ~2,500 req/s crash scenario ✓',
      },
      {
        id: 'cost', label: 'Monthly cost', formula: 'servers × $100 + $50 load balancer', unit: '$', answer: 450, accept: v => v === 450,
        hint: () => '4 × $100, plus $50 for the load balancer.', note: 'The cheapest design that survives the crash. More servers pass too, but cost more ✓',
      },
    ],
    plan: { small: 4, medium: 0, big: 0, lb: true },
    planText: '4 small servers + a load balancer, $450/mo.',
  },

  quiz: [
    {
      tag: 'Napkin math',
      q: <>A ticket site gets <b>25.9 million requests a day</b>. Its busiest moment is <b>20× the average</b>. Each server handles <b>2,000 req/s</b>. How many servers does it need at peak, before adding a spare?</>,
      options: [
        { text: '1 server', why: <>That uses the <b>average</b> (≈300 req/s). Sites have to survive their <b>peak</b>: 300 × 20 = 6,000 req/s.</> },
        { text: '3 servers', correct: true, why: <>25,900,000 ÷ 86,400 ≈ 300 req/s average → × 20 = 6,000 at peak → ÷ 2,000 = <b>3 servers</b>.</> },
        { text: '4 servers', why: <>Good instinct to keep a spare, and in real life 4 is a smart buy! But the question asked <i>before</i> adding a spare: 6,000 ÷ 2,000 = 3.</> },
        { text: '72 servers', why: <>You divided by 3,600 (seconds in an <b>hour</b>) instead of 86,400 (seconds in a <b>day</b>).</> },
      ],
    },
    {
      tag: 'Diagnose',
      q: <>You run 3 servers. <b>Server A is at 100% and dropping requests</b>, while B and C sit idle. What’s the most likely problem?</>,
      options: [
        { text: 'The servers are too small', why: <>If they were too small, <b>all three</b> would be busy. Idle servers mean traffic never reaches them.</> },
        { text: 'There’s no load balancer, so everyone hits one address', correct: true, why: 'It’s exactly what you saw in Learn step 1. Without something spreading requests, extra servers just sit there.' },
        { text: 'There’s too much traffic', why: 'Too much traffic would overload all three servers, not just one.' },
        { text: 'Round robin is picking badly', why: 'Round robin would spread requests evenly. Two idle servers mean nothing is spreading requests at all.' },
      ],
    },
    {
      tag: 'Reliability',
      q: <>Your site needs <b>3,000 req/s</b> at peak. Which setup survives <b>one server crashing</b> at peak?</>,
      options: [
        { text: '1 big server (3,000 req/s)', why: <>If it dies, nothing is left. That’s a <b>single point of failure</b>.</> },
        { text: '3 small servers (1,000 each) + load balancer', why: 'Exactly enough while all three are up, but losing one leaves only 2,000.' },
        { text: '4 small servers + load balancer', correct: true, why: <>Losing one still leaves 3,000. Keeping one spare server like this is called <b>N+1</b>.</> },
        { text: '4 small servers, no load balancer', why: 'Without a load balancer only one server gets traffic, so it fails long before anything crashes.' },
      ],
    },
    {
      tag: 'Balancing rules',
      q: <>A <b>big server (3,000 req/s)</b> and a <b>small server (1,000 req/s)</b> sit behind a load balancer using <b>round robin</b>. Traffic hits 3,000 req/s. What happens?</>,
      options: [
        { text: 'Both handle it comfortably', why: 'Round robin gives each server 1,500, and the small one can only take 1,000.' },
        { text: 'The small server overloads', correct: true, why: <>Round robin splits <b>evenly</b>, whatever the size. A <b>least busy</b> (or weighted) rule sends more to the big one.</> },
        { text: 'The big server overloads', why: 'The big one gets 1,500 of its 3,000 capacity. It’s barely half busy.' },
        { text: 'The load balancer crashes', why: 'Load balancers just pass requests along, and 3,000 req/s is easy for them. The weak spot is the small server.' },
      ],
    },
  ],
}
