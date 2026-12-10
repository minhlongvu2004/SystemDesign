import type { NodeSpec, Topology } from '../sim/types'
import type { TrafficCase } from '../sim/runner'
import { designCost } from './designs'
import { burst, fmt, steadyExamples } from './shop'
import type { Design, Lesson, PartDef } from './types'

const BUDGET = 600
const PRIMARY = { normal: 1000, big: 1800 }
const REPLICA_CAP = 800
const LARGE_CAP = 1600
const WRITES = 0.1

const parts: PartDef[] = [
  { type: 'count', id: 'replicas', icon: '🛢', label: 'Read replica', spec: `$150/mo · ~${REPLICA_CAP} reads/s`, price: 150, max: 4 },
  { type: 'count', id: 'largeReplicas', icon: '🛢', label: 'Large read replica', spec: `$280/mo · ~${LARGE_CAP} reads/s`, price: 280, max: 4 },
  { type: 'toggle', id: 'bigPrimary', icon: '🗄', label: 'Bigger primary database', spec: `+$400/mo · ${fmt(PRIMARY.big)} req/s instead of ${fmt(PRIMARY.normal)}`, price: 400 },
]

/** Shoppers → web server → writes to the primary; reads to replicas behind a read balancer (or the primary if there are none). */
function shop(replicaList: number | number[], o: { big?: boolean; writeShare?: number } = {}): Topology {
  const caps = typeof replicaList === 'number' ? Array<number>(replicaList).fill(REPLICA_CAP) : replicaList
  const replicas = caps.length
  const ids = caps.map((_, i) => `r${i}`)
  const nodes: NodeSpec[] = [
    { id: 'shop', kind: 'shoppers', col: 0, label: 'Shoppers', to: ['web'], writeShare: o.writeShare ?? WRITES },
    { id: 'web', kind: 'server', col: 1, label: 'Web server', capacity: 6000, color: '#3b82f6', to: replicas ? ['lb'] : ['db'], writeTo: 'db' },
    ...(replicas ? [{ id: 'lb', kind: 'balancer' as const, col: 2, label: 'Read balancer', rule: 'least' as const, to: ids }] : []),
    { id: 'db', kind: 'database', col: 3, label: o.big ? 'Big primary' : 'Primary DB', capacity: o.big ? PRIMARY.big : PRIMARY.normal, color: '#8b5cf6', tag: { text: replicas ? '✎ every write' : '✎ every write and read' } },
    ...ids.map((id, i) => ({ id, kind: 'database' as const, col: 3, label: `${caps[i] > REPLICA_CAP ? 'Large replica' : 'Replica'} ${i + 1}`, capacity: caps[i], color: '#a78bfa', tag: { text: 'reads only' } })),
  ]
  return { colX: [70, 230, 430, 640], nodes }
}
/** Large replicas first. */
const replicaCaps = (d: Design) => [...Array(Number(d.largeReplicas ?? 0)).fill(LARGE_CAP), ...Array(Number(d.replicas)).fill(REPLICA_CAP)] as number[]
const topology = (d: Design) => shop(replicaCaps(d), { big: d.bigPrimary === true })

const ramp = (v: number) => (t: number) => Math.min(v, v * t)
const hidden: TrafficCase[] = [
  { name: 'Normal day', desc: '1,000 req/s, 10% writes', need: 1000, at: ramp(1000), dur: 5, from: 1.5 },
  { name: 'Busy afternoon', desc: '1,600 req/s, 10% writes', need: 1600, at: ramp(1600), dur: 6, from: 1.5 },
  { name: 'Evening peak', desc: '2,100 req/s wobbling up to 2,310, 10% writes', need: 2310, at: t => Math.min(1, t) * 2100 * burst(t), dur: 11, from: 2 },
  { name: 'Checkout rush', desc: '1,500 req/s, 40% writes (everyone is paying)', need: 1500, at: ramp(1500), dur: 6, from: 1.5, writeShare: 0.4 },
]

