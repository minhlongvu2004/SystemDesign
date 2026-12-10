import type { NodeSpec, Topology } from '../sim/types'
import type { TrafficCase } from '../sim/runner'
import { designCost } from './designs'
import { burst, fmt, steadyExamples } from './shop'
import type { Design, Lesson, PartDef } from './types'

const BUDGET = 400
const SHARD_CAP = 1000
const BIG_SHARD_CAP = 1500
const EXTRA_PRICE = 120
const BIG_PRICE = 150

type Key = 'id' | 'country' | 'date' | 'surname'
const KEYS: Record<Key, string> = { id: 'Customer ID (shuffled)', country: 'Country', date: 'Order date', surname: 'Surname initial' }

/** The share of requests each shard owns, for a shard key and a number of shards. */
export function shares(key: Key, n: number): number[] {
  if (n <= 1) return [1]
  if (key === 'id') return Array.from({ length: n }, () => 1 / n)
  if (key === 'surname') return ({ 2: [0.6, 0.4], 3: [0.5, 0.3, 0.2], 4: [0.34, 0.26, 0.22, 0.18] } as Record<number, number[]>)[n]
  if (key === 'country') return ({ 2: [0.62, 0.38], 3: [0.52, 0.27, 0.21], 4: [0.46, 0.22, 0.18, 0.14] } as Record<number, number[]>)[n]
  return [0.88, ...Array.from({ length: n - 1 }, () => 0.12 / (n - 1))]
}

const parts: PartDef[] = [
  { type: 'count', id: 'extra', icon: '🛢', label: 'Extra shard', spec: `$${EXTRA_PRICE}/mo · another database, ~${fmt(SHARD_CAP)} req/s`, price: EXTRA_PRICE, max: 3 },
  { type: 'toggle', id: 'bigShards', icon: '🗄', label: 'Bigger databases', spec: `+$${BIG_PRICE}/mo · every shard handles ~${fmt(BIG_SHARD_CAP)} req/s`, price: BIG_PRICE },
  { type: 'choice', id: 'key', label: 'Split the data by', options: (Object.keys(KEYS) as Key[]).map(value => ({ value, label: KEYS[value] })) },
]

/** Shoppers → web server → one database, or a router that sends each request to the shard that owns its data. */
function shop(n: number, key: Key = 'id', cap = SHARD_CAP): Topology {
  const ids = Array.from({ length: n }, (_, i) => `s${i}`)
  const web: NodeSpec = { id: 'web', kind: 'server', col: 1, label: 'Web server', capacity: 8000, color: '#3b82f6', to: [n > 1 ? 'router' : 's0'] }
  return {
    colX: [70, 230, 430, 640],
    nodes: [
      { id: 'shop', kind: 'shoppers', col: 0, label: 'Shoppers', to: ['web'] },
      web,
      ...(n > 1 ? [{ id: 'router', kind: 'balancer' as const, col: 2, label: 'Router', rule: 'key' as const, shares: shares(key, n), to: ids }] : []),
      ...ids.map((id, i) => ({
        id, kind: 'database' as const, col: 3, label: n > 1 ? `Shard ${i + 1}` : 'Orders DB', capacity: cap, color: '#8b5cf6',
        tag: { text: n > 1 ? `📦 ${Math.round(shares(key, n)[i] * 100)}% of orders` : '📦 every order' },
      })),
    ],
  }
}
const count = (d: Design) => 1 + Number(d.extra)
const capOf = (d: Design) => (d.bigShards ? BIG_SHARD_CAP : SHARD_CAP)
const topology = (d: Design) => shop(count(d), d.key as Key, capOf(d))

const ramp = (v: number) => (t: number) => Math.min(v, v * t)
const hidden: TrafficCase[] = [
  { name: 'Quiet day', desc: '700 orders/s', need: 700, at: ramp(700), dur: 5, from: 1.5 },
  { name: 'Busy day', desc: '1,500 orders/s', need: 1500, at: ramp(1500), dur: 6, from: 1.5 },
  { name: 'Sale', desc: '2,100 orders/s wobbling up to 2,310', need: 2310, at: t => Math.min(1, t) * 2100 * burst(t), dur: 7, from: 1.5 },
  { name: 'Year-end peak', desc: '2,400 orders/s for a long stretch', need: 2400, at: ramp(2400), dur: 16, from: 2 },
]

