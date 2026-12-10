import type { Area, CaseEvent, NodeSpec, Topology } from '../sim/types'
import type { TrafficCase } from '../sim/runner'
import { designCost } from './designs'
import { burst, fmt, steadyExamples } from './shop'
import type { Design, Lesson, PartDef } from './types'

const BUDGET = 300
const MAX_MS = 150
const CAP = 4000
const STANDBYS = {
  zoneBSmall: { name: 'Small standby in Zone B (same city)', short: 'Zone B (small)', netMs: 25, price: 140, cap: 2000 },
  zoneBMid: { name: 'Medium standby in Zone B (same city)', short: 'Zone B (medium)', netMs: 25, price: 210, cap: 3500 },
  zoneC: { name: 'Medium standby in Zone C (same city)', short: 'Zone C', netMs: 35, price: 225, cap: 3500 },
  zoneB: { name: 'Full-size standby in Zone B (same city)', short: 'Zone B', netMs: 25, price: 250, cap: 4000 },
  nearRegion: { name: 'Full-size standby in the next region (neighbouring state)', short: 'Next region', netMs: 120, price: 170, cap: 4000 },
  farRegion: { name: 'Full-size standby in another region (overseas)', short: 'Overseas', netMs: 220, price: 150, cap: 4000 },
} as const
type StandbyId = keyof typeof STANDBYS
const IDS = Object.keys(STANDBYS) as StandbyId[]

const parts: PartDef[] = IDS.map(id => ({
  type: 'count' as const, id, icon: '🏢', label: STANDBYS[id].name, spec: `$${STANDBYS[id].price}/mo · ~${fmt(STANDBYS[id].cap)} req/s · ${STANDBYS[id].netMs} ms from shoppers`, price: STANDBYS[id].price, max: 1,
}))

const standbyOf = (d: Design): StandbyId | undefined => IDS.find(id => Number(d[id]) > 0)

/** Shoppers → the main server in Zone A; if it's known dead, the standby (if any). */
function shop(standby?: StandbyId): Topology {
  const main: NodeSpec = { id: 'main', kind: 'server', col: 1, label: 'Main · Zone A', capacity: CAP, color: '#3b82f6', netMs: 20, y: standby ? 135 : undefined }
  const nodes: NodeSpec[] = [{ id: 'shop', kind: 'shoppers', col: 0, label: 'Shoppers', to: standby ? ['main', 'standby'] : ['main'] }, main]
  if (standby) nodes.push({ id: 'standby', kind: 'server', col: 1, label: `Standby · ${STANDBYS[standby].short}`, capacity: STANDBYS[standby].cap, color: '#14b8a6', netMs: STANDBYS[standby].netMs, y: 290 })
  return { colX: [130, 470], nodes, areas: areas(standby) }
}

/** Zones as coloured buildings inside your city; a region is a separate box further away (overseas: across an ocean). */
function areas(standby?: StandbyId): Area[] {
  const zoneA: Area = { id: 'zA', label: 'Zone A', tone: 'zoneA', around: ['main'], darkWhen: 'main' }
  if (!standby) {
    // only Zone A is used: the other buildings in the city stand empty
    return [
      { id: 'city', label: 'Your city', tone: 'city', around: ['zC', 'zA', 'zB'] },
      { id: 'zC', label: 'Zone C', tone: 'zoneC', note: 'empty', rect: { x: 396, y: 66, w: 175, h: 70 } },
      zoneA,
      { id: 'zB', label: 'Zone B', tone: 'zoneB', note: 'empty', rect: { x: 396, y: 280, w: 175, h: 70 } },
    ]
  }
  if (standby === 'nearRegion' || standby === 'farRegion') {
    const far = standby === 'farRegion'
    return [
      { id: 'city', label: 'Your city', tone: 'city', around: ['zA'] },
      zoneA,
      { id: 'away', label: far ? 'Overseas region' : 'Next region · neighbouring state', tone: far ? 'overseas' : 'region', around: ['standby'], ...(far ? { ocean: 'above' as const } : {}) },
    ]
  }
  const inC = standby === 'zoneC'
  return [
    { id: 'city', label: 'Your city', tone: 'city', around: ['zA', 'zS'] },
    zoneA,
    { id: 'zS', label: inC ? 'Zone C' : 'Zone B', tone: inC ? 'zoneC' : 'zoneB', around: ['standby'] },
  ]
}
const topology = (d: Design) => shop(standbyOf(d))

