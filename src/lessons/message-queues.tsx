import type { NodeSpec, Topology } from '../sim/types'
import type { TrafficCase } from '../sim/runner'
import { SERVER_COLORS } from '../render/palette'
import { designCost } from './designs'
import { fmt, steadyExamples } from './shop'
import type { Design, Lesson, PartDef } from './types'

const BUDGET = 400
const WORKER_CAP = 600
/** Each order takes this long to work through (card, stock, email): the slow part the shopper stops waiting for once there's a queue. */
const WORK_S = 0.15
const MAX_WAIT = 5
const NAMES = 'ABCD'
const QUEUES = {
  queueS: { name: 'Small queue', orders: 2000, price: 30 },
  queueT: { name: 'Medium queue', orders: 3000, price: 40 },
  queueM: { name: 'Medium+ queue', orders: 6000, price: 50 },
  queueL: { name: 'Large queue', orders: 10000, price: 60 },
  queueX: { name: 'Huge queue', orders: 50000, price: 100 },
} as const
type QueueId = keyof typeof QUEUES
const QUEUE_IDS = Object.keys(QUEUES) as QueueId[]

const parts: PartDef[] = [
  { type: 'count', id: 'workers', icon: '⚙️', label: 'Order worker', spec: `$100/mo · ~${WORKER_CAP} orders/s`, price: 100, max: 4 },
  ...QUEUE_IDS.map(id => ({
    type: 'count' as const, id, icon: '📥', label: QUEUES[id].name,
    spec: `$${QUEUES[id].price}/mo · holds ${fmt(QUEUES[id].orders)} orders`, price: QUEUES[id].price, max: 1,
  })),
]

const queueOf = (d: Design): QueueId | undefined => QUEUE_IDS.find(id => Number(d[id]) > 0)

/** Shoppers → web server → (order queue, or a plain load balancer) → workers. */
function shop(workers: number, queueOrders: number | null): Topology {
  const ids = Array.from({ length: workers }, (_, i) => `w${i}`)
  const middle: NodeSpec =
    queueOrders == null
      ? { id: 'lb', kind: 'balancer', col: 2, label: 'Load balancer', rule: 'least', to: ids }
      : { id: 'q', kind: 'queue', col: 2, label: 'Order queue', capacity: queueOrders / 50, maxWait: MAX_WAIT, to: ids }
  return {
    colX: [70, 225, 420, 630],
    nodes: [
      { id: 'shop', kind: 'shoppers', col: 0, label: 'Shoppers', to: ['web'] },
      { id: 'web', kind: 'server', col: 1, label: 'Web server', capacity: 5000, color: '#3b82f6', to: workers ? [middle.id] : [] },
      ...(workers ? [middle] : []),
      ...ids.map((id, i) => ({ id, kind: 'server' as const, col: 3, label: `Worker ${NAMES[i]}`, capacity: WORKER_CAP, color: SERVER_COLORS[i + 1], workS: WORK_S })),
    ],
  }
}
const topology = (d: Design) => { const q = queueOf(d); return shop(Number(d.workers), q ? QUEUES[q].orders : null) }

const rush = (base: number, peak: number, start: number, len: number) => (t: number) => (t >= start && t < start + len ? peak : Math.min(base, base * t))
const hidden: TrafficCase[] = [
  { name: 'Quiet morning', desc: '400 orders/s', need: 400, at: t => Math.min(400, 400 * t), dur: 5, from: 1.5 },
  { name: 'Busy day', desc: '1,000 orders/s, all day long', need: 1000, at: t => Math.min(1000, 1000 * t), dur: 11, from: 2 },
  { name: 'Flash sale', desc: '600 → 2,500 orders/s for 3 seconds', need: 2500, at: rush(600, 2500, 2, 3), dur: 13, from: 1.5 },
  { name: 'Second wave', desc: '600 → 2,200 orders/s for 4 seconds', need: 2200, at: rush(600, 2200, 2, 4), dur: 14, from: 1.5 },
]

