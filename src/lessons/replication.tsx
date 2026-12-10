import type { Area, CaseEvent, NodeSpec, Topology } from '../sim/types'
import type { TrafficCase } from '../sim/runner'
import { designCost } from './designs'
import { burst, fmt } from './shop'
import type { Design, Lesson, PartDef } from './types'

const BUDGET = 400
const MAX_MS = 155
const NEAR = { price: 150, netMs: 4, lagS: 0.5 }
const FAR = { price: 200, netMs: 70, lagS: 1.5 }
/** in a region outage, losing up to this many orders (about 2.5 seconds) is accepted */
const REGION_MAX_LOST = 5000

type Mode = 'async' | 'sync'
const MODES = [{ value: 'async', label: 'Async: confirm at once, copy right after' }, { value: 'sync', label: 'Sync: confirm once the copy has it' }]

const parts: PartDef[] = [
  { type: 'toggle', id: 'near', icon: '🛢', label: 'Copy in another zone', spec: `$${NEAR.price}/mo · same region, ~${NEAR.netMs} ms away`, price: NEAR.price },
  { type: 'choice', id: 'nearMode', label: 'Zone copy', options: MODES, showIf: d => d.near === true },
  { type: 'toggle', id: 'far', icon: '🌍', label: 'Copy in another region', spec: `$${FAR.price}/mo · ~${FAR.netMs} ms away`, price: FAR.price },
  { type: 'choice', id: 'farMode', label: 'Region copy', options: MODES, showIf: d => d.far === true },
]

interface Shape { near?: Mode; far?: Mode }

/**
 * Shoppers → web server → main database, with up to two copies. A sync copy sits on the write path (the main database waits for it);
 * an async copy trails behind by its lag. If the main database dies, the most up-to-date copy takes over.
 */
function shop(o: Shape = {}): Topology {
  const copies: { id: string; mode: Mode; spec: NodeSpec }[] = []
  if (o.near) copies.push({ id: 'near', mode: o.near, spec: { id: 'near', kind: 'database', col: 3, label: `Copy · ${o.near}`, capacity: 4000, color: '#8b5cf6', netMs: NEAR.netMs, lagS: o.near === 'async' ? NEAR.lagS : 0, y: 130 } })
  if (o.far) copies.push({ id: 'far', mode: o.far, spec: { id: 'far', kind: 'database', col: 3, label: `Copy · ${o.far}`, capacity: 4000, color: '#8b5cf6', netMs: FAR.netMs, lagS: o.far === 'async' ? FAR.lagS : 0, y: 300 } })
  // the most up-to-date copy takes over first: sync copies before async ones, then the closer one
  const order = [...copies].sort((a, b) => (a.mode === b.mode ? 0 : a.mode === 'sync' ? -1 : 1)).map(c => c.id)
  // sync copies form a chain behind the main database: each write is confirmed only once the last of them has it
  const sync = copies.filter(c => c.mode === 'sync').map(c => c.spec)
  sync.forEach((s, i) => { if (sync[i + 1]) s.to = [sync[i + 1].id] })
  const nodes: NodeSpec[] = [
    { id: 'shop', kind: 'shoppers', col: 0, label: 'Shoppers', to: ['web'] },
    { id: 'web', kind: 'server', col: 1, label: 'Web server', capacity: 10000, color: '#3b82f6', to: ['db', ...order] },
    { id: 'db', kind: 'database', col: 2, label: 'Main database', capacity: 4000, color: '#8b5cf6', copies: order, ...(sync.length ? { to: [sync[0].id] } : {}) },
    ...copies.map(c => c.spec),
  ]
  return { colX: [70, 230, 430, 640], nodes, areas: areas(o) }
}

/** Zone A holds the web server and the main database; a zone copy sits in Zone B next door, a region copy far away. A region outage darkens both zones. */
function areas(o: Shape): Area[] {
  const outage = { darkWhen: ['db', 'near'], darkLabel: 'region outage' }
  return [
    { id: 'zA', label: 'Zone A', tone: 'zoneA', around: ['web', 'db'], ...outage },
    o.near ? { id: 'zB', label: 'Zone B', tone: 'zoneB', around: ['near'], ...outage } : { id: 'zB', label: 'Zone B', tone: 'zoneB', note: 'empty', rect: { x: 566, y: 80, w: 174, h: 96 } },
    o.far ? { id: 'r2', label: 'Region 2', tone: 'region', around: ['far'] } : { id: 'r2', label: 'Region 2', tone: 'region', note: 'empty', rect: { x: 566, y: 250, w: 174, h: 96 } },
  ]
}
const shapeOf = (d: Design): Shape => ({ near: d.near ? (d.nearMode as Mode) : undefined, far: d.far ? (d.farMode as Mode) : undefined })
const topology = (d: Design) => shop(shapeOf(d))

