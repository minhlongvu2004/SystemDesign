import type { CaseEvent, NodeSpec, Topology } from '../sim/types'
import type { TrafficCase } from '../sim/runner'
import { SERVER_COLORS } from '../render/palette'
import { designCost } from './designs'
import { burst, fmt } from './shop'
import type { Design, Lesson, PartDef } from './types'

const BUDGET = 700
const CAP = 1000
const MEDIUM_CAP = 2000
const STORE_CAP = 4000
const STORE_PRICE = 60
const NAMES = 'ABCDEF'

const parts: PartDef[] = [
  { type: 'count', id: 'servers', icon: '🖥', label: 'Small server', spec: '$100/mo · ~1,000 req/s', price: 100, max: 6 },
  { type: 'count', id: 'medium', icon: '🗄', label: 'Medium server', spec: '$190/mo · ~2,000 req/s', price: 190, max: 3 },
  { type: 'count', id: 'stores', icon: '🗃', label: 'Session store', spec: `$${STORE_PRICE}/mo · ~${fmt(STORE_CAP)} req/s · the 2nd one is a standby`, price: STORE_PRICE, max: 2 },
]

/**
 * Shoppers → load balancer → servers, and (with a store) → session store (+ standby).
 * Without a store each server keeps its shoppers' sessions in memory, so the balancer is sticky: a shopper always goes back to the same server.
 */
function shop(caps: number[], stores: number): Topology {
  const ids = caps.map((_, i) => `s${i}`)
  const total = caps.reduce((a, b) => a + b, 0)
  const storeIds = stores >= 2 ? ['st', 'st2'] : stores === 1 ? ['st'] : []
  const nodes: NodeSpec[] = [
    { id: 'shop', kind: 'shoppers', col: 0, label: 'Shoppers', to: ['lb'] },
    stores
      ? { id: 'lb', kind: 'balancer', col: 1, label: 'Load balancer', rule: 'least', to: ids }
      : { id: 'lb', kind: 'balancer', col: 1, label: 'Load balancer', rule: 'key', sticky: true, shares: caps.map(c => c / total), to: ids },
    ...ids.map((id, i) => ({
      id, kind: 'server' as const, col: 2, label: `${caps[i] > CAP ? 'Medium server' : 'Server'} ${NAMES[i]}`, capacity: caps[i], color: SERVER_COLORS[i],
      // without a store, each server holds its own shoppers' carts, and they die with it
      tag: stores ? { text: 'keeps no carts' } : { text: `🛒 ${Math.round((caps[i] / total) * 100)}% of carts`, deadText: '🛒 its carts are gone' },
      ...(stores ? { to: storeIds } : {}),
    })),
    ...storeIds.map((id, i) => ({ id, kind: 'database' as const, col: 3, label: i ? 'Standby store' : 'Session store', capacity: STORE_CAP, color: '#8b5cf6',
      tag: i ? { text: '🛒 a copy of every cart' } : { text: '🛒 every cart', deadText: stores >= 2 ? '🛒 the standby has them' : '🛒 every cart gone' } })),
  ]
  return { colX: [70, 225, 425, 640], nodes }
}
const caps = (n: number) => Array<number>(n).fill(CAP)
/** Medium servers first: the cases crash Server A, so the biggest machine is the one that dies. */
const capsOf = (d: Design) => [...Array<number>(Number(d.medium ?? 0)).fill(MEDIUM_CAP), ...caps(Number(d.servers))]
const topology = (d: Design) => shop(capsOf(d), Number(d.stores))

const kill = (at: number, node: string): CaseEvent => ({ at, kind: 'kill', node })
const peak = (t: number) => Math.min(1, t) * 2400 * burst(t)
const hidden: TrafficCase[] = [
  { name: 'Busy evening', desc: '2,400 req/s, wobbling up to 2,640', need: 2640, at: peak, dur: 6, from: 1.5 },
  { name: 'A server crashes', desc: 'Server A crashes at peak (measured after the health check notices)', need: 2640, at: peak, dur: 12, from: 3.5, events: [kill(1.5, 's0')] },
  { name: 'The store crashes', desc: 'the session store crashes at peak', need: 2640, at: peak, dur: 8, from: 3.5, events: [kill(1.5, 'st')] },
]

/** Practice stays small, but it already shows both crashes. */
const examples: TrafficCase[] = [
  { name: 'Example 1', desc: '600 req/s', need: 600, at: () => 600, dur: 3, from: 1 },
  { name: 'Example 2', desc: '600 req/s, Server A crashes', need: 600, at: () => 600, dur: 6, from: 3.5, events: [kill(1.5, 's0')] },
  { name: 'Example 3', desc: '600 req/s, the session store crashes', need: 600, at: () => 600, dur: 6, from: 3.5, events: [kill(1.5, 'st')] },
]

