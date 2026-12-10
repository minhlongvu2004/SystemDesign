import type { Topology, NodeSpec } from '../sim/types'
import type { TrafficCase } from '../sim/runner'
import { designCost } from './designs'
import { burst, fmt, steadyExamples } from './shop'
import type { Design, Lesson, PartDef } from './types'

const BUDGET = 400
const WEB_CAP = 3000
const DB = { normal: 300, big: 600 }
const CACHES = {
  cacheS: { name: 'Small cache', hit: 0.5, price: 30 },
  cacheM: { name: 'Medium cache', hit: 0.8, price: 60 },
  cacheH: { name: 'Medium+ cache', hit: 0.82, price: 65 },
  cacheL: { name: 'Large cache', hit: 0.95, price: 120 },
  cacheX: { name: 'Huge cache', hit: 0.99, price: 200 },
} as const
type CacheId = keyof typeof CACHES
const CACHE_IDS = Object.keys(CACHES) as CacheId[]
const BIG_DB_PRICE = 250

const parts: PartDef[] = [
  ...CACHE_IDS.map(id => ({
    type: 'count' as const, id, icon: '⚡', label: CACHES[id].name,
    spec: `$${CACHES[id].price}/mo · ~${CACHES[id].hit * 100}% hits`, price: CACHES[id].price, max: 1,
  })),
  { type: 'toggle', id: 'bigDb', icon: '🛢', label: 'Bigger database', spec: `+$${BIG_DB_PRICE}/mo · 600 req/s instead of 300`, price: BIG_DB_PRICE },
]

const cacheOf = (d: Design): CacheId | undefined => CACHE_IDS.find(id => Number(d[id]) > 0)
const hitOf = (d: Design) => { const c = cacheOf(d); return c ? CACHES[c].hit : 0 }
const dbCap = (d: Design) => (d.bigDb ? DB.big : DB.normal)

/** Shoppers → web server → (cache) → database. */
function shop(hitRate: number | null, db = DB.normal): Topology {
  const nodes: NodeSpec[] = [
    { id: 'shop', kind: 'shoppers', col: 0, label: 'Shoppers', to: ['web'] },
    { id: 'web', kind: 'server', col: 1, label: 'Web server', capacity: WEB_CAP, color: '#3b82f6', to: [hitRate == null ? 'db' : 'cache'] },
    { id: 'db', kind: 'database', col: 3, label: db > DB.normal ? 'Big database' : 'Database', capacity: db, color: '#8b5cf6' },
  ]
  if (hitRate != null) nodes.splice(2, 0, { id: 'cache', kind: 'cache', col: 2, label: 'Cache', hitRate, to: ['db'] })
  return { colX: [75, 250, 440, 615], nodes }
}
const topology = (d: Design) => shop(cacheOf(d) ? hitOf(d) : null, dbCap(d))

const hidden: TrafficCase[] = [
  { name: 'Normal day', desc: '600 req/s', need: 600, at: t => Math.min(600, 600 * t), dur: 5, from: 1.5 },
  { name: 'Busy afternoon', desc: '1,200 req/s', need: 1200, at: t => Math.min(1200, 1200 * t), dur: 6, from: 1.5 },
  { name: 'Evening peak', desc: '2,400 req/s, wobbling up to 2,640', need: 2640, at: t => Math.min(1, t) * 2400 * burst(t), dur: 7, from: 1.5 },
  { name: 'Sale starts', desc: '300 → 2,400+ req/s in an instant', need: 2640, at: t => (t < 1.5 ? 300 : 2400 * burst(t)), dur: 7, from: 1.5 },
]

