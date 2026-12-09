import type { CaseEvent, NodeSpec, Topology } from '../sim/types'
import type { TrafficCase } from '../sim/runner'
import { designCost } from './designs'
import { burst, fmt } from './shop'
import type { Design, Lesson, PartDef } from './types'

const BUDGET = 350
const HIT = 0.85
const DB = { normal: 1500, big: 5000 }
const REPLICA_PRICE = 80
const BIG_DB_PRICE = 300
/** the flash-sale item: this share of all requests ask for it */
const HOT = 0.4
/** after a crash, this share of the misses ask for an item someone is already fetching */
const REPEATS = 0.4

const parts: PartDef[] = [
  { type: 'toggle', id: 'coalesce', icon: '🧲', label: 'Collapse duplicate misses', spec: 'free · a cache-library setting: one fetch per missing item, the rest wait for it', price: 0 },
  { type: 'toggle', id: 'replica', icon: '⚡', label: 'Cache replica', spec: `$${REPLICA_PRICE}/mo · a second cache kept in sync, takes over if the cache crashes`, price: REPLICA_PRICE },
  { type: 'toggle', id: 'bigDb', icon: '🛢', label: 'Bigger database', spec: `+$${BIG_DB_PRICE}/mo · ${fmt(DB.big)} req/s instead of ${fmt(DB.normal)}`, price: BIG_DB_PRICE },
]

interface Shape { coalesce?: boolean; replica?: boolean; bigDb?: boolean }

/** Shoppers → web server → cache → database. */
function shop(o: Shape = {}): Topology {
  const db = o.bigDb ? DB.big : DB.normal
  const nodes: NodeSpec[] = [
    { id: 'shop', kind: 'shoppers', col: 0, label: 'Shoppers', to: ['web'] },
    { id: 'web', kind: 'server', col: 1, label: 'Web server', capacity: 10000, color: '#3b82f6', to: ['cache'] },
    { id: 'cache', kind: 'cache', col: 2, label: 'Cache', hitRate: HIT, coalesce: o.coalesce, replica: o.replica, to: ['db'] },
    { id: 'db', kind: 'database', col: 3, label: o.bigDb ? 'Big database' : 'Database', capacity: db, color: '#8b5cf6' },
  ]
  return { colX: [75, 250, 440, 615], nodes }
}
const topology = (d: Design) => shop({ coalesce: d.coalesce === true, replica: d.replica === true, bigDb: d.bigDb === true })

/** The cache restarts empty: every hit is lost, and items come back over 10 s as misses fetch them again. 4 in 10 misses are repeats. */
const crash = (at: number): CaseEvent => ({ at, kind: 'flush', node: 'cache', share: HIT, holdS: 0, refillS: 10, dup: REPEATS, crash: true })
/** The flash-sale item expires: 40% of requests miss at once, all for the same item, until it's back about 4 s later. */
const expire = (at: number): CaseEvent => ({ at, kind: 'flush', node: 'cache', share: HOT, holdS: 3.5, refillS: 0.5, dup: 0.98 })

const peak = (t: number) => Math.min(1, t) * 4000 * burst(t)
const hidden: TrafficCase[] = [
  { name: 'Evening peak', desc: '4,000 req/s, wobbling up to 4,400', need: 4400, at: peak, dur: 6, from: 1.5 },
  { name: 'Sale item expires', desc: 'the flash-sale item (40% of requests) drops out of the cache at peak', need: 4400, at: peak, dur: 7, from: 1.5, events: [expire(2)] },
  { name: 'Cache crashes', desc: 'the cache restarts empty at peak', need: 4400, at: peak, dur: 10, from: 1.5, events: [crash(2)] },
]

const examples: TrafficCase[] = [
  { name: 'Example 1', desc: '2,000 req/s', need: 2000, at: () => 2000, dur: 3, from: 1 },
  { name: 'Example 2', desc: '2,000 req/s, the sale item expires', need: 2000, at: () => 2000, dur: 6, from: 1, events: [expire(2)] },
  { name: 'Example 3', desc: '2,000 req/s, the cache crashes', need: 2000, at: () => 2000, dur: 8, from: 1, events: [crash(2)] },
]