export const sessions: Lesson = {
  id: 'sessions',
  section: 'data-and-state',
  order: 16,
  kicker: 'DATA AND STATE',
  title: 'Stateless Servers',
  lede: 'Keep logins and carts out of the servers, so any server can die without taking shoppers with it.',
  command: './learn sessions',
  times: ['~1 min', '~3 min', '~3 min', '~2 min', '~3 min', '~3 min'],
  difficulty: 2,
  brief: { job: 'Peak 2,400 req/s. Survive a server crash and a store crash without losing carts, within $700/month.' },

  problem: {
    text: (
      <>
        <p>
          Every shopper has a <b>session</b>: who they are and what’s in their cart. Your three servers each keep their own shoppers’ sessions in
          memory, so the load balancer always sends a shopper back to <b>the same server</b>.
        </p>
        <p>
          <b>Watch for a few seconds.</b> You can move the traffic, but it won’t save you.
        </p>
      </>
    ),
    brokenText: (
      <>
        💥 <b>Server A crashed, and its sessions went with it.</b> A third of your shoppers were logged out mid-checkout with empty carts. The other
        two servers are fine, but they have no record of those shoppers, so here their requests count as failed.
        <br />
        <br />
        What if no server held anything a shopper couldn’t afford to lose?
      </>
    ),
    topology: shop(caps(3), 0),
    slider: { min: 300, max: 3000, step: 100, start: 1200 },
    breakAt: { failPct: 0.08, forSeconds: 1 },
    events: [kill(4, 's0')],
  },

  learn: [
    {
      title: 'Sessions in memory',
      text: (
        <>
          When a server keeps sessions in its own memory, a shopper has to come back to <b>that</b> server every time: anywhere else, they’d look
          logged out. The load balancer remembers who goes where. That’s called <b>sticky sessions</b>.
        </>
      ),
      topology: shop(caps(3), 0),
      traffic: 1500,
    },
    {
      title: 'A crash takes carts with it',
      text: (
        <>
          Server A crashes. Its shoppers aren’t just slowed down: their logins and carts are <b>gone</b>, and they have to start over. (In real life they’d land on another
          server, logged out; here we count their requests as failed.) More servers only shrink the share: whichever one dies, its shoppers still lose everything.
        </>
      ),
      topology: shop(caps(3), 0),
      traffic: 1500,
      events: [kill(2, 's0')],
      replayLabel: '↻ Crash Server A again',
    },
    {
      title: 'Stateless servers',
      text: (
        <>
          Move every session into a shared <b>session store</b>, a small fast database. Now a server keeps nothing between requests: it’s{' '}
          <b>stateless</b>. Any server can take any request, so the balancer can send each request to the least busy one, and when A dies the others carry on once the health check
          notices.
        </>
      ),
      topology: shop(caps(3), 1),
      traffic: 1500,
      events: [kill(2, 's0')],
      replayLabel: '↻ Crash Server A again',
    },
    {
      title: 'The store is the new weak spot',
      text: (
        <>
          Every request now reads its session from the store. You moved the state, you didn’t remove it: if the store dies, <b>every</b> server is
          stuck. The store is now a <b>single point of failure</b>, so it needs a standby, just like the database did.
        </>
      ),
      topology: shop(caps(3), 1),
      traffic: 1500,
      events: [kill(2, 'st')],
      replayLabel: '↻ Crash the store again',
    },
    {
      title: 'A standby store',
      text: (
        <>
          With a <b>standby store</b> that gets a copy of every change within a split second, the servers switch to it once the main one is noticed
          dead. A few requests fail during the switch, and at worst a shopper loses their very last click, not their whole cart.
        </>
      ),
      topology: shop(caps(3), 2),
      traffic: 1500,
      events: [kill(2, 'st')],
      replayLabel: '↻ Crash the store again',
    },
    {
      title: 'Recap',
      text: (
        <>
          Keep servers <b>stateless</b>: put sessions in a shared store with a standby, and any server can die or be added at any time. Another
          option is a <b>signed cookie</b> that the shopper’s browser carries. It needs no store, but it must stay small, anyone can read what’s in it
          (signed isn’t secret), and logging someone out early needs extra work, because a copied cookie keeps working until it expires.
        </>
      ),
      topology: shop(caps(4), 2),
      traffic: 2000,
    },
  ],

  build: {
    task: (
      <>
        <b>The job.</b> Peak <b>2,400 req/s</b>, wobbling up to <b>2,640</b>. A server will crash at peak, and so will the session store, if you
        have one. Nobody may lose their cart: keep failed requests under <b>2%</b>, within <b>${BUDGET}/month</b>.
      </>
    ),
    budget: BUDGET,
    parts,
    start: { servers: 3, medium: 0, stores: 0 },
    topology,
    isEmpty: d => Number(d.servers) + Number(d.medium) === 0,
    describe: d => {
      const n = Number(d.servers) + Number(d.medium), st = Number(d.stores)
      const where = st === 0 ? 'sessions in memory (sticky)' : st === 1 ? 'one session store' : 'a session store + standby'
      return `${n} server${n === 1 ? '' : 's'} · ${where} · $${designCost(parts, d)}/mo`
    },
    practice: { min: 200, max: 1000, step: 100, start: 600, note: 'Your load-testing tool only goes up to 1,000 req/s.' },
    examples,
  },

  submit: {
    cases: hidden,
    maxFailPct: 0.02,
    seed: 16,
    best: { servers: 4, medium: 0, stores: 2 },
    hint: (d, failedAt) => {
      const c = hidden[failedAt], cs = capsOf(d), total = cs.reduce((a, b) => a + b, 0), st = Number(d.stores)
      if (failedAt === 0)
        return (
          <>
            Your servers handle about <b>{fmt(total)} req/s</b> together. This case sends up to <b>{fmt(c.need)}</b>.
          </>
        )
      if (failedAt === 1 && st === 0)
        return (
          <>
            Server A kept its shoppers’ sessions in memory. When it crashed, about <b>{Math.round((cs[0] / total) * 100)}%</b> of shoppers lost their
            logins and carts, and no other server could take them over.
          </>
        )
      if (failedAt === 1)
        return (
          <>
            After Server A crashed, the servers left handle about <b>{fmt(total - cs[0])} req/s</b>. This case sends up to <b>{fmt(c.need)}</b>.
          </>
        )
      if (st >= 2) return <>The session store crashed at peak, and too many requests failed while the servers switched to the standby.</>
      return (
        <>
          Every request reads its session from the store, and the store had <b>no standby</b>. When it crashed, no server could find anyone’s session.
        </>
      )
    },
  },

  math: {
    intro: <>Size the servers for a crash, then work out what the store has to carry.</>,
    scenario: (
      <>
        🛒 Peak <b>2,640 req/s</b> · a small server handles <b>{fmt(CAP)}</b> for <b>$100</b> · a session store handles <b>{fmt(STORE_CAP)}</b> for{' '}
        <b>${STORE_PRICE}</b> · every request reads its session once · budget <b>${BUDGET}/mo</b>.
      </>
    ),
    rows: [
      {
        id: 'peak', label: 'Small servers for the peak', formula: '2,640 ÷ 1,000, rounded up', unit: 'servers', answer: 3, accept: v => v === 3,
        hint: v => (v === 2 ? <>2,640 ÷ 1,000 = 2.64. Two servers cover only 2,000. Round <b>up</b>.</> : '2,640 ÷ 1,000 = 2.64, then round up.'),
      },
      {
        id: 'spare', label: 'With one spare for the crash', formula: '3 + 1', unit: 'servers', answer: 4, accept: v => v === 4,
        hint: () => 'After one crashes, the rest must still cover the peak: add one.', note: 'This only works once servers are stateless ✓',
      },
      {
        id: 'lost', label: 'Shoppers who lose their cart if 1 of 4 sticky servers crashes', formula: '1 ÷ 4 × 100', unit: '%', answer: 25, accept: v => v === 25 || v === 0.25,
        hint: () => 'Each sticky server holds an equal share of the shoppers, and that share goes with it.', note: 'Far over 2% ✗: sessions must leave the servers',
      },
      {
        id: 'reads', label: 'Session reads per second at peak', formula: '2,640 requests × 1 read each', unit: 'req/s', answer: 2640, accept: v => v === 2640,
        hint: () => 'Every request reads its session once, so the store sees the whole peak.', note: 'Under 4,000 ✓: one store is big enough, the second is the standby',
      },
      {
        id: 'cost', label: 'Monthly cost', formula: '4 × $100 + 2 × $60', unit: '$', answer: 520, accept: v => v === 520,
        hint: () => 'Four small servers, plus the store and its standby.', note: 'The cheapest design that passes ✓',
      },
    ],
    plan: { servers: 4, medium: 0, stores: 2 },
    planText: '4 small servers, a session store and a standby store, $520/mo.',
  },

  quiz: [
    {
      tag: 'Basics',
      q: <>With <b>sticky sessions</b>, where does a shopper’s cart live?</>,
      options: [
        { text: 'In the memory of the one server they’re stuck to', correct: true, why: 'That’s why the load balancer has to send them back to the same server every time.' },
        { text: 'In the load balancer', why: 'The balancer only remembers which server a shopper belongs to, not their cart.' },
        { text: 'Copied to every server', why: 'Then any server could take any shopper and nobody would need to be sticky.' },
        { text: 'In the database', why: 'Then the servers would be stateless, and stickiness wouldn’t be needed.' },
      ],
    },
    {
      tag: '+ a crash',
      q: <>You have <b>4 sticky servers</b>, each with an equal share of shoppers. One crashes. What share of shoppers lose their carts?</>,
      options: [
        { text: 'None: the other three take over', why: 'The other three can take the traffic, but they don’t have those sessions.' },
        { text: '25%', correct: true, why: 'One server in four held a quarter of the sessions, and they died with it.' },
        { text: '75%', why: 'That’s the share whose server survived.' },
        { text: '100%', why: 'Only the crashed server’s shoppers are affected.' },
      ],
    },
    {
      tag: '+ more servers',
      q: <>To lose fewer carts, you go from 4 to <b>8 sticky servers</b>. One crashes. Is the problem solved?</>,
      options: [
        { text: 'Yes: no shopper loses a cart now', why: 'Whichever server dies still takes its shoppers’ sessions with it.' },
        { text: 'No: 12.5% still lose their carts, because the sessions still live in the server', correct: true, why: 'More servers make each loss smaller, but every crash still loses someone. The fix is to move the sessions out.' },
        { text: 'It gets worse: 50% lose their carts', why: 'Each server holds a smaller share now, one in eight.' },
        { text: 'Yes, as long as the servers are bigger', why: 'Size doesn’t matter: memory is lost when the machine dies.' },
      ],
    },
    {
      tag: '+ a store',
      q: <>Sessions now live in a <b>shared session store</b>. Server A crashes. What happens to its shoppers?</>,
      options: [
        { text: 'They’re logged out', why: 'Their sessions are in the store, not in Server A.' },
        { text: 'After the health check notices, other servers pick them up with their carts intact', correct: true, why: 'Any server can read any session from the store, so a crash costs only the requests in the gap.' },
        { text: 'They wait until Server A restarts', why: 'They don’t need A any more: the servers are interchangeable.' },
        { text: 'The store crashes too', why: 'The store is a separate machine; it doesn’t notice Server A at all.' },
      ],
    },
    {
      tag: '+ the store dies',
      q: <><b>4 stateless servers</b> and one session store, <b>no standby</b>. The store crashes. What happens?</>,
      options: [
        { text: 'Only a quarter of shoppers are affected', why: 'Every request reads its session from the one store, so everyone is affected.' },
        { text: 'Nothing: the servers remember the sessions', why: 'Stateless servers keep nothing between requests. That was the point.' },
        { text: 'Every shopper is stuck: the store is a single point of failure', correct: true, why: 'Moving the state didn’t remove it. The store needs a standby, just like the database.' },
        { text: 'The load balancer switches to sticky sessions', why: 'A balancer can’t bring back sessions that only the store had.' },
      ],
    },
    {
      tag: '+ sizing',
      q: <>Peak <b>3,300 req/s</b>, small servers handle <b>1,000</b> each, and one server may crash. What’s the <b>fewest</b> stateless servers that works?</>,
      options: [
        { text: '3', why: '3,000 doesn’t even cover the peak.' },
        { text: '4', why: '4 covers the peak, but after one crash only 3,000 is left.' },
        { text: '5', correct: true, why: '3,300 ÷ 1,000 rounds up to 4, plus one spare for the crash.' },
        { text: '6', why: 'That works, but 5 already survives one crash.' },
      ],
    },
    {
      tag: '+ no store',
      q: <>Someone suggests keeping the session in a <b>signed cookie</b> in the shopper’s browser instead of a store. What do you give up?</>,
      options: [
        { text: 'Servers have to become sticky again', why: 'Every request carries its own cookie, so any server can read it.' },
        { text: 'You can’t easily log someone out before the cookie expires, and it must stay small', correct: true, why: 'The browser holds the session, so you can’t delete it on your side, and cookies are limited to a few kilobytes.' },
        { text: 'Shoppers lose their carts when a server crashes', why: 'The cookie lives in the browser, so a server crash doesn’t touch it.' },
        { text: 'Nothing: cookies are always better', why: 'Nothing is free: a cookie trades the store for less control.' },
      ],
    },
  ],
}
