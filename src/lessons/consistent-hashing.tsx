import type { CaseEvent, NodeSpec, Topology } from '../sim/types'
import type { TrafficCase } from '../sim/runner'
import { designCost } from './designs'
import { burst, fmt } from './shop'
import type { Design, Lesson, PartDef } from './types'

const BUDGET = 450
const HIT = 0.95
const DB = { normal: 2200, big: 7000 }
const BIG_DB_PRICE = 400

type Scheme = 'mod' | 'ring' | 'vnodes'
const SCHEMES: Record<Scheme, string> = { mod: 'Hash mod number of nodes', ring: 'Hash ring', vnodes: 'Hash ring + virtual nodes' }
/** Share of the cached items that land on a different node (so they miss), when a 5th node is added and when the biggest of 4 crashes. */
const MOVED: Record<Scheme, { add: number; crash: number }> = {
  mod: { add: 0.8, crash: 0.75 },
  // 4 points on a ring split it unevenly: here node A happens to own 60% of it, and the new node lands in a quarter
  ring: { add: 0.25, crash: 0.6 },
  vnodes: { add: 0.2, crash: 0.25 },
}

const parts: PartDef[] = [
  { type: 'choice', id: 'scheme', label: 'Which node holds an item', options: (Object.keys(SCHEMES) as Scheme[]).map(value => ({ value, label: SCHEMES[value] })) },
  { type: 'toggle', id: 'bigDb', icon: '🛢', label: 'Bigger database', spec: `+$${BIG_DB_PRICE}/mo · ${fmt(DB.big)} req/s instead of ${fmt(DB.normal)}`, price: BIG_DB_PRICE },
]

/** Shoppers → web server → cache cluster → database. The cluster is drawn as one cache; how it splits items sets how much a change loses. */
function shop(scheme: Scheme = 'mod', bigDb = false): Topology {
  const m = MOVED[scheme]
  const nodes: NodeSpec[] = [
    { id: 'shop', kind: 'shoppers', col: 0, label: 'Shoppers', to: ['web'] },
    { id: 'web', kind: 'server', col: 1, label: 'Web server', capacity: 12000, color: '#3b82f6', to: ['cache'] },
    { id: 'cache', kind: 'cache', col: 2, label: '4 cache nodes', ring: { nodes: 4, scheme }, hitRate: HIT, lose: { add: HIT * m.add, crash: HIT * m.crash }, to: ['db'] },
    { id: 'db', kind: 'database', col: 3, label: bigDb ? 'Big database' : 'Database', capacity: bigDb ? DB.big : DB.normal, color: '#8b5cf6' },
  ]
  return { colX: [75, 250, 440, 615], nodes }
}
const topology = (d: Design) => shop(d.scheme as Scheme, d.bigDb === true)

/** Moved items miss until they’re fetched again onto their new node, which takes about 16 s. */
const change = (at: number, tag: 'add' | 'crash'): CaseEvent => ({ at, kind: 'flush', node: 'cache', tag, share: 0, holdS: 0, refillS: 16, dup: 0 })

const peak = (t: number) => Math.min(1, t) * 6000 * burst(t)
const hidden: TrafficCase[] = [
  { name: 'Evening peak', desc: '6,000 req/s, wobbling up to 6,600', need: 6600, at: peak, dur: 6, from: 1.5 },
  { name: 'A 5th node joins', desc: 'the cache is nearly full, so a 5th node is added at peak', need: 6600, at: peak, dur: 9, from: 1.5, events: [change(2, 'add')] },
  { name: 'A node crashes', desc: 'cache node A crashes at peak', need: 6600, at: peak, dur: 10, from: 1.5, events: [change(2, 'crash')] },
]

const examples: TrafficCase[] = [
  { name: 'Example 1', desc: '3,000 req/s', need: 3000, at: () => 3000, dur: 3, from: 1 },
  { name: 'Example 2', desc: '3,000 req/s, a 5th node joins', need: 3000, at: () => 3000, dur: 7, from: 1, events: [change(2, 'add')] },
  { name: 'Example 3', desc: '3,000 req/s, node A crashes', need: 3000, at: () => 3000, dur: 7, from: 1, events: [change(2, 'crash')] },
]