export const sharding: Lesson = {
  id: 'sharding',
  section: 'going-further',
  order: 10,
  kicker: 'LESSON 10 // GOING FURTHER',
  title: 'Sharding',
  lede: 'When one database can’t keep up with the writes, split the data itself.',
  command: './learn sharding',
  times: ['~1 min', '~3 min', '~3 min', '~2 min', '~3 min', '~2 min'],
  difficulty: 3,
  brief: { job: 'Up to 2,400 orders/s, and each database handles about 1,000. Stay within $400/month.' },

  problem: {
    text: (
      <>
        <p>
          Your shop takes orders all day. Every order is a <b>write</b>: it has to be saved in the orders database, which handles about{' '}
          <b>{fmt(SHARD_CAP)} orders a second</b>. Read replicas won’t help here, because each write still has to land on the main database.
        </p>
        <p>
          <b>Drag the traffic up.</b>
        </p>
      </>
    ),
    brokenText: (
      <>
        💥 <b>The orders database is drowning.</b> Every order goes to one machine, and copies can’t share the writing.
        <br />
        <br />
        What if each database only kept <b>some</b> of the orders?
      </>
    ),
    topology: shop(1),
    slider: { min: 200, max: 3000, step: 100, start: 500 },
    breakAt: { failPct: 0.08, forSeconds: 1 },
  },

  learn: [
    {
      title: 'One database, all the writes',
      text: (
        <>
          A replica copies <b>everything</b>, so every write still happens on every copy. To spread writes, each database has to own a
          different part of the data.
        </>
      ),
      topology: shop(1),
      traffic: 800,
    },
    {
      title: 'Shards',
      text: (
        <>
          <b>Sharding</b> splits the data into pieces called <b>shards</b>, each on its own database. A <b>router</b> looks at each request and
          sends it to the shard that owns that data. Three shards, three times the writes.
        </>
      ),
      topology: shop(3, 'id'),
      traffic: 2000,
    },
    {
      title: 'The shard key',
      text: (
        <>
          The router needs a rule: the <b>shard key</b>. Split orders by <b>country</b>, and the home country, where half your shoppers live,
          lands on one shard. At <b>2,400 orders/s</b> that’s about 1,250 a second for one database. That shard is overloaded while the others have
          room to spare. A lopsided shard is called a <b>hot shard</b>.
        </>
      ),
      topology: shop(3, 'country'),
      traffic: 2400,
    },
    {
      title: 'Keys that pile up',
      text: (
        <>
          Split by <b>order date</b>, and every new order has today’s date, so they all go to the same shard. Old shards hold history and sit
          almost idle. A good key spreads <b>today’s</b> traffic evenly.
        </>
      ),
      topology: shop(3, 'date'),
      traffic: 2000,
    },
    {
      title: 'Shuffle the key',
      text: (
        <>
          Split by <b>customer ID</b>, run through a <b>hash</b> (a formula that turns an ID into a scrambled number), and customers spread evenly
          across shards. Even then, one huge customer can make their shard hot, so watch your biggest users. A key that looks fair can still be lopsided: surnames starting with S, M or C are far more common than Q or X, so splitting by <b>surname initial</b> makes some shards busier than others. (Buying bigger databases is the other way out, but it has a ceiling and often costs more than one more shard.)
        </>
      ),
      topology: shop(3, 'id'),
      traffic: 2400,
    },
    {
      title: 'Recap',
      text: (
        <>
          <b>Sharding</b> splits data across databases so writes spread out. The <b>shard key</b> decides who goes where: it must spread{' '}
          <b>current</b> traffic evenly. The price: a question that needs data from every shard (like “total sales today”) has to ask them all.
        </>
      ),
      topology: shop(3, 'id'),
      traffic: 1500,
    },
  ],

  build: {
    task: (
      <>
        <b>The job.</b> Up to <b>2,400 orders/s</b> for long stretches, plus sales that wobble higher. Each database handles about{' '}
        <b>{fmt(SHARD_CAP)}</b>, or <b>{fmt(BIG_SHARD_CAP)}</b> after the upgrade.
        <br />
        Keep failed orders under <b>2%</b>, within <b>${BUDGET}/month</b> for extra shards.
      </>
    ),
    budget: BUDGET,
    parts,
    start: { extra: 0, key: 'country', bigShards: false },
    topology,
    isEmpty: () => false,
    describe: d => {
      const n = count(d)
      const big = d.bigShards ? ' on bigger databases' : ''
      return n === 1 ? `one database${big} · $${designCost(parts, d)}/mo` : `${n} shards by ${KEYS[d.key as Key].toLowerCase()}${big} · $${designCost(parts, d)}/mo`
    },
    practice: { min: 100, max: 500, step: 100, start: 300, note: 'Your load-testing tool only goes up to 500 orders/s.' },
    examples: steadyExamples([200, 300, 500]),
  },

  submit: {
    cases: hidden,
    maxFailPct: 0.02,
    seed: 10,
    best: { extra: 2, key: 'id', bigShards: false },
    hint: (d, failedAt) => {
      const c = hidden[failedAt], n = count(d), key = d.key as Key, cap = capOf(d)
      if (n === 1)
        return (
          <>
            Every order went to one database, which handles about <b>{fmt(cap)} orders/s</b>. This case sends <b>{fmt(c.need)}</b>.
          </>
        )
      const top = Math.max(...shares(key, n)), busiest = fmt(c.need * top)
      if (key === 'country')
        return (
          <>
            Most shoppers live in one country, so one shard got about <b>{busiest} orders/s</b> while the others had room to spare.
          </>
        )
      if (key === 'date')
        return (
          <>
            Every new order has today’s date, so one shard got about <b>{busiest} orders/s</b>. The others only hold old orders.
          </>
        )
      if (key === 'surname')
        return (
          <>
            Surnames don’t start with each letter equally often, so the busiest shard got about <b>{busiest} orders/s</b>. A shard handles about{' '}
            {fmt(cap)}.
          </>
        )
      return (
        <>
          The orders spread evenly, but the busiest shard still got about <b>{busiest} orders/s</b>. A shard handles about {fmt(cap)}.
        </>
      )
    },
  },

  math: {
    intro: <>Pick a key that spreads orders evenly, then work out how many shards that even split needs.</>,
    scenario: (
      <>
        🛢 Long peak <b>2,400 orders/s</b> · a shard handles <b>{fmt(SHARD_CAP)}</b> · extra shards <b>${EXTRA_PRICE}</b> each · or upgrade every database to <b>{fmt(BIG_SHARD_CAP)}</b> for <b>${BIG_PRICE}</b> · split by
        country, the biggest of 3 shards gets <b>52%</b> · budget <b>${BUDGET}/mo</b>.
      </>
    ),
    rows: [
      {
        id: 'shards', label: 'Shards needed with an even split', formula: '2,400 ÷ 1,000, rounded up', unit: 'shards', answer: 3, accept: v => v === 3,
        hint: v => (v === 2 ? <>2,400 ÷ 1,000 = 2.4. Two shards cover 2,000. Round <b>up</b>.</> : '2,400 ÷ 1,000 = 2.4, then round up.'),
      },
      {
        id: 'even', label: 'Orders per shard, split evenly', formula: '2,400 ÷ 3', unit: 'orders/s', answer: 800, accept: v => v === 800,
        hint: () => 'Divide the peak by three shards.', note: 'Under 1,000 ✓',
      },
      {
        id: 'country', label: 'Busiest shard, split by country', formula: '2,400 × 0.52', unit: 'orders/s', answer: 1248, accept: v => v === 1248,
        hint: () => '52% of the orders land on the home-country shard.', note: 'Over 1,000 ✗ (a hot shard)',
      },
      {
        id: 'bigger', label: 'Cost of 2 even shards on bigger databases', formula: '1 extra shard × $120 + $150 upgrade', unit: '$', answer: 270, accept: v => v === 270,
        hint: () => '2,400 ÷ 2 = 1,200 fits in 1,500. That’s one extra shard ($120) plus the upgrade ($150).', note: 'More than 3 plain shards: upgrading costs more than adding a shard ✗',
      },
      {
        id: 'cost', label: 'Monthly cost', formula: '2 extra shards × $120', unit: '$', answer: 240, accept: v => v === 240,
        hint: () => 'You already have one database; you pay for two more.', note: 'The cheapest design that passes. Other designs pass too, but cost more ✓',
      },
    ],
    plan: { extra: 2, key: 'id', bigShards: false },
    planText: '3 shards split by customer ID, $240/mo.',
  },

  quiz: [
    {
      tag: 'Basics',
      q: <>What does sharding do?</>,
      options: [
        { text: 'Copies the whole database to more machines', why: 'That’s replication. Each copy still does every write.' },
        { text: 'Splits the data so each database holds a different part', correct: true, why: 'Each shard owns some of the data, so writes spread out across them.' },
        { text: 'Compresses the database', why: 'Size isn’t the problem here; the number of writes is.' },
        { text: 'Keeps popular answers in memory', why: 'That’s a cache. It helps reads, not writes.' },
      ],
    },
    {
      tag: 'Shard key',
      q: <>Orders are split by <b>order date</b> across 4 shards. What happens on a busy day?</>,
      options: [
        { text: 'Orders spread evenly across all 4', why: 'All of today’s orders share the same date, so they go to one shard.' },
        { text: 'Nearly every new order hits the same shard', correct: true, why: 'Today’s date always maps to the same place: a hot shard.' },
        { text: 'The router picks the least busy shard', why: 'A router can’t choose freely: the data for a key lives on exactly one shard.' },
        { text: 'Old orders get deleted', why: 'They stay where they are; they just get very little traffic.' },
      ],
    },
    {
      tag: 'Math',
      q: <><b>3,000</b> writes/s, split evenly. Each shard handles <b>800</b>. How many shards?</>,
      options: [
        { text: '3', why: '3 × 800 = 2,400, short of 3,000.' },
        { text: '4', correct: true, why: '3,000 ÷ 800 = 3.75; round up to 4.' },
        { text: '5', why: 'That works, but 4 already covers 3,200.' },
        { text: '1', why: 'One shard is just the original database.' },
      ],
    },
    {
      tag: 'Trade-off',
      q: <>After sharding by customer ID, what gets <b>harder</b>?</>,
      options: [
        { text: 'Saving a new order', why: 'That’s easier now: it goes to one shard with room to spare.' },
        { text: 'Looking up one customer’s orders', why: 'All of a customer’s orders live on the same shard, so that’s quick.' },
        { text: 'Totalling today’s sales across all customers', correct: true, why: 'Every shard holds some of the answer, so the question has to visit them all and add up the results.' },
        { text: 'Nothing changes', why: 'Sharding always has costs, mostly for questions that span shards.' },
      ],
    },
  ],
}