export const caching: Lesson = {
  id: 'caching',
  section: 'scaling-basics',
  order: 4,
  kicker: 'LESSON 04 // SCALING BASICS',
  title: 'Caching',
  lede: 'Keep popular answers close by, so the busy database only does the work nobody has asked for yet.',
  command: './learn caching',
  times: ['~1 min', '~3 min', '~3 min', '~2 min', '~3 min', '~2 min'],
  difficulty: 2,
  brief: { job: 'Peak 2,400 req/s on a database that handles 300 req/s. Stay within $400/month.' },

  problem: {
    text: (
      <>
        <p>
          Your shop has grown a <b>database</b>: the place that stores every product, price and stock count. Each request now goes to the{' '}
          <b>web server</b>, which asks the database for the data before it can reply. The web server can take thousands of requests a second. The database is careful,
          and handles far fewer: about <b>300 req/s</b>.
        </p>
        <p>
          <b>Drag the traffic up</b> and watch both of them.
        </p>
      </>
    ),
    brokenText: (
      <>
        💥 <b>The database is drowning</b> while the web server is barely busy. Replies crawl, then requests get dropped.
        <br />
        <br />
        Most shoppers ask for the same few popular products. Does the database really have to look each one up every time?
      </>
    ),
    topology: shop(null),
    slider: { min: 100, max: 2000, step: 100, start: 200 },
    breakAt: { failPct: 0.08, forSeconds: 1 },
  },

  learn: [
    {
      title: 'Where the data lives',
      text: (
        <>
          The web server builds each page, but the product data sits in the <b>database</b>. So every request makes two stops: web server, then
          database, then back. Look at how busy each one is: at just <b>200 req/s</b> the database is already about two-thirds busy, while the web
          server barely notices.
        </>
      ),
      topology: shop(null),
      traffic: 200,
    },
    {
      title: 'The bottleneck',
      text: (
        <>
          At <b>700 req/s</b> the web server is relaxed, but the database is past its limit of 300. The part with the lowest limit decides how much
          the whole shop can take. That part is called the <b>bottleneck</b>.
        </>
      ),
      topology: shop(null),
      traffic: 700,
    },
    {
      title: 'A cache: a cheat sheet',
      text: (
        <>
          A <b>cache</b> keeps copies of recent answers in fast memory. When the answer is already there, that’s a <b>hit</b>: it replies straight
          away. When it isn’t, that’s a <b>miss</b>: the request carries on to the database, and the answer is saved for next time.
        </>
      ),
      topology: shop(0.8),
      traffic: 700,
    },
    {
      title: 'Hit rate decides everything',
      text: (
        <>
          The <b>hit rate</b> is the share of requests the cache answers. A bigger cache remembers more products, so it hits more often. This small
          one hits only <b>50%</b>, so at 1,200 req/s the database still gets about 600: too many.
        </>
      ),
      topology: shop(0.5),
      traffic: 1200,
    },
    {
      title: 'Fewer trips, faster replies',
      text: (
        <>
          With a <b>95%</b> hit rate, only one request in twenty reaches the database: about 60 req/s here. The database relaxes to about 20% busy, and
          replies get faster too: nothing waits in line at the database any more.
        </>
      ),
      topology: shop(0.95),
      traffic: 1200,
    },
    {
      title: 'Recap',
      text: (
        <>
          The part with the lowest limit is the <b>bottleneck</b>. A <b>cache</b> answers repeat questions from memory (<b>hits</b>) and passes the rest on (
          <b>misses</b>). Database traffic = total traffic × (1 − hit rate). One catch: a copy can go out of date when a price changes, so real caches
          throw old copies away after a while.
        </>
      ),
      topology: shop(0.95),
      traffic: 800,
    },
  ],

  build: {
    task: (
      <>
        <b>The job.</b> Traffic peaks around <b>2,400 req/s</b>, bursting above that. The database handles <b>300 req/s</b>. Add a cache, upgrade
        the database, or both.
        <br />
        Keep failed requests under <b>2%</b>, within <b>${BUDGET}/month</b>. One cache at a time: remove it to try another size.
      </>
    ),
    budget: BUDGET,
    parts,
    start: { cacheS: 0, cacheM: 0, cacheH: 0, cacheL: 0, cacheX: 0, bigDb: false },
    group: { parts: CACHE_IDS, max: 1 },
    topology,
    isEmpty: () => false,
    describe: d => {
      const c = cacheOf(d)
      const cache = c ? `${CACHES[c].name.toLowerCase()} (${CACHES[c].hit * 100}% hits)` : 'no cache'
      return `${cache} · ${d.bigDb ? 'big database' : 'database'} · $${designCost(parts, d)}/mo`
    },
    practice: { min: 100, max: 400, step: 50, start: 200, note: 'Your load-testing tool only goes up to 400 req/s.' },
    examples: steadyExamples([200, 300, 400]),
  },

  submit: {
    cases: hidden,
    maxFailPct: 0.02,
    seed: 4,
    best: { cacheS: 0, cacheM: 0, cacheH: 0, cacheL: 1, cacheX: 0, bigDb: false },
    hint: (d, failedAt) => {
      const c = hidden[failedAt], hit = hitOf(d), cap = dbCap(d), load = c.need * (1 - hit)
      if (!hit)
        return (
          <>
            Every request went to the database, which handles about <b>{fmt(cap)} req/s</b>. This case sends <b>{fmt(c.need)}</b>.
          </>
        )
      if (load > cap * 0.85)
        return (
          <>
            With a {Math.round(hit * 100)}% cache, about <b>{fmt(load)} req/s</b> still reach the database, which handles about <b>{fmt(cap)}</b>.
          </>
        )
      return 'Look at which part turns red first.'
    },
  },

  math: {
    intro: <>A cache is all about one number: the hit rate. Work out how high it needs to be before you buy anything.</>,
    scenario: (
      <>
        📈 Peak <b>2,400 req/s</b> · bursts <b>+10%</b> · database handles <b>300 req/s</b> · caches: <b>50% hits ($30)</b>, <b>80% ($60)</b>,{' '}
        <b>82% ($65)</b>, <b>95% ($120)</b>, <b>99% ($200)</b> · budget <b>${BUDGET}/mo</b>.
      </>
    ),
    rows: [
      {
        id: 'burst', label: 'Traffic with bursts', formula: '2,400 × 1.1', unit: 'req/s', answer: 2640, accept: v => v >= 2600 && v <= 2680,
        hint: () => 'Add 10% to the peak: 2,400 × 1.1.',
      },
      {
        id: 'm80', label: 'Database load with an 80% cache', formula: '2,640 × (1 − 0.8)', unit: 'req/s', answer: 528, accept: v => v >= 520 && v <= 536,
        hint: v => (Math.abs(v - 2112) < 30 ? <>That’s the <b>hits</b>. The database gets the misses: the other 20%.</> : 'Only misses reach the database: 20% of 2,640.'),
        note: 'More than the 300 the database can take ✗',
      },
      {
        id: 'm95', label: 'Database load with a 95% cache', formula: '2,640 × (1 − 0.95)', unit: 'req/s', answer: 132, accept: v => v >= 128 && v <= 136,
        hint: v => (Math.abs(v - 2508) < 30 ? <>That’s the <b>hits</b>. The database gets the 5% that miss.</> : '5% of 2,640 miss the cache.'),
        note: 'Well under 300 ✓',
      },
      {
        id: 'need', label: 'Lowest hit rate that works', formula: '(1 − 300 ÷ 2,640) × 100', unit: '%', answer: 89, accept: v => v >= 88 && v <= 89,
        hint: () => '300 ÷ 2,640 is the share the database can take (about 0.11). The cache must catch the rest.',
        note: 'The 82% cache falls short. The 95% cache is the cheapest that clears it.',
      },
      {
        id: 'cost', label: 'Monthly cost', formula: 'price of the large cache', unit: '$', answer: 120, accept: v => v === 120,
        hint: () => 'The 95% cache costs $120 a month.', note: 'The cheapest design that passes. A bigger database only passes alongside an 80% or better cache, for $310 or more ✓',
      },
    ],
    plan: { cacheS: 0, cacheM: 0, cacheH: 0, cacheL: 1, cacheX: 0, bigDb: false },
    planText: 'A large cache (95% hits), $120/mo.',
  },

  quiz: [
    {
      tag: 'Words',
      q: <>A request finds its answer already waiting in the cache. That’s called a…</>,
      options: [
        { text: 'Hit', correct: true, why: 'A hit is answered from fast memory, with no trip to the database.' },
        { text: 'Miss', why: 'A miss is the opposite: the answer wasn’t in the cache, so the request goes on to the database.' },
        { text: 'Drop', why: 'A drop is a failed request. A cache hit is the fastest kind of success.' },
        { text: 'Queue', why: 'A queue is a waiting line. Hits don’t wait at all.' },
      ],
    },
    {
      tag: 'Math',
      q: <>Traffic is <b>1,000 req/s</b> and the cache’s hit rate is <b>80%</b>. How many req/s reach the database?</>,
      options: [
        { text: '800', why: 'That’s the hits, which the cache answers itself. The database gets the misses.' },
        { text: '200', correct: true, why: '1,000 × (1 − 0.8) = 200. Only misses go on to the database.' },
        { text: '1,000', why: 'That would mean the cache never hits. With 80% hits, most requests stop at the cache.' },
        { text: '80', why: 'Careful with percentages: 20% of 1,000 is 200, not 80.' },
      ],
    },
    {
      tag: 'Diagnose',
      q: <>The web server is <b>20% busy</b>. The database is <b>100% busy and dropping requests</b>. What’s the best first fix?</>,
      options: [
        { text: 'Add more web servers', why: 'The web server isn’t the problem: it’s barely busy. The database is the bottleneck.' },
        { text: 'Add a cache in front of the database', correct: true, why: 'Most requests repeat. A cache answers those and takes the load off the bottleneck.' },
        { text: 'Make the database’s queue longer', why: 'Longer queues only make shoppers wait longer before the same requests fail.' },
        { text: 'Do nothing; it’ll catch up', why: 'At 100% with drops, it’s already losing requests every second.' },
      ],
    },
    {
      tag: 'Trade-offs',
      q: <>Why not just buy a much bigger database instead of a cache?</>,
      options: [
        { text: 'Databases can’t be upgraded', why: 'They can. You saw a bigger one in Build. It just costs a lot.' },
        { text: 'It can work, but a cache usually takes far more load off for far less money', correct: true, why: 'In Build, $120 of cache beat $250 of extra database. Engineers often use both as traffic grows.' },
        { text: 'Caches have no downsides', why: 'They do: a cached copy can be out of date (stale) after something changes, like a price.' },
        { text: 'Bigger databases are slower', why: 'A bigger database handles more requests. It’s the price that hurts.' },
      ],
    },
  ],
}