export const consistentHashing: Lesson = {
  id: 'consistent-hashing',
  section: 'data-and-state',
  order: 18,
  kicker: 'DATA AND STATE',
  title: 'Consistent Hashing',
  lede: 'Split a cache across machines so that adding or losing one moves as little as possible.',
  command: './learn consistent-hashing',
  times: ['~1 min', '~4 min', '~3 min', '~2 min', '~3 min', '~3 min'],
  difficulty: 3,
  brief: { job: 'Peak 6,000 req/s on 4 cache nodes. Add a 5th node and lose one at peak, within $450/month.' },

  problem: {
    text: (
      <>
        <p>
          Your cache is too big for one machine, so it’s split across <b>4 cache nodes</b>. Each item lives on one node, picked by a simple rule:
          turn the item’s name into a number (a <b>hash</b>), divide by 4 and take the remainder. Together they answer <b>95%</b> of requests.
        </p>
        <p>
          The cache is nearly full, so you add a <b>5th node</b>. <b>Watch for a few seconds.</b>
        </p>
      </>
    ),
    brokenText: (
      <>
        💥 <b>Adding one node made most of the cache unreachable.</b> The rule became “divide by 5”, so about 80% of items now belong on a
        different node, one that doesn’t have them. All those misses hit the database at once.
        <br />
        <br />
        You added room and got an outage. Is there a rule where a new node moves only a little?
      </>
    ),
    topology: shop('mod'),
    slider: { min: 1000, max: 8000, step: 500, start: 6000 },
    breakAt: { failPct: 0.08, forSeconds: 1 },
    events: [change(4, 'add')],
  },

  learn: [
    {
      title: 'Splitting by remainder',
      text: (
        <>
          With 4 nodes, an item whose hash is 10 goes to node <b>10 mod 4 = 2</b> (the remainder after dividing by 4). Hashes are spread evenly, so
          each node gets a quarter of the items. Every web server can work out where an item lives without asking anyone.
        </>
      ),
      topology: shop('mod'),
      traffic: 6000,
    },
    {
      title: 'One more node, almost everything moves',
      text: (
        <>
          Add a 5th node and the rule becomes <b>mod 5</b>: hash 10 now goes to node 0. An item stays put only if both remainders match, which
          happens for 1 item in 5. The other <b>80%</b> are looked up on the wrong node, miss, and hit the database. Losing a node is just as bad: mod 4 becomes mod 3, and 75% move.
        </>
      ),
      topology: shop('mod'),
      traffic: 6000,
      events: [change(2, 'add')],
      replayLabel: '↻ Add the node again',
    },
    {
      title: 'A hash ring',
      text: (
        <>
          <b>Consistent hashing</b> bends the number line into a circle. Each node sits at a point on it. An item walks clockwise to the next node, so a node owns the stretch between the previous node and itself. A new
          node lands in one stretch and takes over part of it, so only <b>that part</b> moves. Every other item stays where it was.
        </>
      ),
      topology: shop('ring'),
      traffic: 6000,
      events: [change(2, 'add')],
      replayLabel: '↻ Add the node again',
    },
    {
      title: 'A lumpy ring',
      text: (
        <>
          With only 4 points, the stretches are rarely even: here node A happens to own <b>60%</b> of the ring. When A crashes, 60% of the items go
          missing at once, and A was also doing 60% of the cache’s work while it lived.
        </>
      ),
      topology: shop('ring'),
      traffic: 6000,
      events: [change(2, 'crash')],
      replayLabel: '↻ Crash node A again',
    },
    {
      title: 'Virtual nodes',
      text: (
        <>
          Give every node <b>many points</b> on the ring, say 100 each, called <b>virtual nodes</b>. Now each node owns lots of small stretches that add
          up to about a quarter. A crash loses about 25%, and a new node takes a little from everyone, about 20% in total.
        </>
      ),
      topology: shop('vnodes'),
      traffic: 6000,
      events: [change(2, 'crash')],
      replayLabel: '↻ Crash node A again',
    },
    {
      title: 'Recap',
      text: (
        <>
          Remainder splitting is simple, but changing the number of nodes moves nearly everything. A <b>hash ring with virtual nodes</b> moves
          only about one node’s share, and spreads it evenly. Many distributed databases, like Cassandra and DynamoDB, use the same idea: adding a 5th machine to 4
          means copying about a fifth of the data, not most of it.
        </>
      ),
      topology: shop('vnodes'),
      traffic: 6000,
      events: [change(2, 'add')],
      replayLabel: '↻ Add the node again',
    },
  ],

  build: {
    task: (
      <>
        <b>The job.</b> Peak <b>6,000 req/s</b>, wobbling up to <b>6,600</b>. <b>4 cache nodes</b> answer <b>95%</b>, and the database handles{' '}
        <b>{fmt(DB.normal)}</b>. At peak a 5th node will be added, and on another day one node will crash. Keep failed requests under <b>2%</b>,
        within <b>${BUDGET}/month</b>.
      </>
    ),
    budget: BUDGET,
    parts,
    start: { scheme: 'mod', bigDb: false },
    topology,
    isEmpty: () => false,
    describe: d => `${SCHEMES[d.scheme as Scheme].toLowerCase()}${d.bigDb ? ' + a bigger database' : ''} · $${designCost(parts, d)}/mo`,
    practice: { min: 1000, max: 3000, step: 500, start: 3000, note: 'Your load-testing tool only goes up to 3,000 req/s. Watch how busy the database gets.' },
    examples,
  },

  submit: {
    cases: hidden,
    maxFailPct: 0.02,
    seed: 18,
    best: { scheme: 'vnodes', bigDb: false },
    hint: (d, failedAt) => {
      const s = d.scheme as Scheme, db = d.bigDb ? DB.big : DB.normal
      if (failedAt === 0) return <>Even with nothing moving, the database got more than it could handle.</>
      const tag = failedAt === 1 ? 'add' : 'crash', load = fmt(6000 * (1 - HIT) + 6000 * HIT * MOVED[s][tag])
      if (s === 'mod')
        return (
          <>
            {tag === 'add' ? 'Going from mod 4 to mod 5' : 'Going from mod 4 to mod 3'} sent about <b>{Math.round(MOVED.mod[tag] * 100)}%</b> of items to a
            different node. Right after, about <b>{load} req/s</b> reached a database that handles <b>{fmt(db)}</b>.
          </>
        )
      if (s === 'ring' && tag === 'crash')
        return (
          <>
            With one point per node, node A happened to own <b>60%</b> of the ring. When it crashed, about <b>{load} req/s</b> reached a database that
            handles <b>{fmt(db)}</b>.
          </>
        )
      return (
        <>
          Right after the change, about <b>{load} req/s</b> reached a database that handles <b>{fmt(db)}</b>.
        </>
      )
    },
  },

  math: {
    intro: <>Work out how much each rule moves, and what that does to the database.</>,
    scenario: (
      <>
        🧩 Peak <b>6,000 req/s</b> · <b>95%</b> hits on 4 nodes · database handles <b>{fmt(DB.normal)}</b> · moved items miss until they’re fetched again ·
        budget <b>${BUDGET}/mo</b>.
      </>
    ),
    rows: [
      {
        id: 'moved', label: 'Items that move going from mod 4 to mod 5', formula: '100 − 100 ÷ 5 (only 1 in 5 keeps the same remainder)', unit: '%', answer: 80, accept: v => v === 80 || v === 0.8,
        hint: () => 'Out of every 20 hashes in a row, only 4 give the same remainder for 4 and 5: 1 in 5 stays.',
      },
      {
        id: 'modLoad', label: 'Database load right after, mod 5', formula: '6,000 × 0.05 + 6,000 × 0.95 × 0.8', unit: 'req/s', answer: 4860, accept: v => v === 4860,
        hint: () => 'The usual misses (5%), plus every hit whose item moved.', note: 'Over 2,200 ✗',
      },
      {
        id: 'vcrash', label: 'Items lost when 1 of 4 even nodes crashes', formula: '100 ÷ 4', unit: '%', answer: 25, accept: v => v === 25 || v === 0.25,
        hint: () => 'With virtual nodes, each node owns about a quarter of the ring.',
      },
      {
        id: 'vLoad', label: 'Database load right after that crash', formula: '6,000 × 0.05 + 6,000 × 0.95 × 0.25', unit: 'req/s', answer: 1725, accept: v => v === 1725,
        hint: () => 'The usual misses, plus the hits that lived on the crashed node.', note: 'Under 2,200 ✓: virtual nodes need no bigger database, $0',
      },
    ],
    plan: { scheme: 'vnodes', bigDb: false },
    planText: 'A hash ring with virtual nodes, $0/mo extra.',
  },

  quiz: [
    {
      tag: 'Basics',
      q: <>4 cache nodes, numbered 0 to 3. An item lives on node <b>hash mod 4</b>. Where does an item with hash <b>10</b> live?</>,
      options: [
        { text: 'Node 0', why: 'That would be 10 mod 5.' },
        { text: 'Node 2', correct: true, why: '10 ÷ 4 = 2 remainder 2.' },
        { text: 'Node 3', why: 'The remainder of 10 ÷ 4 is 2.' },
        { text: 'On every node', why: 'Each item lives on exactly one node; that’s what lets the cache hold more.' },
      ],
    },
    {
      tag: '+ a 5th node',
      q: <>You add a 5th node, so the rule becomes <b>hash mod 5</b>. About what share of all items now belong on a different node?</>,
      options: [
        { text: '20%: only the new node’s share', why: 'That’s about what a hash ring with virtual nodes gets. Remainder splitting moves far more.' },
        { text: '50%', why: 'An item stays only when both remainders match: 1 in 5.' },
        { text: '80%', correct: true, why: 'Only 1 item in 5 has the same remainder for 4 and 5. The rest move, and miss.' },
        { text: '100%', why: 'Some items, like hash 0 to 3, stay put.' },
      ],
    },
    {
      tag: '+ the database',
      q: <>At <b>6,000 req/s</b> with <b>95%</b> hits, the switch to mod 5 happens. What reaches the database right after?</>,
      options: [
        { text: '300 req/s', why: 'That’s the normal 5% of misses, before anything moved.' },
        { text: 'About 4,860 req/s', correct: true, why: '300 usual misses + 6,000 × 0.95 × 0.8 = 4,560 moved hits.' },
        { text: 'About 1,440 req/s', why: 'That would be if only 20% moved.' },
        { text: '6,000 req/s', why: 'The 20% that stayed are still hits.' },
      ],
    },
    {
      tag: '+ a ring',
      q: <>With <b>consistent hashing</b>, a new node lands on the ring. Which items move?</>,
      options: [
        { text: 'All items, reshuffled evenly', why: 'That’s the remainder rule’s problem, which the ring avoids.' },
        { text: 'Only items in the stretch the new node takes over', correct: true, why: 'Every other item keeps its node, so few misses.' },
        { text: 'None: new nodes start empty and stay empty', why: 'The new node takes over part of a neighbour’s stretch, or it would never be used.' },
        { text: 'Only the most popular items', why: 'The ring doesn’t know which items are popular; it moves by position.' },
      ],
    },
    {
      tag: '+ lumpy',
      q: <>Each node has <b>one point</b> on the ring, and node A happens to own <b>60%</b> of it. A crashes. What share of items go missing?</>,
      options: [
        { text: '25%: one node in four', why: 'That’s only true when the stretches are even.' },
        { text: '60%', correct: true, why: 'A owned 60% of the ring, so 60% of the items lived on it.' },
        { text: '75%', why: 'Only A’s items are lost; the others keep theirs.' },
        { text: 'None: the ring moves them first', why: 'A crash gives no warning; A’s items are simply gone.' },
      ],
    },
    {
      tag: '+ virtual nodes',
      q: <>Now each node gets <b>100 points</b> on the ring. What does that fix?</>,
      options: [
        { text: 'Nothing changes: points are just labels', why: 'More points chop the ring into many small stretches that average out.' },
        { text: 'Each node owns close to an even share, so a crash loses about 25%', correct: true, why: 'Many small stretches add up to about a quarter each.' },
        { text: 'Items are now stored 100 times', why: 'Each item still lives on one node; virtual nodes only change who owns which stretch.' },
        { text: 'Nodes can never crash', why: 'They still crash; it just hurts evenly.' },
      ],
    },
  ],
}