export const readReplicas: Lesson = {
  id: 'read-replicas',
  section: 'going-further',
  order: 9,
  kicker: 'LESSON 09 // GOING FURTHER',
  title: 'Read Replicas',
  lede: 'Most requests only look. Give the lookers their own copies of the database.',
  command: './learn read_replicas',
  times: ['~1 min', '~3 min', '~3 min', '~2 min', '~3 min', '~2 min'],
  difficulty: 2,
  brief: { job: 'Up to 2,100 req/s and a 40% write rush on a primary that handles 1,000. Stay within $600/month.' },

  problem: {
    text: (
      <>
        <p>
          Your web server is fast, but every request ends up at the <b>database</b>, which handles about <b>1,000 req/s</b>. Some requests{' '}
          <b>change</b> data (an order, a review); those are <b>writes</b>. Most just <b>look</b> at it; those are <b>reads</b>.
        </p>
        <p>
          <b>Drag the traffic up.</b>
        </p>
      </>
    ),
    brokenText: (
      <>
        💥 <b>The database is the bottleneck again.</b> Nine in ten of these requests only read, yet they all queue up at the same machine.
        <br />
        <br />
        Reads don’t change anything. Could another machine answer them?
      </>
    ),
    topology: shop(0),
    slider: { min: 200, max: 3000, step: 100, start: 500 },
    breakAt: { failPct: 0.08, forSeconds: 1 },
  },

  learn: [
    {
      title: 'Most requests only read',
      text: (
        <>
          Browsing, searching and opening product pages are <b>reads</b>. Placing an order or posting a review are <b>writes</b>. In most shops
          about <b>90%</b> of database requests are reads. The curved line shows the path writes take.
        </>
      ),
      topology: shop(0),
      traffic: 600,
    },
    {
      title: 'One database, one limit',
      text: (
        <>
          At <b>1,200 req/s</b> the single database is past its limit. You could buy a bigger one, but big databases are among the most expensive
          machines you can rent, and they have a ceiling too.
        </>
      ),
      topology: shop(0),
      traffic: 1200,
    },
    {
      title: 'Read replicas',
      text: (
        <>
          A <b>read replica</b> is a copy of the database that answers reads. The main database, the <b>primary</b>, sends every change to its
          replicas (<b>replication</b>). A read balancer spreads reads across the replicas; writes still go to the primary.
        </>
      ),
      topology: shop(2),
      traffic: 1200,
    },
    {
      title: 'Replicas don’t help writes',
      text: (
        <>
          Every write must happen on the primary, so the copies stay identical. When most requests are writes (here <b>80%</b>), replicas sit
          around while the primary drowns. Replicas only help when reads are the heavy part.
        </>
      ),
      topology: shop(2, { writeShare: 0.8 }),
      traffic: 1500,
    },
    {
      title: 'Copies run a moment behind',
      text: (
        <>
          Replication takes a moment. Right after a shopper posts a review, a replica may not have it yet: <b>replication lag</b>. Usually it’s a
          fraction of a second. Real systems send a shopper’s own reads to the primary right after they write something, so they always see their
          own changes.
        </>
      ),
      topology: shop(3),
      traffic: 1500,
    },
    {
      title: 'Recap',
      text: (
        <>
          Split <b>reads</b> from <b>writes</b>. Writes go to the <b>primary</b>; reads spread across <b>read replicas</b> that copy it. More
          replicas, more read capacity. Writes still all land on one machine, and copies can lag a little.
        </>
      ),
      topology: shop(3),
      traffic: 1800,
    },
  ],

  build: {
    task: (
      <>
        <b>The job.</b> Up to <b>2,100 req/s</b> with bursts, 10% of them writes, plus a checkout rush where <b>40%</b> are writes. The primary
        handles <b>1,000 req/s</b>.
        <br />
        Keep failed requests under <b>2%</b>, within <b>${BUDGET}/month</b>.
      </>
    ),
    budget: BUDGET,
    parts,
    group: { parts: ['replicas', 'largeReplicas'], max: 4 },
    start: { replicas: 0, largeReplicas: 0, bigPrimary: false },
    topology,
    isEmpty: () => false,
    describe: d => {
      const m = Number(d.replicas), l = Number(d.largeReplicas ?? 0)
      const counts = [m ? `${m} replica${m === 1 ? '' : 's'}` : '', l ? `${l} large replica${l === 1 ? '' : 's'}` : ''].filter(Boolean).join(' + ') || '0 replicas'
      return `${d.bigPrimary ? 'big primary' : 'primary'} + ${counts} · $${designCost(parts, d)}/mo`
    },
    practice: { min: 100, max: 500, step: 100, start: 300, note: 'Your load-testing tool only goes up to 500 req/s.' },
    examples: steadyExamples([200, 300, 500]),
  },

  submit: {
    cases: hidden,
    maxFailPct: 0.02,
    seed: 9,
    best: { replicas: 1, largeReplicas: 1, bigPrimary: false },
    hint: (d, failedAt) => {
      const c = hidden[failedAt], caps = replicaCaps(d), n = caps.length, ws = c.writeShare ?? WRITES
      const primary = d.bigPrimary ? PRIMARY.big : PRIMARY.normal
      if (!n)
        return (
          <>
            Every request, reads and writes, went to the primary database, which handles about <b>{fmt(primary)} req/s</b>. This case sends{' '}
            <b>{fmt(c.need)}</b>.
          </>
        )
      const reads = c.need * (1 - ws), writes = c.need * ws
      if (writes > primary * 0.85)
        return (
          <>
            About <b>{fmt(writes)} writes per second</b> went to the primary, which handles about {fmt(primary)}. Replicas can’t take writes.
          </>
        )
      return (
        <>
          About <b>{fmt(reads)} reads per second</b> went to your {n} replica{n === 1 ? '' : 's'}, which handle about{' '}
          <b>{fmt(caps.reduce((a, x) => a + x, 0))}</b> together.
        </>
      )
    },
  },

  math: {
    intro: <>Split the traffic into reads and writes, then size each side on its own.</>,
    scenario: (
      <>
        🛢 Peak <b>2,310 req/s</b> with bursts · <b>10%</b> writes · checkout rush <b>1,500 req/s</b> with <b>40%</b> writes · primary{' '}
        <b>1,000 req/s</b> · a replica handles <b>{REPLICA_CAP} reads/s</b> for <b>$150</b>, a large one <b>{fmt(LARGE_CAP)} for $280</b> · at most <b>4</b> of either · budget <b>${BUDGET}/mo</b>.
      </>
    ),
    rows: [
      {
        id: 'reads', label: 'Reads at peak', formula: '2,310 × 0.9', unit: 'req/s', answer: 2079, accept: v => v === 2079,
        hint: () => '90% of requests are reads.',
      },
      {
        id: 'perK', label: 'Large replica: price per 1,000 reads/s', formula: '$280 ÷ 1.6', unit: '$', answer: 175, accept: v => v >= 174 && v <= 176,
        hint: () => 'It handles 1,600 reads/s for $280. Divide by 1.6.', note: 'The normal replica is $150 ÷ 0.8 = $187.50 per 1,000: the large one is the better deal ✓',
      },
      {
        id: 'left', label: 'Reads still uncovered after one large replica', formula: '2,079 − 1,600', unit: 'req/s', answer: 479, accept: v => v === 479,
        hint: () => 'The large replica takes 1,600 of the 2,079 reads.',
      },
      {
        id: 'peakWrites', label: 'Writes at peak', formula: '2,310 × 0.1', unit: 'req/s', answer: 231, accept: v => v === 231,
        hint: () => '10% of requests are writes.', note: 'Easy for the primary ✓',
      },
      {
        id: 'rushWrites', label: 'Writes in the checkout rush', formula: '1,500 × 0.4', unit: 'req/s', answer: 600, accept: v => v === 600,
        hint: () => '40% of 1,500.', note: 'Under the primary’s 1,000 ✓',
      },
      {
        id: 'cost', label: 'Monthly cost', formula: '1 large ($280) + 1 normal ($150)', unit: '$', answer: 430, accept: v => v === 430,
        hint: () => 'One large replica for the bulk of the reads, and one normal replica for the 479 left over.', note: 'The cheapest design that passes. Three normal replicas pass too, for $450 ✓',
      },
    ],
    plan: { replicas: 1, largeReplicas: 1, bigPrimary: false },
    planText: '1 large read replica + 1 normal one (2,400 reads/s together), $430/mo.',
  },

  quiz: [
    {
      tag: 'Basics',
      q: <>What is a read replica?</>,
      options: [
        { text: 'A backup you restore after a crash', why: 'Backups sit unused until disaster. A replica is live and answers reads all the time.' },
        { text: 'A live copy of the database that answers reads', correct: true, why: 'It copies every change from the primary and serves reads, taking load off it.' },
        { text: 'A faster primary', why: 'There’s still one primary. Replicas sit beside it.' },
        { text: 'A cache in front of the web server', why: 'A cache keeps a few popular answers. A replica is a full copy of the database.' },
      ],
    },
    {
      tag: 'Math',
      q: <>Traffic is <b>1,000 req/s</b> and <b>90%</b> are reads. With replicas in place, how much reaches the primary?</>,
      options: [
        { text: '1,000 req/s', why: 'With replicas, reads no longer go to the primary.' },
        { text: '900 req/s', why: 'That’s the reads, which go to the replicas.' },
        { text: '100 req/s', correct: true, why: 'Only writes, 10% of 1,000, must go to the primary.' },
        { text: '0 req/s', why: 'Writes always go to the primary.' },
      ],
    },
    {
      tag: 'When it helps',
      q: <>A logging service receives <b>95% writes</b>. Will read replicas fix its overloaded database?</>,
      options: [
        { text: 'Yes, add as many as possible', why: 'Every write still has to go to the primary. More replicas don’t touch that.' },
        { text: 'No: writes all go to the primary, so replicas barely help', correct: true, why: 'Replicas scale reads. A write-heavy system needs something else, like splitting the data (sharding).' },
        { text: 'Yes, but only two', why: 'The number doesn’t matter: replicas don’t take writes.' },
        { text: 'Only if they’re far away', why: 'Distance has nothing to do with it.' },
      ],
    },
    {
      tag: 'Lag',
      q: <>A shopper posts a review, reloads the page, and the review isn’t there. A second later it appears. Why?</>,
      options: [
        { text: 'The review was lost, then found', why: 'It was never lost; it was on the primary all along.' },
        { text: 'The reload read from a replica that hadn’t copied the change yet', correct: true, why: 'That’s replication lag. Sending a shopper’s reads to the primary just after they write hides it.' },
        { text: 'The cache was full', why: 'There’s no cache here. The replica was just a moment behind.' },
        { text: 'The shopper’s internet is slow', why: 'The review shows up later because the replica lagged, not the shopper’s connection.' },
      ],
    },
  ],
}