export const messageQueues: Lesson = {
  id: 'message-queues',
  section: 'going-further',
  order: 7,
  kicker: 'LESSON 07 // GOING FURTHER',
  title: 'Message Queues',
  lede: 'Say “got it” straight away, and do the slow work a moment later.',
  command: './learn message_queues',
  times: ['~1 min', '~3 min', '~3 min', '~3 min', '~3 min', '~2 min'],
  difficulty: 2,
  brief: { job: 'Rushes of 2,500 orders/s, and no order waits over 5 seconds. Stay within $400/month.' },

  problem: {
    text: (
      <>
        <p>
          Every order needs real work: charge the card, update the stock, send the email. Two <b>order workers</b> do it, about{' '}
          <b>600 orders a second</b> each. The web server in front is fast; the workers are the slow part.
        </p>
        <p>
          Your big sale starts in a minute. <b>Drag the traffic up</b> to the rush you expect.
        </p>
      </>
    ),
    brokenText: (
      <>
        💥 <b>The rush is bigger than the workers.</b> Orders that can’t start right away are dropped, and those shoppers see an error at the worst
        possible moment: while paying.
        <br />
        <br />
        The rush only lasts a few seconds. Couldn’t those orders just… wait their turn?
      </>
    ),
    topology: shop(2, null),
    slider: { min: 200, max: 3000, step: 100, start: 600 },
    breakAt: { failPct: 0.08, forSeconds: 1 },
  },

  learn: [
    {
      title: 'Slow work behind a fast front',
      text: (
        <>
          The web server takes the order, then a <b>worker</b> does the slow part. Right now the load balancer hands each order straight to a
          worker, and the shopper waits until the worker is done.
        </>
      ),
      topology: shop(2, null),
      traffic: 800,
    },
    {
      title: 'A rush overwhelms the workers',
      text: (
        <>
          At <b>2,000 orders a second</b> the two workers (1,200 together) fall behind at once. Their own waiting lines are short, so the extra
          orders are dropped.
        </>
      ),
      topology: shop(2, null),
      traffic: 2000,
    },
    {
      title: 'A queue: take a ticket',
      text: (
        <>
          A <b>message queue</b> sits between the two. It accepts every order instantly and replies “order received”, so the shopper is done in a
          blink. The order waits in the queue as a <b>job</b> until a worker is free. Look at the reply time: it no longer includes the slow work.
        </>
      ),
      topology: shop(2, 10000),
      traffic: 1000,
    },
    {
      title: 'A buffer, not magic',
      text: (
        <>
          Now 2,000 orders a second keep coming. The queue fills up, because the workers still only finish 1,200. Orders waiting longer than{' '}
          <b>{MAX_WAIT} seconds</b> are thrown away (nobody wants a parcel a week late). A queue gets you through a <b>short</b> rush; it can’t fix
          workers that are too slow all the time.
        </>
      ),
      topology: shop(2, 10000),
      traffic: 2000,
    },
    {
      title: 'Now or later?',
      text: (
        <>
          Doing work later is called <b>asynchronous</b> processing. It works for things the shopper doesn’t need to see right now: emails,
          invoices, stock updates. A product page can’t wait in a queue, because the shopper needs the answer immediately.
        </>
      ),
      topology: shop(2, 10000),
      traffic: 1000,
    },
    {
      title: 'Recap',
      text: (
        <>
          A <b>message queue</b> lets the front reply at once and the workers catch up later. It soaks up <b>short rushes</b>: the extra orders wait
          instead of failing. Size it to hold a whole rush, and buy enough workers for the <b>average</b> load, or the queue never empties.
        </>
      ),
      topology: shop(2, 10000),
      traffic: 900,
    },
  ],

  build: {
    task: (
      <>
        <b>The job.</b> Normal days bring up to <b>1,000 orders/s</b>. Flash sales bring rushes of <b>2,500 orders/s</b> for a few seconds. An
        order may wait at most <b>{MAX_WAIT} seconds</b> before a worker starts it.
        <br />
        Keep failed orders under <b>2%</b>, within <b>${BUDGET}/month</b>. One queue at a time.
      </>
    ),
    budget: BUDGET,
    parts,
    start: { workers: 2, queueS: 0, queueT: 0, queueM: 0, queueL: 0, queueX: 0 },
    group: { parts: QUEUE_IDS, max: 1 },
    topology,
    isEmpty: d => Number(d.workers) === 0,
    describe: d => {
      const n = Number(d.workers), q = queueOf(d)
      return `${n} worker${n === 1 ? '' : 's'} · ${q ? QUEUES[q].name.toLowerCase() : 'no queue'} · $${designCost(parts, d)}/mo`
    },
    practice: { min: 100, max: 500, step: 100, start: 300, note: 'Your load-testing tool only goes up to 500 orders/s.' },
    examples: steadyExamples([200, 300, 500]),
  },

  submit: {
    cases: hidden,
    maxFailPct: 0.02,
    seed: 7,
    best: { workers: 2, queueS: 0, queueT: 0, queueM: 1, queueL: 0, queueX: 0 },
    hint: (d, failedAt) => {
      const c = hidden[failedAt], n = Number(d.workers), cap = n * WORKER_CAP, q = queueOf(d)
      const steady = failedAt < 2
      if (steady && cap < c.need)
        return q ? (
          <>
            Your workers finish about <b>{fmt(cap)} orders/s</b>, but <b>{fmt(c.need)}</b> keep arriving. The queue only delays the problem: orders
            waited too long and were thrown away.
          </>
        ) : (
          <>
            This case needs about <b>{fmt(c.need)} orders/s</b>, and your workers finish about <b>{fmt(cap)}</b>.
          </>
        )
      const len = failedAt === 2 ? 3 : 4
      const backlog = Math.max(0, (c.need - cap) * len)
      if (!q)
        return (
          <>
            During the rush <b>{fmt(c.need)} orders/s</b> arrived, but your workers finish about <b>{fmt(cap)}</b>. With nowhere to wait, the extra
            orders were dropped.
          </>
        )
      if (backlog > QUEUES[q].orders)
        return (
          <>
            The rush left about <b>{fmt(backlog)} orders</b> waiting, but your queue holds only <b>{fmt(QUEUES[q].orders)}</b>.
          </>
        )
      return (
        <>
          About <b>{fmt(backlog)} orders</b> piled up, and at <b>{fmt(cap)}/s</b> the last of them waited too long (more than {MAX_WAIT} seconds).
        </>
      )
    },
  },

  math: {
    intro: <>A queue turns a rush into a waiting line. Work out how long the line gets, and how long the last order waits.</>,
    scenario: (
      <>
        📦 Normal: <b>1,000 orders/s</b> · rush: <b>2,500 orders/s for 3 s</b>, then a second wave of <b>2,200 for 4 s</b> · a worker finishes <b>600 orders/s</b> · queues hold{' '}
        <b>2,000</b>, <b>3,000</b>, <b>6,000</b>, <b>10,000</b> or <b>50,000</b> orders · max wait <b>{MAX_WAIT} s</b> · budget <b>${BUDGET}/mo</b>.
      </>
    ),
    rows: [
      {
        id: 'workers', label: 'Workers for a normal day', formula: '1,000 ÷ 600, rounded up', unit: 'workers', answer: 2, accept: v => v === 2,
        hint: () => '1,000 ÷ 600 ≈ 1.7. Round up: you can’t buy part of a worker.',
      },
      {
        id: 'backlog', label: 'Orders left waiting after the flash sale', formula: '(2,500 − 1,200) × 3 seconds', unit: 'orders', answer: 3900, accept: v => v === 3900,
        hint: v => (v === 7500 ? 'That’s every order in the rush. Two workers finish 1,200 a second of them; only the rest waits.' : 'Each second 2,500 arrive and 1,200 get done. Multiply the difference by 3.'),
      },
      {
        id: 'backlog2', label: 'Orders left waiting after the second wave', formula: '(2,200 − 1,200) × 4 seconds', unit: 'orders', answer: 4000, accept: v => v === 4000,
        hint: () => 'Each second 2,200 arrive and 1,200 get done. Multiply the difference by 4.', note: 'The bigger of the two: the queue must hold 4,000 ✓',
      },
      {
        id: 'size', label: 'Smallest queue that holds it', formula: 'first size ≥ the biggest backlog', unit: 'orders', answer: 6000, accept: v => v === 6000,
        hint: v => (v === 3000 ? '3,000 is short of 3,900 and of 4,000.' : v > 6000 ? 'That holds it, but it’s more queue than you need.' : 'Which of 2,000 / 3,000 / 6,000 / 10,000 / 50,000 is the first one at or above 4,000?'),
        note: 'The medium+ queue ✓',
      },
      {
        id: 'wait', label: 'Wait for the last order', formula: '4,000 ÷ 1,200 orders/s', unit: 's', answer: 3.33, accept: v => v >= 3.3 && v <= 3.4,
        hint: () => 'Two workers clear 1,200 orders a second. How long for 4,000?', note: 'Under the 5-second limit ✓',
      },
      {
        id: 'cost', label: 'Monthly cost', formula: '2 × $100 + $50', unit: '$', answer: 250, accept: v => v === 250,
        hint: () => 'Two workers and the medium+ queue.', note: 'The cheapest design that passes. A bigger queue or a third worker passes too, but costs more ✓',
      },
    ],
    plan: { workers: 2, queueS: 0, queueT: 0, queueM: 1, queueL: 0, queueX: 0 },
    planText: '2 workers + a medium+ queue (6,000 orders), $250/mo.',
  },

  quiz: [
    {
      tag: 'Basics',
      q: <>What does a message queue let your shop do?</>,
      options: [
        { text: 'Finish every order faster', why: 'The work takes just as long. What changes is that the shopper doesn’t wait for it.' },
        { text: 'Reply to the shopper now and do the slow work a bit later', correct: true, why: 'The queue accepts the job instantly; workers pick it up when they’re free.' },
        { text: 'Skip the slow work', why: 'Every job still gets done, just not while the shopper waits.' },
        { text: 'Block bots', why: 'That’s a rate limiter’s job. A queue holds work.' },
      ],
    },
    {
      tag: 'Math',
      q: <>A rush brings <b>3,000 orders/s for 2 seconds</b>. Your workers finish <b>1,000/s</b>. How many orders are waiting when it ends?</>,
      options: [
        { text: '2,000', why: 'That’s one second’s worth. The rush lasts two.' },
        { text: '4,000', correct: true, why: '(3,000 − 1,000) × 2 = 4,000 orders still waiting.' },
        { text: '6,000', why: 'That’s every order in the rush, but the workers finish 2,000 of them during it.' },
        { text: '0', why: 'The workers can’t keep up during the rush, so a line builds.' },
      ],
    },
    {
      tag: 'Limits',
      q: <>When does adding a queue <b>not</b> help?</>,
      options: [
        { text: 'When rushes are short', why: 'That’s exactly when a queue shines: it holds the extra for a moment.' },
        { text: 'When more work arrives than the workers can ever finish', correct: true, why: 'The line just grows until jobs expire or the queue overflows. You need more workers.' },
        { text: 'When orders are small', why: 'Size doesn’t matter much. Arrival rate versus finishing rate does.' },
        { text: 'When there are two workers', why: 'The number of workers isn’t the issue; whether they keep up on average is.' },
      ],
    },
    {
      tag: 'Now or later',
      q: <>Which of these is a good fit for a queue?</>,
      options: [
        { text: 'Showing the product page', why: 'The shopper is staring at the screen waiting for it. It must happen now.' },
        { text: 'Sending the order-confirmation email', correct: true, why: 'Nobody minds if it arrives a few seconds later, so it can wait in line.' },
        { text: 'Checking the password at login', why: 'The shopper can’t continue until it’s checked.' },
        { text: 'Showing the search results', why: 'The shopper needs those immediately.' },
      ],
    },
  ],
}