const kill = (at: number, node: string): CaseEvent => ({ at, kind: 'kill', node })
const peak = (t: number) => Math.min(1, t) * 2000 * burst(t)
const hidden: TrafficCase[] = [
  { name: 'Evening orders', desc: '2,000 orders/s, wobbling up to 2,200', need: 2200, at: peak, dur: 6, from: 1.5 },
  { name: 'Main database crashes', desc: 'the main database crashes at peak (measured after the switch)', need: 2200, at: peak, dur: 11, from: 5, events: [kill(3, 'db')] },
  {
    name: 'Region goes dark', desc: 'the whole region goes dark: main database and zone copy (up to 5,000 lost orders and slower replies allowed)', need: 2200, at: peak, dur: 11, from: 5,
    events: [kill(3, 'near'), kill(3, 'db')], maxLost: REGION_MAX_LOST, maxMs: null,
  },
]

const examples: TrafficCase[] = [
  { name: 'Example 1', desc: '600 orders/s', need: 600, at: () => 600, dur: 3, from: 1 },
  { name: 'Example 2', desc: '600 orders/s, the main database crashes', need: 600, at: () => 600, dur: 8, from: 5, events: [kill(3, 'db')] },
  { name: 'Example 3', desc: '600 orders/s, the region goes dark', need: 600, at: () => 600, dur: 8, from: 5, events: [kill(3, 'near'), kill(3, 'db')], maxLost: 1500, maxMs: null },
]