export const coldCaches: Lesson = {
  id: 'cold-caches',
  section: 'data-and-state',
  order: 17,
  kicker: 'DATA AND STATE',
  title: 'Cold Caches',
  lede: 'A cache hides how small your database is, until the cache forgets. Plan for the moment it does.',
  command: './learn cold-caches',
  times: ['~1 min', '~4 min', '~3 min', '~2 min', '~3 min', '~3 min'],
  difficulty: 2,
  brief: { job: 'Peak 4,000 req/s with an 85% cache. Survive a sale item expiring and the cache crashing, within $350/month.' },

  problem: {
    text: (
      <>
        <p>
          Your cache answers <b>85%</b> of requests, so the database, which handles about <b>{fmt(DB.normal)} req/s</b>, only sees the rest. At the
          evening peak that’s a comfortable 600.
        </p>
        <p>
          <b>Drag the traffic up to the peak and watch for a few seconds.</b>
        </p>
      </>
    ),
    brokenText: (
      <>
        💥 <b>The cache restarted empty.</b> Right after, nearly every request was a miss, and the database got the whole peak at once. It was never
        built for that.
        <br />
        <br />
        The cache made the database look big enough. What happens when the cache forgets?
      </>
    ),
    topology: shop(),
    slider: { min: 500, max: 5000, step: 100, start: 4000 },
    breakAt: { failPct: 0.08, forSeconds: 1 },
    events: [crash(4)],
  },

  learn: [
    {
      title: 'A warm cache',
      text: (
        <>
          A cache that’s been running for a while is <b>warm</b>: it holds the popular items, so 85% of requests are hits. At 4,000 req/s the
          database sees only <b>600</b>. It’s easy to forget the database couldn’t cope with the other 3,400.
        </>
      ),
      topology: shop(),
      traffic: 4000,
    },
    {
      title: 'A cold cache',
      text: (
        <>
          The cache crashes. An in-memory cache comes back <b>empty</b>, or <b>cold</b>. Now every request is a miss, and the database gets the whole peak. The cache
          refills as misses fetch items again, but the database has to survive the first seconds.
        </>
      ),
      topology: shop(),
      traffic: 4000,
      events: [crash(2)],
      replayLabel: '↻ Crash the cache again',
    },
    {
      title: 'One item, a thousand misses',
      text: (
        <>
          Items in a cache <b>expire</b> after a while, so stale prices don’t live forever. When the flash-sale item expires, thousands of shoppers
          miss on it in the same second, and every one of them asks the database for the same thing. That rush is a <b>cache stampede</b>.
        </>
      ),
      topology: shop(),
      traffic: 4000,
      events: [expire(2)],
      replayLabel: '↻ Expire it again',
    },
    {
      title: 'Collapse the duplicates',
      text: (
        <>
          Your cache library can notice that someone is <b>already fetching</b> that item, and make everyone else wait for that one answer. This is called{' '}
          <b>request coalescing</b>. Now the stampede costs the database a handful of fetches instead of 1,600 a second. (Each web server does its own merging, so with many servers it’s one fetch per server.)
        </>
      ),
      topology: shop({ coalesce: true }),
      traffic: 4000,
      events: [expire(2)],
      replayLabel: '↻ Expire it again',
    },
    {
      title: 'Coalescing isn’t enough for a crash',
      text: (
        <>
          After a crash, shoppers miss on <b>thousands of different items</b>. Coalescing still merges the repeats, about 4 in 10 of the lost hits here, but
          the rest are all different and each needs its own fetch. A <b>replica</b> fixes this: a second cache kept in sync takes over within seconds, while
          it’s still warm.
        </>
      ),
      topology: shop({ coalesce: true }),
      traffic: 4000,
      events: [crash(2)],
      replayLabel: '↻ Crash the cache again',
    },
    {
      title: 'Recap',
      text: (
        <>
          Size the database for the moment the cache forgets. <b>Coalesce</b> duplicate misses, keep a <b>warm replica</b> for crashes, and fill a
          new cache before it takes traffic. Also give items slightly different expiry times (<b>jitter</b>), so they don’t all expire in the same
          second.
        </>
      ),
      topology: shop({ coalesce: true, replica: true }),
      traffic: 4000,
      events: [crash(2)],
      replayLabel: '↻ Crash the cache again',
    },
  ],

  build: {
    task: (
      <>
        <b>The job.</b> Peak <b>4,000 req/s</b>, wobbling up to <b>4,400</b>, with an <b>85%</b> cache in front of a database that handles{' '}
        <b>{fmt(DB.normal)}</b>. At peak, the flash-sale item will expire and the cache will crash. Keep failed requests under <b>2%</b>, within{' '}
        <b>${BUDGET}/month</b>.
      </>
    ),
    budget: BUDGET,
    parts,
    start: { coalesce: false, replica: false, bigDb: false },
    topology,
    isEmpty: () => false,
    describe: d => {
      const bits = [d.coalesce && 'coalescing', d.replica && 'a cache replica', d.bigDb && 'a bigger database'].filter(Boolean)
      return `${bits.length ? bits.join(' + ') : 'the cache alone'} · $${designCost(parts, d)}/mo`
    },
    practice: { min: 500, max: 2000, step: 100, start: 2000, note: 'Your load-testing tool only goes up to 2,000 req/s. Watch how busy the database gets.' },
    examples,
  },

  submit: {
    cases: hidden,
    maxFailPct: 0.02,
    seed: 17,
    best: { coalesce: true, replica: true, bigDb: false },
    hint: (d, failedAt) => {
      const db = d.bigDb ? DB.big : DB.normal
      if (failedAt === 1)
        return (
          <>
            The sale item expired, and every shopper who wanted it asked the database at once: about <b>{fmt(600 + 4000 * HOT)} req/s</b> for a few
            seconds. The database handles <b>{fmt(db)}</b>. Most of those requests were for the very same item.
          </>
        )
      if (failedAt === 2)
        return d.coalesce ? (
          <>
            The cache came back empty. Coalescing merged the repeats, but the rest were all different items: about{' '}
            <b>{fmt(600 + 4000 * HIT * (1 - REPEATS))} req/s</b> reached the database at first. It handles <b>{fmt(db)}</b>.
          </>
        ) : (
          <>
            The cache came back empty, so at first the whole peak, about <b>4,000 req/s</b>, hit the database. It handles <b>{fmt(db)}</b>.
          </>
        )
      return <>Even with a warm cache, the database got more than it could handle.</>
    },
  },

  math: {
    intro: <>Work out what reaches the database in each moment, and pick the cheapest fix for each one.</>,
    scenario: (
      <>
        ⚡ Peak <b>4,000 req/s</b> · cache hits <b>85%</b> · database handles <b>{fmt(DB.normal)}</b> · the sale item is <b>40%</b> of requests · after a crash,{' '}
        <b>4 in 10</b> of the lost hits are repeats · replica <b>${REPLICA_PRICE}</b> · bigger database <b>${BIG_DB_PRICE}</b> · budget <b>${BUDGET}/mo</b>.
      </>
    ),
    rows: [
      {
        id: 'warm', label: 'Database load with a warm cache', formula: '4,000 × (1 − 0.85)', unit: 'req/s', answer: 600, accept: v => v === 600,
        hint: () => 'Only the misses reach the database: 15% of 4,000.', note: 'Under 1,500 ✓',
      },
      {
        id: 'expire', label: 'While the sale item is missing, no coalescing', formula: '600 + 4,000 × 0.4', unit: 'req/s', answer: 2200, accept: v => v === 2200,
        hint: () => 'The usual misses, plus every request for the sale item.', note: 'Over 1,500 ✗: coalescing turns this into one fetch',
      },
      {
        id: 'crash', label: 'Right after a crash, with coalescing', formula: '600 + 4,000 × 0.85 × 0.6', unit: 'req/s', answer: 2640, accept: v => v === 2640,
        hint: () => 'The usual 600 misses, plus the lost hits (4,000 × 0.85), of which coalescing merges 4 in 10 (the repeats).', note: 'Over 1,500 ✗: a warm replica avoids the cold start',
      },
      {
        id: 'cost', label: 'Monthly cost', formula: 'coalescing $0 + replica $80', unit: '$', answer: 80, accept: v => v === 80,
        hint: () => 'Coalescing is free; the replica is $80.', note: 'A bigger database also passes, for $300 ✓',
      },
    ],
    plan: { coalesce: true, replica: true, bigDb: false },
    planText: 'Coalescing plus a cache replica, $80/mo.',
  },

  quiz: [
    {
      tag: 'Basics',
      q: <>A cache answers <b>85%</b> of <b>4,000 req/s</b>. How much reaches the database?</>,
      options: [
        { text: '3,400 req/s', why: 'That’s the hits, which the cache answers itself.' },
        { text: '600 req/s', correct: true, why: 'Only the misses go on: 15% of 4,000.' },
        { text: '4,000 req/s', why: 'That would be a cache with no hits at all.' },
        { text: '85 req/s', why: 'The 85% is a share of requests, not a number of them.' },
      ],
    },
    {
      tag: '+ a crash',
      q: <>The cache crashes and restarts <b>empty</b>. Right after, how much reaches the database?</>,
      options: [
        { text: 'Still about 600 req/s', why: 'An empty cache has nothing to hit.' },
        { text: 'Nearly all 4,000 req/s', correct: true, why: 'Every request misses until the cache fills up again.' },
        { text: 'Nothing: requests wait for the cache to refill', why: 'The cache only refills because misses fetch from the database.' },
        { text: 'Half: 2,000 req/s', why: 'Nothing in a cold cache splits traffic in half.' },
      ],
    },
    {
      tag: '+ one hot item',
      q: <>The cache is warm again. One sale item, <b>40%</b> of all requests, expires. Without any protection, what does the database get while it’s missing?</>,
      options: [
        { text: '600 req/s: one item is just one fetch', why: 'Every shopper who misses on it sends their own fetch.' },
        { text: '1,600 req/s', why: 'That’s the sale item alone; the usual 600 misses are still there.' },
        { text: '2,200 req/s', correct: true, why: '600 usual misses + 1,600 for the sale item, nearly all asking the same thing.' },
        { text: '4,000 req/s', why: 'Only the sale item expired; the other hits still work.' },
      ],
    },
    {
      tag: '+ coalescing',
      q: <>Now the cache <b>collapses duplicate misses</b>. The sale item expires again. What changes?</>,
      options: [
        { text: 'The item never expires', why: 'It still expires; what changes is who asks the database for it.' },
        { text: 'One request fetches it; the others wait for that answer', correct: true, why: 'The database sees a handful of fetches instead of 1,600 a second.' },
        { text: 'The waiting requests fail', why: 'They wait a moment and get the same answer.' },
        { text: 'The cache answers with a random item', why: 'Caches never make up answers.' },
      ],
    },
    {
      tag: '+ crash again',
      q: <>With coalescing on, the cache <b>crashes</b>. Why does the database still struggle?</>,
      options: [
        { text: 'The crash turned coalescing off', why: 'It’s still on; it just can’t merge requests for different items.' },
        { text: 'The misses are for thousands of different items, so most can’t be merged', correct: true, why: 'Coalescing only merges requests for the same item. A cold cache misses on everything.' },
        { text: 'Coalescing makes the cache slower', why: 'It makes repeats wait briefly; it doesn’t slow the cache down.' },
        { text: 'It doesn’t: coalescing fixes crashes too', why: 'Here only 4 in 10 of the lost hits were repeats, so about 2,640 req/s still reached a 1,500 req/s database.' },
      ],
    },
    {
      tag: '+ midnight',
      q: <>Every price in the cache is set to expire at exactly <b>midnight</b>. What should you change?</>,
      options: [
        { text: 'Make the cache bigger', why: 'Size doesn’t help when everything expires in the same second.' },
        { text: 'Give each item a slightly random expiry time', correct: true, why: 'This is jitter: expiries spread out over a few minutes instead of the same second. (If prices must change exactly at midnight, refresh them ahead of time instead.)' },
        { text: 'Turn off expiry', why: 'Then old prices would never go away.' },
        { text: 'Restart the cache at midnight', why: 'That’s a cold start on purpose: the same problem.' },
      ],
    },
  ],
}