const outage: CaseEvent[] = [{ at: 2, kind: 'kill', node: 'main' }]
const ramp = (v: number) => (t: number) => Math.min(v, v * t)
const hidden: TrafficCase[] = [
  { name: 'Normal day', desc: '1,500 req/s', need: 1500, at: ramp(1500), dur: 5, from: 1.5 },
  { name: 'Busy evening', desc: '2,400 req/s wobbling up to 2,640', need: 2640, at: t => Math.min(1, t) * 2400 * burst(t), dur: 7, from: 1.5 },
  { name: 'Power cut in Zone A', desc: '1,500 req/s; Zone A goes dark (measured once traffic has moved)', need: 1500, at: ramp(1500), dur: 11, from: 4.5, events: outage },
  { name: 'Power cut at peak', desc: '2,400 req/s; Zone A goes dark (measured once traffic has moved)', need: 2400, at: ramp(2400), dur: 11, from: 4.5, events: outage },
]

export const zones: Lesson = {
  id: 'zones',
  section: 'going-further',
  order: 14,
  kicker: 'LESSON 14 // GOING FURTHER',
  title: 'Zones & Regions',
  lede: 'Where your backup lives matters as much as having one.',
  command: './learn zones',
  times: ['~1 min', '~3 min', '~3 min', '~2 min', '~3 min', '~2 min'],
  difficulty: 3,
  brief: { job: 'Up to 2,400 req/s while zone A may go dark. Replies under 150 ms, within $300/month.' },

  problem: {
    text: (
      <>
        <p>
          Your shop runs on one big server in a data centre near your shoppers: replies take about <b>70 ms</b>. Cloud providers split each city into{' '}
          <b>zones</b>: separate buildings with their own power and network.
        </p>
        <p>
          Everything you own is in <b>Zone A</b>. Watch what happens when that building loses power.
        </p>
      </>
    ),
    brokenText: (
      <>
        💥 <b>The whole shop is gone.</b> One power cut in one building took everything with it.
        <br />
        <br />
        A standby server would help. But where should it live?
      </>
    ),
    topology: shop(),
    events: outage.map(e => ({ ...e, at: 4 })),
    slider: { min: 500, max: 5000, step: 100, start: 1500 },
    breakAt: { failPct: 0.08, forSeconds: 1 },
  },

  learn: [
    {
      title: 'Zones',
      text: (
        <>
          An <b>availability zone</b> is a separate data centre in the same city: its own power, cooling and network, a few kilometres away.
          Zones rarely fail together, and they’re close enough that the extra distance costs just a few milliseconds.
        </>
      ),
      topology: shop('zoneB'),
      traffic: 1500,
    },
    {
      title: 'Failing over to Zone B',
      text: (
        <>
          When Zone A goes dark, the health check notices in about 1.6 seconds and sends shoppers to the standby in <b>Zone B</b>. Replies stay
          fast, because Zone B is just across town. The standby also has to be <b>big enough</b>: after the switch it carries everything Zone A was carrying, even at the busiest moment.
        </>
      ),
      topology: shop('zoneB'),
      traffic: 1500,
      events: [{ at: 2.5, kind: 'kill', node: 'main' }],
      replayLabel: 'Replay the power cut',
    },
    {
      title: 'Regions',
      text: (
        <>
          A <b>region</b> is a different city, often a different continent. A standby overseas costs a little less here and survives even a disaster that
          takes out a whole city. But every request now crosses an ocean: replies jump to about <b>270 ms</b>.
        </>
      ),
      topology: shop('farRegion'),
      traffic: 1500,
      events: [{ at: 2.5, kind: 'kill', node: 'main' }],
      replayLabel: 'Replay the power cut',
    },
    {
      title: 'Up, but too slow',
      text: (
        <>
          After the overseas failover nothing fails, but the shop is slow, and slow shops lose shoppers. Your promise here is replies under{' '}
          <b>{MAX_MS} ms</b>, even during an outage.
        </>
      ),
      topology: shop('farRegion'),
      traffic: 1500,
      events: [{ at: 1, kind: 'kill', node: 'main' }],
      replayLabel: 'Replay',
    },
    {
      title: 'Zones for everyday, regions for disasters',
      text: (
        <>
          Big companies use both: a standby in another <b>zone</b> for everyday failures (power, network, a broken rack), and copies in another{' '}
          <b>region</b> for rare city-wide disasters, accepting slower replies in that case. Often the database is copied too, so the standby has
          the same data.
        </>
      ),
      topology: shop('zoneB'),
      traffic: 2400,
    },
    {
      title: 'Recap',
      text: (
        <>
          A <b>zone</b> is a separate building nearby; a <b>region</b> is a far-away city. Failing over within the region keeps replies fast;
          failing over to another region survives more but is slower. Pick based on what you’re protecting against <b>and</b> how fast you promised
          to be.
        </>
      ),
      topology: shop('zoneB'),
      traffic: 1500,
    },
  ],

  build: {
    task: (
      <>
        <b>The job.</b> Up to <b>2,400 req/s</b> with wobbles. Zone A may lose power at any time. The main server handles about <b>{fmt(CAP)}</b>; standbys come in several sizes.
        <br />
        Keep failed requests under <b>2%</b> <b>and</b> average replies under <b>{MAX_MS} ms</b>, including after an outage, within{' '}
        <b>${BUDGET}/month</b> for the standby.
      </>
    ),
    budget: BUDGET,
    parts,
    start: { zoneBSmall: 0, zoneBMid: 0, zoneC: 0, zoneB: 0, nearRegion: 0, farRegion: 0 },
    group: { parts: IDS, max: 1 },
    topology,
    isEmpty: () => false,
    describe: d => {
      const s = standbyOf(d)
      return `${s ? STANDBYS[s].name.toLowerCase() : 'no standby'} · $${designCost(parts, d)}/mo`
    },
    practice: { min: 100, max: 500, step: 100, start: 300, note: 'Practice runs have no power cuts: only the hidden cases do.' },
    examples: steadyExamples([200, 300, 500]),
  },

  submit: {
    cases: hidden,
    maxFailPct: 0.02,
    maxMs: MAX_MS,
    seed: 14,
    best: { zoneBSmall: 0, zoneBMid: 1, zoneC: 0, zoneB: 0, nearRegion: 0, farRegion: 0 },
    hint: (d, failedAt, r) => {
      const s = standbyOf(d)
      if (!s) return <>When Zone A lost power there was nowhere else to send shoppers, so every request failed.</>
      if (r.failPct >= 0.02)
        return (
          <>
            After the power cut all traffic went to the standby, which handles about <b>{fmt(STANDBYS[s].cap)} req/s</b>. This case sends{' '}
            <b>{fmt(hidden[failedAt].need)}</b>, so the rest was dropped.
          </>
        )
      return (
        <>
          Shoppers were moved to the {STANDBYS[s].short} standby, and nothing failed, but replies averaged about <b>{fmt(r.ms ?? 0)} ms</b>; the
          promise is {MAX_MS} ms. Every request now travels {STANDBYS[s].netMs} ms.
        </>
      )
    },
  },

  math: {
    intro: <>Add up a reply’s journey for each standby, then check it against the promise.</>,
    scenario: (
      <>
        🏢 Every reply has <b>40 ms</b> of basic network time plus about <b>12 ms</b> of work · Zone A adds <b>20 ms</b> · Zone B adds{' '}
        <b>25 ms</b> (<b>$140</b> for 2,000 req/s, <b>$210</b> for 3,500, <b>$250</b> for 4,000) · Zone C adds <b>35 ms</b> ($225, 3,500 req/s) · the next region adds <b>120 ms</b> ($170) · overseas adds <b>220 ms</b>{' '}
        ($150) · promise: under <b>{MAX_MS} ms</b> · peak outage <b>2,400 req/s</b> · budget <b>${BUDGET}/mo</b>.
      </>
    ),
    rows: [
      {
        id: 'normal', label: 'Reply time on a normal day', formula: '40 + 12 + 20', unit: 'ms', answer: 72, accept: v => v >= 67 && v <= 77,
        hint: () => 'Basic network time, the work, and Zone A’s distance.',
      },
      {
        id: 'zoneB', label: 'After failing over to Zone B', formula: '40 + 12 + 25', unit: 'ms', answer: 77, accept: v => v >= 72 && v <= 82,
        hint: () => 'Same sum with Zone B’s 25 ms.', note: 'Under 150 ✓',
      },
      {
        id: 'far', label: 'After failing over overseas', formula: '40 + 12 + 220', unit: 'ms', answer: 272, accept: v => v >= 267 && v <= 277,
        hint: () => 'Same sum with the overseas 220 ms.', note: 'Over 150 ✗',
      },
      {
        id: 'near', label: 'After failing over to the next region', formula: '40 + 12 + 120', unit: 'ms', answer: 172, accept: v => v >= 167 && v <= 177,
        hint: () => 'Same sum with the next region’s 120 ms.', note: 'Over 150 ✗: only the same city works',
      },
      {
        id: 'cap', label: 'Capacity the standby needs at the peak outage', formula: 'the peak that Zone A was carrying', unit: 'req/s', answer: 2400, accept: v => v >= 2400 && v <= 2700,
        hint: () => 'The power cut at peak moves all 2,400 req/s to the standby.', note: 'The 2,000 standby is too small ✗; 3,500 covers it with room to spare ✓',
      },
      {
        id: 'cost', label: 'Monthly cost', formula: 'the cheapest same-city standby of 3,500 req/s or more', unit: '$', answer: 210, accept: v => v === 210,
        hint: () => 'Zone B at 3,500 req/s is $210; Zone C is $225; the full-size one is $250.', note: 'The cheapest design that passes ✓',
      },
    ],
    plan: { zoneBSmall: 0, zoneBMid: 1, zoneC: 0, zoneB: 0, nearRegion: 0, farRegion: 0 },
    planText: 'A medium (3,500 req/s) standby in Zone B, $210/mo: same city, and big enough for the peak.',
  },

  quiz: [
    {
      tag: 'Basics',
      q: <>What is an availability zone?</>,
      options: [
        { text: 'A country where your app is allowed', why: 'That’s about laws, not data centres.' },
        { text: 'A separate data centre nearby, with its own power and network', correct: true, why: 'Zones in the same city fail independently but are only milliseconds apart.' },
        { text: 'The part of a server that’s switched on', why: 'Zones are whole buildings.' },
        { text: 'A backup tape', why: 'A zone runs live servers.' },
      ],
    },
    {
      tag: 'Trade-off',
      q: <>Why might failing over to another <b>region</b> break a 150 ms promise?</>,
      options: [
        { text: 'Servers in other regions are slower machines', why: 'The machines are the same; the distance isn’t.' },
        { text: 'Every request has to travel much farther', correct: true, why: 'Crossing an ocean adds hundreds of milliseconds there and back.' },
        { text: 'Regions don’t have load balancers', why: 'They do. Distance is the problem.' },
        { text: 'It doesn’t; regions are always fast', why: 'Distance always costs time.' },
      ],
    },
    {
      tag: 'When',
      q: <>Which failure does a standby in another <b>zone</b> <b>not</b> protect you from?</>,
      options: [
        { text: 'A power cut in one building', why: 'That’s exactly what a second zone covers.' },
        { text: 'A broken network switch in one data centre', why: 'Another zone has its own network.' },
        { text: 'A disaster that takes out the whole city', correct: true, why: 'Both zones are in that city. For that you need another region.' },
        { text: 'A single server crashing', why: 'The standby takes over in that case too.' },
      ],
    },
    {
      tag: 'Math',
      q: <>Basic network time is <b>40 ms</b>, work is <b>20 ms</b>, and the standby is <b>180 ms</b> away. What’s the reply time after failover?</>,
      options: [
        { text: '180 ms', why: 'Add the basic network time and the work too.' },
        { text: '240 ms', correct: true, why: '40 + 20 + 180 = 240 ms.' },
        { text: '60 ms', why: 'That leaves out the standby’s distance.' },
        { text: '220 ms', why: 'Don’t forget the 20 ms of work.' },
      ],
    },
  ],
}