export const replication: Lesson = {
  id: 'replication',
  section: 'data-and-state',
  order: 19,
  kicker: 'DATA AND STATE',
  title: 'Sync or Async Copies',
  lede: 'A copy of your database only helps if it has the orders you already promised. Choose between waiting and losing.',
  command: './learn replication',
  times: ['~1 min', '~4 min', '~3 min', '~2 min', '~3 min', '~3 min'],
  difficulty: 3,
  brief: { job: `Peak 2,000 orders/s, under ${MAX_MS} ms. Lose no orders in a crash, at most 5,000 in a region outage, within $400/month.` },

  problem: {
    text: (
      <>
        <p>
          Your orders database has a <b>copy</b> in another zone, ready to take over. To keep things fast, the main database says “order
          confirmed” at once, and sends the order to the copy <b>right after</b>.
        </p>
        <p>
          <b>Watch for a few seconds.</b> You can move the traffic, but it won’t save you.
        </p>
      </>
    ),
    brokenText: (
      <>
        💥 <b>The main database crashed, and the copy took over</b>, but the copy was half a second behind. Every order from that last half second
        was confirmed to a shopper, then lost.
        <br />
        <br />
        Those shoppers think they’ve paid. How do you make a copy that never falls behind?
      </>
    ),
    topology: shop({ near: 'async' }),
    slider: { min: 300, max: 3000, step: 100, start: 2000 },
    breakAt: { failPct: 0.08, forSeconds: 1 },
    events: [kill(4, 'db')],
  },

  learn: [
    {
      title: 'One database',
      text: (
        <>
          With a single database, a crash stops the shop: there’s nowhere else for orders to go. You need a <b>copy</b> (a replica) that can take
          over. The question is <b>when</b> the copy gets each order.
        </>
      ),
      topology: shop(),
      traffic: 2000,
      events: [kill(2, 'db')],
      replayLabel: '↻ Crash it again',
    },
    {
      title: 'Async: fast, but behind',
      text: (
        <>
          An <b>async</b> copy gets each order just <b>after</b> the shopper hears “confirmed”. It’s quick, but it’s always a little behind, here about
          half a second. When the main database dies, the orders from that half second are <b>lost</b> (the red burst).
        </>
      ),
      topology: shop({ near: 'async' }),
      traffic: 2000,
      events: [kill(2, 'db')],
      replayLabel: '↻ Crash it again',
    },
    {
      title: 'Sync: wait for the copy',
      text: (
        <>
          A <b>sync</b> copy must have the order <b>before</b> the shopper hears “confirmed”. No confirmed order is lost when the main database dies, as long as
          the sync copy takes over. The price: every order waits for the trip, and if the copy stalls, orders stall too. In another zone of the same region, that adds about 15 ms here, mostly the copy’s own work (in real clouds, often just a few ms).
        </>
      ),
      topology: shop({ near: 'sync' }),
      traffic: 2000,
      events: [kill(2, 'db')],
      replayLabel: '↻ Crash it again',
    },
    {
      title: 'When a whole region goes dark',
      text: (
        <>
          Zones are separate buildings, but a <b>region</b> is one city. A big disaster, a bad software rollout or a network failure can take out every zone at once: the main
          database <b>and</b> its zone copy. To survive that, a copy has to live in another region.
        </>
      ),
      topology: shop({ near: 'sync' }),
      traffic: 2000,
      events: [kill(2, 'near'), kill(2, 'db')],
      replayLabel: '↻ Darken the region again',
    },
    {
      title: 'Far away costs time',
      text: (
        <>
          A region across the country is about <b>{FAR.netMs} ms</b> away. A sync copy there loses nothing, even in a region outage, but every single order now
          waits about 80 ms longer: the trip, plus the copy’s own work. An async copy there keeps orders fast, and loses only its last second or two in a disaster.
        </>
      ),
      topology: shop({ far: 'sync' }),
      traffic: 2000,
      events: [kill(2, 'db')],
      replayLabel: '↻ Crash it again',
    },
    {
      title: 'Recap',
      text: (
        <>
          <b>Async</b> copies are fast but behind; <b>sync</b> copies lose nothing but make every write wait. How much recent data you can afford to lose, measured in time (say,
          the last 2 seconds), is your <b>recovery point objective</b> (RPO); a sync copy gives an RPO of zero. A common mix: a sync copy nearby for crashes, and an async copy far away for
          disasters.
        </>
      ),
      topology: shop({ near: 'sync', far: 'async' }),
      traffic: 2000,
      events: [kill(2, 'near'), kill(2, 'db')],
      replayLabel: '↻ Darken the region again',
    },
  ],

  build: {
    task: (
      <>
        <b>The job.</b> Peak <b>2,000 orders/s</b>, wobbling up to <b>2,200</b>, confirmed in under <b>{MAX_MS} ms</b> on average. When the main
        database crashes, lose <b>no</b> confirmed orders. When the whole region goes dark, lose at most <b>{fmt(REGION_MAX_LOST)}</b> (slower replies are fine then). Keep failed
        requests under <b>2%</b>, within <b>${BUDGET}/month</b>.
      </>
    ),
    budget: BUDGET,
    parts,
    start: { near: true, nearMode: 'async', far: false, farMode: 'async' },
    topology,
    isEmpty: () => false,
    describe: d => {
      const o = shapeOf(d)
      const bits = [o.near && `${o.near} zone copy`, o.far && `${o.far} region copy`].filter(Boolean)
      return `${bits.length ? bits.join(' + ') : 'no copies'} · $${designCost(parts, d)}/mo`
    },
    practice: { min: 200, max: 1000, step: 100, start: 600, note: 'Your load-testing tool only goes up to 1,000 orders/s.' },
    examples,
  },

  submit: {
    cases: hidden,
    maxFailPct: 0.02,
    maxMs: MAX_MS,
    maxLost: 0,
    seed: 19,
    best: { near: false, nearMode: 'async', far: true, farMode: 'sync' },
    hint: (d, failedAt, r) => {
      const o = shapeOf(d)
      if (r.ms != null && r.ms > MAX_MS)
        return (
          <>
            Orders averaged <b>{Math.round(r.ms)} ms</b>. Every order waited for the sync copy in the other region, about <b>{FAR.netMs} ms</b> away
            {o.near === 'sync' ? ', on top of the zone copy' : ''}.
          </>
        )
      if (failedAt === 1 && !o.near && !o.far) return <>With no copy, the crash took the whole shop down.</>
      if (failedAt === 1)
        return (
          <>
            The copy that took over was async, about <b>{o.near === 'async' ? NEAR.lagS : FAR.lagS} s</b> behind: <b>{fmt(r.lost ?? 0)}</b> confirmed
            orders never reached it.
          </>
        )
      if (failedAt === 2 && !o.far) return <>The region outage took the main database and the zone copy together. Nothing outside the region had your orders.</>
      return <>Even on a normal evening, the orders didn’t get through.</>
    },
  },

  math: {
    intro: <>Count what each kind of copy can lose, and what it costs in time.</>,
    scenario: (
      <>
        🛢 Peak <b>2,000 orders/s</b> · orders take about <b>65 ms</b> with no copies · a sync copy adds the trip and its own work: about <b>15 ms</b> in another zone,{' '}
        <b>80 ms</b> in another region · async lag: zone <b>{NEAR.lagS} s</b>, region <b>{FAR.lagS} s</b> · limit <b>{MAX_MS} ms</b> · budget <b>${BUDGET}/mo</b>.
      </>
    ),
    rows: [
      {
        id: 'nearLost', label: 'Orders lost if an async zone copy takes over', formula: '2,000 × 0.5 s', unit: 'orders', answer: 1000, accept: v => v === 1000,
        hint: () => 'Everything confirmed in the half second the copy was behind.', note: 'Over 0 ✗: the crash case allows no losses',
      },
      {
        id: 'farLost', label: 'Orders lost in a region outage, async region copy', formula: '2,000 × 1.5 s', unit: 'orders', answer: 3000, accept: v => v === 3000,
        hint: () => 'The region copy is a second and a half behind.', note: 'Under 5,000 ✓',
      },
      {
        id: 'syncMs', label: 'Order time with a sync region copy', formula: '65 + 80', unit: 'ms', answer: 145, accept: v => v === 145,
        hint: () => 'Every order also waits for the trip to the other region and the copy’s own work.', note: `Under ${MAX_MS} ✓: and it loses nothing, even in a region outage`,
      },
      {
        id: 'cost', label: 'Monthly cost, sync region copy alone', formula: '$200', unit: '$', answer: 200, accept: v => v === 200,
        hint: () => 'One copy, in another region.', note: 'Both pass: this one pays in time (every order ~80 ms slower), the zone + region mix ($350) pays in money ✓',
      },
    ],
    plan: { near: false, far: true, farMode: 'sync' },
    planText: 'One sync copy in another region, $200/mo: slower orders, nothing ever lost.',
  },

  quiz: [
    {
      tag: 'Basics',
      q: <>An <b>async</b> copy of your database gets each order…</>,
      options: [
        { text: 'Before the shopper hears “confirmed”', why: 'That’s a sync copy.' },
        { text: 'Just after the shopper hears “confirmed”', correct: true, why: 'So it’s quick, but always a little behind.' },
        { text: 'Once a night, in a backup', why: 'That’s a backup, not a live copy.' },
        { text: 'Only when the main database crashes', why: 'By then it’s too late to copy anything.' },
      ],
    },
    {
      tag: '+ a crash',
      q: <>The async copy is <b>0.5 s</b> behind, at <b>2,000 orders/s</b>. The main database crashes. How many confirmed orders are lost?</>,
      options: [
        { text: 'None: the copy takes over', why: 'It takes over without the orders it hadn’t received yet.' },
        { text: 'About 1,000', correct: true, why: '2,000 orders/s × 0.5 s that never reached the copy.' },
        { text: 'About 4,000', why: 'That would be two seconds behind.' },
        { text: 'All of them', why: 'Only the last half second is missing; everything older was copied.' },
      ],
    },
    {
      tag: '+ sync',
      q: <>You make the zone copy <b>sync</b>. What does that cost?</>,
      options: [
        { text: 'Nothing: sync is free', why: 'Every order now waits for the copy to confirm.' },
        { text: 'A little time on every order (about 15 ms here) while it waits for the copy', correct: true, why: 'In the same region that’s small. Nothing is lost in a crash any more.' },
        { text: 'It loses more orders', why: 'It loses none: the copy has every order before it’s confirmed.' },
        { text: 'The copy can’t take over any more', why: 'It can, and it’s fully up to date.' },
      ],
    },
    {
      tag: '+ a region',
      q: <>The whole region goes dark. Your only copy is a <b>sync copy in another zone</b> of that region. What happens?</>,
      options: [
        { text: 'The zone copy takes over', why: 'It was in the same region, so it went dark too.' },
        { text: 'The shop is down: every copy was in the dark region', correct: true, why: 'To survive a region outage, a copy has to live in another region.' },
        { text: 'Only the last half second is lost', why: 'Nothing outside the region has the orders, so nothing can take over.' },
        { text: 'Sync copies survive power cuts', why: 'Sync is about when orders are copied, not where.' },
      ],
    },
    {
      tag: '+ far and sync',
      q: <>A <b>sync</b> copy in another region adds about <b>80 ms</b> (the trip plus its own work). Orders took 65 ms. What happens?</>,
      options: [
        { text: 'Orders take about 145 ms, and nothing is lost even in a region outage', correct: true, why: 'Every order waits for the far copy, which always has everything.' },
        { text: 'Orders still take 65 ms', why: 'Sync means waiting for the copy, every time.' },
        { text: 'Orders take 65 ms, but 80 ms of orders are lost', why: 'That mixes up time and lost orders. A sync copy loses nothing.' },
        { text: 'The far copy slows down only reads', why: 'It slows down writes: each one waits for the far copy.' },
      ],
    },
    {
      tag: '+ a tight limit',
      q: <>Your limit drops to <b>100 ms</b> per order. Which setup loses nothing in a crash, and stays up in a region outage (a second or two of loss is fine)?</>,
      options: [
        { text: 'A sync region copy', why: 'About 145 ms: over the new limit.' },
        { text: 'A sync zone copy plus an async region copy', correct: true, why: 'Orders take about 80 ms; a crash loses nothing; a region outage loses a second or two.' },
        { text: 'An async zone copy', why: 'A crash loses its last half second, and a region outage takes it too.' },
        { text: 'Two async region copies', why: 'Fast, but a crash still loses the orders they hadn’t received yet.' },
      ],
    },
  ],
}
