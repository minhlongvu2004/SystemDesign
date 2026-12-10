import type { Area, NodeSpec, Topology } from '../sim/types'
import type { TrafficCase } from '../sim/runner'
import { SERVER_COLORS } from '../render/palette'
import { designCost } from './designs'
import { burst, fmt } from './shop'
import type { Design, Lesson, PartDef } from './types'

const BUDGET = 600
const CAP = 1000
const PRICE = 100
const NORMAL = 3700
const SPIKE = 9000
/** checkouts per second stay the same in a browsing spike: a viral post brings lookers, not buyers */
const CHECKOUTS = 300
const NAMES = 'ABCDEFGHIJ'

const parts: PartDef[] = [
  { type: 'count', id: 'browse', icon: '🖥', label: 'Server', spec: `$${PRICE}/mo · ~${fmt(CAP)} req/s · browsing (or everything, if shared)`, price: PRICE, max: 6 },
  { type: 'count', id: 'checkout', icon: '💳', label: 'Checkout-only server', spec: `$${PRICE}/mo · ~${fmt(CAP)} req/s · only used with a bulkhead (billed either way)`, price: PRICE, max: 2 },
  { type: 'choice', id: 'split', label: 'Who serves checkouts', options: [{ value: 'shared', label: 'Any server: one shared group' }, { value: 'bulkhead', label: 'Checkout-only servers (a bulkhead)' }] },
]

interface Shape { browse: number; checkout: number; split: boolean }

/** Shoppers → gateway → one shared group, or (bulkhead) browsing and checkouts each to their own group. Checkouts are the writes. */
function shop(o: Shape, checkoutShare = CHECKOUTS / NORMAL): Topology {
  const b = Array.from({ length: o.browse }, (_, i) => `b${i}`)
  const c = Array.from({ length: o.split ? o.checkout : 0 }, (_, i) => `c${i}`)
  // one column of servers: browsing on top, checkouts below, with a little extra room between the two groups
  const n = b.length + c.length, groupGap = c.length ? 22 : 0
  const gap = n > 1 ? Math.min(62, (370 - groupGap) / (n - 1)) : 0
  const top = 210 - ((n - 1) * gap + groupGap) / 2
  const yOf = (i: number) => top + i * gap + (i >= b.length ? groupGap : 0)
  const mid = (from: number, to: number) => (yOf(from) + yOf(to - 1)) / 2
  const server = (id: string, i: number, label: string): NodeSpec => ({ id, kind: 'server', col: 3, label, capacity: CAP, color: SERVER_COLORS[i % SERVER_COLORS.length], y: yOf(i) })
  const browseY = b.length ? mid(0, b.length) : 150
  const nodes: NodeSpec[] = [
    { id: 'shop', kind: 'shoppers', col: 0, label: 'Shoppers', to: ['gw'], writeShare: checkoutShare },
    o.split
      ? { id: 'gw', kind: 'server', col: 1, label: 'Gateway', capacity: 20000, color: '#64748b', to: ['lb'], writeTo: 'lb2' }
      : { id: 'gw', kind: 'server', col: 1, label: 'Gateway', capacity: 20000, color: '#64748b', to: ['lb'] },
    { id: 'lb', kind: 'balancer', col: 2, label: 'Balancer', rule: 'least', to: b, ...(o.split ? { y: Math.min(browseY, 250), title: 'Browsing' } : {}) },
    ...(o.split ? [{ id: 'lb2', kind: 'balancer' as const, col: 2, label: 'Checkout balancer', title: 'Checkouts', rule: 'least' as const, to: c, y: Math.max(c.length ? mid(b.length, n) : 330, Math.min(browseY, 250) + 100) }] : []),
    ...b.map((id, i) => server(id, i, o.split ? `Browse ${NAMES[i]}` : `Server ${NAMES[i]}`)),
    ...c.map((id, i) => ({ ...server(id, b.length + i, `Checkout ${NAMES[i]}`), color: SERVER_COLORS[(i + 4) % SERVER_COLORS.length] })),
  ]
  // a bulkhead is a wall between compartments: browsing and checkouts each get their own; without one, everyone shares one room
  const areas: Area[] = o.split
    ? [
        ...(b.length ? [{ id: 'browse', label: 'Browsing', tone: 'zoneA' as const, around: b, tight: true }] : []),
        ...(c.length ? [{ id: 'checkout', label: 'Checkouts', tone: 'zoneC' as const, around: c, tight: true }] : []),
      ]
    : b.length ? [{ id: 'shared', label: 'Shared', tone: 'city', around: b, tight: true }] : []
  return { colX: [70, 220, 395, 610], nodes, areas }
}
const shapeOf = (d: Design): Shape => ({ browse: Number(d.browse), checkout: Number(d.checkout), split: d.split === 'bulkhead' })
const topology = (d: Design) => shop(shapeOf(d))

const normal = (t: number) => Math.min(1, t) * NORMAL * burst(t)
const spike = (t: number) => Math.min(1, t) * SPIKE
const hidden: TrafficCase[] = [
  { name: 'Normal evening', desc: '3,700 req/s (300 of them checkouts), wobbling up to 4,070', need: 4070, at: normal, dur: 14, from: 1.5 },
  {
    name: 'Viral post', desc: 'browsing more than doubles: 9,000 req/s, still 300 checkouts (browsing may fail; checkouts must not)', need: SPIKE, at: spike, dur: 8, from: 2,
    writeShare: CHECKOUTS / SPIKE, maxFailPct: 1,
  },
]

const examples: TrafficCase[] = [
  { name: 'Example 1', desc: '1,000 req/s', need: 1000, at: () => 1000, dur: 3, from: 1 },
  { name: 'Example 2', desc: '3,000 req/s, 100 of them checkouts', need: 3000, at: () => 3000, dur: 5, from: 1.5, writeShare: 100 / 3000, maxFailPct: 1 },
]

export const bulkheads: Lesson = {
  id: 'bulkheads',
  section: 'reliability',
  order: 22,
  kicker: 'RELIABILITY',
  title: 'Bulkheads',
  lede: 'Split your servers into compartments, so a flood of one kind of request can’t sink the rest.',
  command: './learn bulkheads',
  times: ['~1 min', '~3 min', '~3 min', '~2 min', '~3 min', '~3 min'],
  difficulty: 2,
  brief: { job: '3,700 req/s, then a viral 9,000. Checkouts must keep working through the spike, within $600/month.' },

  problem: {
    text: (
      <>
        <p>
          Six servers handle everything: people browsing, and the checkouts that pay for it all (about <b>one request in twelve</b>). Then someone famous posts a
          link to your shop.
        </p>
        <p>
          <b>Drag the traffic up.</b> Browsers can wait. Buyers shouldn’t.
        </p>
      </>
    ),
    brokenText: (
      <>
        💥 <b>The lookers sank the buyers.</b> Every server drowned in browsing, so checkouts failed too, along with page views. You lost sales to
        people who weren’t even buying.
        <br />
        <br />
        Ships survive a hole in the hull because they’re split into compartments. Could your servers be?
      </>
    ),
    topology: shop({ browse: 6, checkout: 0, split: false }),
    slider: { min: 1000, max: 12000, step: 500, start: 3700 },
    breakAt: { failPct: 0.08, forSeconds: 1 },
  },

  learn: [
    {
      title: 'One shared group',
      text: (
        <>
          A gateway passes every request to one group of servers. Most are people <b>browsing</b>; about one in twelve is a <b>checkout</b>. Sharing is
          efficient: any spare room goes to whoever needs it.
        </>
      ),
      topology: shop({ browse: 6, checkout: 0, split: false }),
      traffic: 3700,
    },
    {
      title: 'A flood reaches everyone',
      text: (
        <>
          Browsing more than doubles. The shared servers can’t keep up, and they turn requests away <b>at random</b>: a checkout is as likely to fail as a page
          view. The flood came from browsing, but it sank checkouts too.
        </>
      ),
      topology: shop({ browse: 6, checkout: 0, split: false }, CHECKOUTS / SPIKE),
      traffic: SPIKE,
    },
    {
      title: 'Compartments',
      text: (
        <>
          A ship’s hull is split by walls called <b>bulkheads</b>, so one leak floods one compartment. Do the same: the gateway sends checkouts to
          their <b>own servers</b>, and browsing to the rest. Nothing browsing does can use up a checkout server, as long as the groups don’t share anything else, like a database.
        </>
      ),
      topology: shop({ browse: 5, checkout: 1, split: true }),
      traffic: 3700,
    },
    {
      title: 'The flood stays put',
      text: (
        <>
          The same spike: the browsing servers are overwhelmed and many page views fail, but the checkout server barely notices. Buyers keep buying.
          You protected what matters most, without buying servers for the whole spike.
        </>
      ),
      topology: shop({ browse: 5, checkout: 1, split: true }, CHECKOUTS / SPIKE),
      traffic: SPIKE,
    },
    {
      title: 'The price of walls',
      text: (
        <>
          Compartments can’t share spare room: an idle checkout server can’t help a busy browsing one. Size each group for <b>its own</b> peak. Too
          few browsing servers, and a normal evening already overloads them.
        </>
      ),
      topology: shop({ browse: 2, checkout: 1, split: true }),
      traffic: 3700,
    },
    {
      title: 'Recap',
      text: (
        <>
          A <b>bulkhead</b> keeps one kind of work from starving another. Here it’s separate servers; inside one server, it’s separate worker pools
          for each service it calls, so one hung service (as in Circuit Breakers) can only use up its own pool.
        </>
      ),
      topology: shop({ browse: 4, checkout: 1, split: true }, CHECKOUTS / SPIKE),
      traffic: SPIKE,
    },
  ],

  build: {
    task: (
      <>
        <b>The job.</b> A normal evening is <b>3,700 req/s</b> (wobbling up to <b>4,070</b>), of which <b>300</b> are checkouts: keep failures under{' '}
        <b>2%</b>. Then a viral post brings <b>9,000 req/s</b>, still 300 checkouts. Browsing may fail then, but checkouts must stay under <b>2%</b>.
        Within <b>${BUDGET}/month</b>.
      </>
    ),
    budget: BUDGET,
    parts,
    start: { browse: 6, checkout: 0, split: 'shared' },
    topology,
    isEmpty: d => Number(d.browse) + (d.split === 'bulkhead' ? Number(d.checkout) : 0) === 0 || (d.split === 'bulkhead' && Number(d.checkout) === 0),
    describe: d => {
      const o = shapeOf(d)
      return o.split ? `${o.browse} browsing + ${o.checkout} checkout servers · $${designCost(parts, d)}/mo` : `${o.browse} shared servers · $${designCost(parts, d)}/mo`
    },
    practice: { min: 500, max: 3000, step: 500, start: 1000, note: 'Your load-testing tool only goes up to 3,000 req/s.' },
    examples,
  },

  submit: {
    cases: hidden,
    maxFailPct: 0.02,
    maxWriteFailPct: 0.02,
    seed: 22,
    best: { browse: 4, checkout: 1, split: 'bulkhead' },
    hint: (d, failedAt, r) => {
      const o = shapeOf(d)
      if (failedAt === 0)
        return (
          <>
            On a normal evening the {o.split ? 'browsing' : ''} servers handle about <b>{fmt(o.browse * CAP)} req/s</b> for up to{' '}
            <b>{fmt(o.split ? 4070 - CHECKOUTS : 4070)}</b>.
          </>
        )
      if (!o.split)
        return (
          <>
            One shared group drowned in browsing, and turned checkouts away too: about <b>{((r.writeFailPct ?? 0) * 100).toFixed(0)}%</b> of
            them failed. Buying enough servers for the whole spike would cost about ${fmt((SPIKE / CAP) * PRICE)}.
          </>
        )
      return <>Checkouts failed even on their own servers: about <b>{((r.writeFailPct ?? 0) * 100).toFixed(0)}%</b>.</>
    },
  },

  math: {
    intro: <>Size each compartment for its own peak, and compare with one group big enough for everything.</>,
    scenario: (
      <>
        🛳 Normal <b>4,070 req/s</b> at the top of the wobble · <b>300</b> checkouts · spike <b>9,000 req/s</b> · a server handles <b>{fmt(CAP)}</b> for{' '}
        <b>${PRICE}</b> · budget <b>${BUDGET}/mo</b>.
      </>
    ),
    rows: [
      {
        id: 'shared', label: 'Shared servers to carry the whole spike', formula: '9,000 ÷ 1,000 (at the very least)', unit: 'servers', answer: 9, accept: v => v === 9,
        hint: () => 'Every request in the spike lands on the shared group.', note: '$900 or more: over budget ✗',
      },
      {
        id: 'checkout', label: 'Checkout servers', formula: '300 ÷ 1,000, rounded up', unit: 'servers', answer: 1, accept: v => v === 1,
        hint: () => '300 checkouts fit easily on one server.', note: 'Their compartment never sees the spike ✓',
      },
      {
        id: 'browse', label: 'Browsing servers for a normal evening', formula: '(4,070 − 300) ÷ 1,000, rounded up', unit: 'servers', answer: 4, accept: v => v === 4,
        hint: v => (v === 3 ? <>3,770 ÷ 1,000 = 3.77: three servers cover only 3,000. Round <b>up</b>.</> : 'Browsing peaks at 3,770: divide by 1,000 and round up.'),
        note: 'Checkouts don’t count here: they have their own server ✓',
      },
      {
        id: 'cost', label: 'Monthly cost', formula: '(4 + 1) × $100', unit: '$', answer: 500, accept: v => v === 500,
        hint: () => 'Five servers in two compartments.', note: 'The cheapest design that passes ✓',
      },
    ],
    plan: { browse: 4, checkout: 1, split: 'bulkhead' },
    planText: '4 browsing servers + 1 checkout server behind a bulkhead, $500/mo.',
  },

  quiz: [
    {
      tag: 'Basics',
      q: <>One shared group of servers handles browsing and checkouts. Browsing more than doubles and the servers overload. Which requests fail?</>,
      options: [
        { text: 'Only browsing, since it caused the spike', why: 'The servers can’t tell who caused it; they turn requests away at random.' },
        { text: 'Browsing and checkouts alike', correct: true, why: 'A full server turns away whatever arrives next, buyer or not.' },
        { text: 'Only checkouts', why: 'Checkouts aren’t singled out; they just aren’t protected.' },
        { text: 'Nothing: servers slow down instead', why: 'Here the queues fill up, and then requests are turned away.' },
      ],
    },
    {
      tag: '+ a bulkhead',
      q: <>Checkouts now go to <b>their own server</b>. The same spike hits. What happens to checkouts?</>,
      options: [
        { text: 'They fail as much as before', why: 'Nothing from browsing reaches their server any more.' },
        { text: 'They keep working, while browsing struggles', correct: true, why: 'The flood is stuck in the browsing compartment.' },
        { text: 'They take over the browsing servers', why: 'The wall works both ways: checkouts stay on their own servers.' },
        { text: 'They’re rate limited', why: 'Nothing limits them; they just have room of their own.' },
      ],
    },
    {
      tag: '+ sizing',
      q: <>Browsing peaks at <b>3,770 req/s</b> on a normal day, and servers handle <b>1,000</b>. What’s the <b>fewest</b> browsing servers that works?</>,
      options: [
        { text: '3', why: 'That’s 3,000 for 3,770.' },
        { text: '3.77', why: 'You can’t buy part of a server: round up.' },
        { text: '4', correct: true, why: '3,770 ÷ 1,000 rounds up to 4: about 94% busy at the very peak, fine here, where only failures are graded.' },
        { text: '9, enough for the spike', why: 'That’s the shared-group answer. With a bulkhead, browsing may fail in a spike.' },
      ],
    },
    {
      tag: '+ the cost',
      q: <>What do you <b>give up</b> with compartments?</>,
      options: [
        { text: 'Nothing: walls are free', why: 'Walls stop sharing too.' },
        { text: 'Spare room can’t be shared: an idle checkout server can’t help busy browsing', correct: true, why: 'Each group must be sized for its own peak.' },
        { text: 'Checkouts become slower', why: 'They’re on a quiet server, so they’re fast.' },
        { text: 'You can’t add servers later', why: 'You can add servers to either compartment.' },
      ],
    },
    {
      tag: '+ inside a server',
      q: <>A web server calls a <b>payment</b> service and a <b>reviews</b> service from one pool of 500 workers. Reviews hangs. With a bulkhead of 400 workers for payments and 100 for reviews, what happens?</>,
      options: [
        { text: 'All 500 workers end up stuck on reviews', why: 'That’s without a bulkhead.' },
        { text: 'At most 100 workers get stuck on reviews; payments keep their 400', correct: true, why: 'Each service can only use up its own pool.' },
        { text: 'Reviews gets faster', why: 'The bulkhead limits the damage; it doesn’t fix reviews.' },
        { text: 'Payments stop too', why: 'Their workers are walled off from the hang.' },
      ],
    },
  ],
}
