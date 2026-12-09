import { REQ_PER_DOT } from '../sim/constants'
import type { CaseEvent, NodeSpec, Topology } from '../sim/types'
import type { TrafficCase } from '../sim/runner'
import { designCost } from './designs'
import { fmt } from './shop'
import type { Design, Lesson, PartDef } from './types'

const WEB_CAP = 4000
const PAY_CAP = 2000
const PAY_SHARE = 0.25
const CALL_TIMEOUT_S = 5
const BASE_SLOTS = 1000
const BLOCK_SLOTS = 500
const BLOCK_PRICE = 60
const MAX_BLOCKS = 4
const BUDGET = 250
/** slots the web server's own work (browsing) keeps busy, on top of the calls it is waiting on */
const OWN_SLOTS = 50

type BreakerKey = 'none' | 'quick' | 'twitchy' | 'tight' | 'cautious' | 'lenient'
interface BreakerPick { label: string; slowS?: number; slowReq?: number }
const BREAKERS: Record<BreakerKey, BreakerPick> = {
  none: { label: 'No breaker: keep waiting on every call' },
  quick: { label: 'Hair-trigger: slow after 0.6 s, open after 100 slow requests', slowS: 0.6, slowReq: 100 },
  twitchy: { label: 'Twitchy: slow after 1 s, open after 100 slow requests', slowS: 1, slowReq: 100 },
  tight: { label: 'Tight: slow after 1 s, open after 1,000 slow requests', slowS: 1, slowReq: 1000 },
  cautious: { label: 'Cautious: slow after 1.6 s, open after 1,000 slow requests', slowS: 1.6, slowReq: 1000 },
  lenient: { label: 'Lenient: slow after 2.2 s, open after 1,000 slow requests', slowS: 2.2, slowReq: 1000 },
}
const COOLDOWN_S = 3
const breakerSpec = (k: BreakerKey): NodeSpec['breaker'] => {
  const b = BREAKERS[k]
  return b.slowS == null ? undefined : { slowS: b.slowS, failures: (b.slowReq ?? 0) / REQ_PER_DOT, windowS: 5, cooldownS: COOLDOWN_S }
}

const parts: PartDef[] = [
  { type: 'choice', id: 'breaker', label: 'Circuit breaker on payment calls', options: (Object.keys(BREAKERS) as BreakerKey[]).map(value => ({ value, label: BREAKERS[value].label })) },
  { type: 'count', id: 'blocks', icon: '🧵', label: 'Extra worker slots', spec: `$${BLOCK_PRICE}/mo · +${fmt(BLOCK_SLOTS)} slots (you start with ${fmt(BASE_SLOTS)})`, price: BLOCK_PRICE, max: MAX_BLOCKS },
]

interface ShopOptions { pool?: number; timeout?: boolean; breaker?: BreakerKey }
/** Shoppers → web server → payment service. A quarter of requests pay; the rest only browse and never touch payments. */
function shop(o: ShopOptions = {}): Topology {
  return {
    colX: [110, 360, 620],
    nodes: [
      { id: 'shop', kind: 'shoppers', col: 0, label: 'Shoppers', to: ['web'], writeShare: PAY_SHARE, timeoutS: 3 },
      {
        id: 'web', kind: 'server', col: 1, label: 'Web server', capacity: WEB_CAP, color: '#3b82f6', writeTo: 'pay',
        pool: o.pool, callTimeoutS: o.timeout ? CALL_TIMEOUT_S : undefined, breaker: breakerSpec(o.breaker ?? 'none'),
      },
      { id: 'pay', kind: 'server', col: 2, label: 'Payment service', capacity: PAY_CAP, color: '#10b981' },
    ],
  }
}
const slotsOf = (d: Design) => BASE_SLOTS + Number(d.blocks ?? 0) * BLOCK_SLOTS
const topology = (d: Design) => shop({ pool: slotsOf(d), timeout: true, breaker: d.breaker as BreakerKey })

const hang = (at: number, s = 12): CaseEvent => ({ at, kind: 'lag', node: 'pay', s })
const heal = (at: number): CaseEvent => ({ at, kind: 'lag', node: 'pay', s: 0 })
const steady = (v: number) => (t: number) => Math.min(v, v * t)

const hidden: TrafficCase[] = [
  { name: 'Normal day', desc: '2,400 req/s, payments healthy', need: 2400, at: steady(2400), dur: 7, from: 2 },
  {
    name: 'Slow afternoon', desc: '2,400 req/s; the payment service is a little slower than usual, but works', need: 2400, at: steady(2400), dur: 9, from: 3,
    events: [{ at: 0.1, kind: 'lag', node: 'pay', s: 0.4 }],
  },
  {
    name: 'Payment blip', desc: '2,400 req/s; payments hang for 0.6 s, then recover by themselves', need: 2400, at: steady(2400), dur: 11, from: 3,
    events: [{ at: 3, kind: 'lag', node: 'pay', s: 1.5 }, { at: 3.6, kind: 'lag', node: 'pay', s: 0 }],
  },
  {
    name: 'Payments go down at peak', desc: '3,000 req/s; the payment service hangs and stays hung', need: 3000, at: steady(3000), dur: 12, from: 2,
    events: [hang(2)], maxFailPct: 0.3,
  },
  {
    name: 'Payments come back', desc: '2,400 req/s; payments hang for 3 s, then recover; measured well after', need: 2400, at: steady(2400), dur: 22, from: 14,
    events: [hang(2), heal(5)],
  },
]

export const circuitBreakers: Lesson = {
  id: 'circuit-breakers',
  section: 'going-further',
  order: 15,
  kicker: 'LESSON 15 // GOING FURTHER',
  title: 'Circuit Breakers',
  lede: 'When a neighbour hangs, don’t wait for it: fail fast, and protect everyone else.',
  command: './learn circuit-breakers',
  times: ['~1 min', '~4 min', '~4 min', '~4 min', '~4 min', '~2 min'],
  difficulty: 3,
  brief: { job: '2,400–3,000 req/s and a payment service that hangs. Keep browsing up within $250/month.' },

  problem: {
    text: (
      <>
        <p>
          Your web server shows pages and, when a shopper pays, calls a separate <b>payment service</b>. Three quarters of requests only browse and never
          touch payments. The web server has <b>1,500 worker slots</b>: each request in progress uses one, until it is answered.
        </p>
        <p>
          In a few seconds the payment service will <b>hang</b>: it takes requests and never answers. <b>Watch the web server’s slots.</b>
        </p>
      </>
    ),
    brokenText: (
      <>
        💥 <b>Even browsing is down.</b> The payment service only hung, and only payments needed it. But every payment request kept its worker slot while
        it waited, so the slots ran out, and then <b>every</b> request was turned away, including pages that never touch payments.
        <br />
        <br />
        This is a <b>cascading failure</b>: one slow neighbour takes everyone down.
      </>
    ),
    topology: shop({ pool: 1500 }),
    slider: { min: 1000, max: 3000, step: 200, start: 2400 },
    breakAt: { failPct: 0.5, forSeconds: 1 },
    events: [hang(3, 60)],
  },

  learn: [
    {
      title: 'A hung neighbour',
      text: (
        <>
          A hung service is worse than a dead one. A dead service refuses at once, so callers know. A hung one just <b>never answers</b>, so every
          caller waits. Watch the payment service hang and the web server’s <b>slots</b> (its bar) fill with waiting payments.
        </>
      ),
      topology: shop({ pool: 4000 }),
      traffic: 2400,
      events: [hang(1.5, 60)],
      replayLabel: 'Hang it again',
    },
    {
      title: 'Slots run out',
      text: (
        <>
          A web server can only work on so many requests at once: its <b>slots</b>. Waiting for payments keeps a slot busy. At 600 payment requests a
          second, a pool of 1,500 slots lasts 1,500 ÷ 600 = <b>2.5 seconds</b>. Then <b>everything</b> is refused, browsing too.
        </>
      ),
      topology: shop({ pool: 1500 }),
      traffic: 2400,
      events: [hang(1.5, 60)],
      replayLabel: 'Hang it again',
    },
    {
      title: 'A timeout puts a limit on waiting',
      text: (
        <>
          Give each call a <b>timeout</b>: after {CALL_TIMEOUT_S} s the web server gives up, tells the shopper “payment failed”, and frees the slot. The slots
          then stop filling at <b>600 × {CALL_TIMEOUT_S} = 3,000</b>. That is better than waiting forever, but still a lot of slots to rent.
        </>
      ),
      topology: shop({ pool: 4000, timeout: true }),
      traffic: 2400,
      events: [hang(1.5, 60)],
      replayLabel: 'Hang it again',
    },
    {
      title: 'A circuit breaker: stop calling',
      text: (
        <>
          A <b>circuit breaker</b> works like the one in your home: when something keeps going wrong, it <b>opens</b> and stops the flow. This one counts
          calls that are still unanswered after <b>1 second</b> as <b>slow</b>. After 1,000 slow requests it opens: payments now <b>fail at once</b>, without
          waiting, and the slots stay free for browsing. Only the payments fail, as they have to.
        </>
      ),
      topology: shop({ pool: 2000, timeout: true, breaker: 'tight' }),
      traffic: 2400,
      events: [hang(1.5, 60)],
      replayLabel: 'Hang it again',
    },
    {
      title: 'Half-open: is it back?',
      text: (
        <>
          A breaker that stayed open forever would never notice that payments recovered. So after a short <b>cooldown</b> ({COOLDOWN_S} s here) it goes{' '}
          <b>half-open</b> and lets <b>one trial request</b> through. If it is answered in time, the breaker <b>closes</b> and payments flow again. If not,
          it opens for another cooldown. Watch it trip, test and close.
        </>
      ),
      topology: shop({ pool: 2000, timeout: true, breaker: 'tight' }),
      traffic: 2400,
      events: [hang(1.5, 60), heal(5)],
      replayLabel: 'Replay the outage',
    },
    {
      title: 'Too jumpy is a failure too',
      text: (
        <>
          A breaker that opens too easily <b>causes</b> outages. Here a 0.6 s blip makes about 360 requests slow, and a breaker that opens after
          100 slow ones trips. The payment service has already recovered, but payments are refused for the whole cooldown. Choose the limits so a blip passes
          and a real outage does not.
        </>
      ),
      topology: shop({ pool: 2000, timeout: true, breaker: 'twitchy' }),
      traffic: 2400,
      events: [{ at: 2, kind: 'lag', node: 'pay', s: 1.5 }, { at: 2.6, kind: 'lag', node: 'pay', s: 0 }],
      replayLabel: 'Replay the blip',
    },
    {
      title: 'Recap',
      text: (
        <>
          A slow dependency is dangerous because callers <b>wait</b>, holding slots. A <b>timeout</b> caps the wait. A <b>circuit breaker</b> notices slow calls,
          opens, and <b>fails fast</b> so the slots stay free; it tests with a trial request and closes when the neighbour is back. Set it too jumpy and a blip
          takes payments down; too lenient and the slots fill before it opens. Slots cost money, so size them for the moment the breaker opens.
        </>
      ),
      topology: shop({ pool: 2000, timeout: true, breaker: 'tight' }),
      traffic: 2400,
    },
  ],

  build: {
    task: (
      <>
        <b>The job.</b> About <b>{fmt(2400)}–{fmt(3000)} req/s</b>; a quarter of them pay. The web server calls the payment service and gives up on a call after{' '}
        <b>{CALL_TIMEOUT_S} s</b>. You start with <b>{fmt(BASE_SLOTS)} worker slots</b>; the web server’s own browsing keeps about {OWN_SLOTS} of them busy.
        <br />
        Pick a breaker and buy enough slots that a payment outage <b>never takes browsing down</b>, without refusing payments when they are only a little slow.
        Stay within <b>${BUDGET}/month</b>.
      </>
    ),
    budget: BUDGET,
    parts,
    start: { breaker: 'none', blocks: 0 },
    topology,
    isEmpty: () => false,
    describe: d => `${d.breaker === 'none' ? 'No' : BREAKERS[d.breaker as BreakerKey].label.split(':')[0]} breaker · ${fmt(slotsOf(d))} slots · $${designCost(parts, d)}/mo`,
    practice: { min: 500, max: 2500, step: 500, start: 1500, note: 'Your load-testing tool can’t make the payment service hang: only the hidden cases do.' },
    examples: [1000, 2000, 2500].map((v, i) => ({ name: `Example ${i + 1}`, desc: `${fmt(v)} req/s, payments healthy`, need: v, at: () => v, dur: 3, from: 1 })),
  },

  submit: {
    cases: hidden,
    maxFailPct: 0.02,
    seed: 15,
    best: { breaker: 'tight', blocks: 2 },
    hint: (d, failedAt) => {
      const b = d.breaker as BreakerKey
      if (failedAt === 1)
        return (
          <>
            The payment service was only <b>a little slower</b> (about 0.8 s a call), but this breaker counts anything over {BREAKERS[b].slowS} s as slow. It
            opened and refused every payment even though they would have worked.
          </>
        )
      if (failedAt === 2)
        return (
          <>
            A 0.6 s blip made about <b>360</b> requests slow. This breaker opens after {BREAKERS[b].slowReq ?? 'too few'} of them, so it tripped and
            refused payments for the whole cooldown, though the payment service had already recovered.
          </>
        )
      if (failedAt === 3 && b === 'none')
        return (
          <>
            With no breaker, every payment request waits the full {CALL_TIMEOUT_S} s for its answer: <b>750 × {CALL_TIMEOUT_S} = 3,750</b> slots in use, more than
            the <b>{fmt(slotsOf(d))}</b> you have, and more than you can buy. The slots ran out and browsing was refused too.
          </>
        )
      if (failedAt === 3)
        return (
          <>
            The waiting payments filled all <b>{fmt(slotsOf(d))}</b> worker slots before the breaker could open, so browsing was refused too. Count the slots in
            use at the moment it opens.
          </>
        )
      if (failedAt === 4)
        return <>After the payment service came back, payments kept failing. Look at what the breaker did while the service was down.</>
      return <>Look at which case failed and how much traffic it sent.</>
    },
  },

  math: {
    intro: <>Work out how many slots are in use at the moment the breaker opens, then buy just enough.</>,
    scenario: (
      <>
        🔌 Peak <b>3,000 req/s</b>, <b>25%</b> of them pay · calls wait up to <b>{CALL_TIMEOUT_S} s</b> · the <b>Tight</b> breaker calls a call slow after{' '}
        <b>1 s</b> and opens after <b>1,000</b> slow requests · browsing keeps about <b>{OWN_SLOTS}</b> slots busy · you start with <b>{fmt(BASE_SLOTS)}</b> slots,
        <b> +{BLOCK_SLOTS}</b> per <b>${BLOCK_PRICE}</b> block · a call normally takes <b>0.4 s</b> · a blip: <b>0.6 s</b> at <b>600</b> payments/s.
      </>
    ),
    rows: [
      {
        id: 'pay', label: 'Payment requests per second at the peak', formula: '3,000 × 0.25', unit: 'req/s', answer: 750, accept: v => v === 750,
        hint: () => 'A quarter of the peak traffic pays.',
      },
      {
        id: 'nobreaker', label: 'Slots held with no breaker (calls wait the full timeout)', formula: '750 × 5', unit: 'slots', answer: 3750, accept: v => v === 3750,
        hint: () => 'Payments per second times how long each one waits.', note: 'More than the 3,000 slots you can buy ✗: without a breaker the slots always run out',
      },
      {
        id: 'waiting', label: 'Slots held by calls still waiting when the first one counts as slow', formula: '750 × 1', unit: 'slots', answer: 750, accept: v => v === 750,
        hint: () => 'For the first second, every payment request is still waiting.',
      },
      {
        id: 'open', label: 'Slots held when the breaker opens', formula: '750 + 1,000', unit: 'slots', answer: 1750, accept: v => v === 1750,
        hint: () => 'The waiting calls, plus the 1,000 slow requests it counted before opening.',
      },
      {
        id: 'need', label: 'Slots needed in total', formula: '1,750 + 50', unit: 'slots', answer: 1800, accept: v => v >= 1800 && v <= 1850,
        hint: () => 'Add the slots browsing keeps busy.', note: 'The pool must hold this at the moment the breaker opens',
      },
      {
        id: 'blocks', label: 'Extra 500-slot blocks to buy', formula: '(1,800 − 1,000) ÷ 500, rounded up', unit: 'blocks', answer: 2, accept: v => v === 2,
        hint: v => (v === 1 ? '1 block gives 1,500 slots: not enough. Round up.' : 'You need 800 more slots than you start with.'),
        note: 'You can only buy whole blocks',
      },
      {
        id: 'cost', label: 'Monthly cost', formula: '2 × $60', unit: '$', answer: 120, accept: v => v === 120,
        hint: () => 'Two blocks at $60 each.', note: 'The cheapest design that passes. Other breakers pass too, but need more slots ✓',
      },
      {
        id: 'afternoon', label: 'How long a call takes on the slow afternoon', formula: '0.4 normal + 0.4 extra', unit: 's', answer: 0.8, accept: v => v >= 0.75 && v <= 0.85,
        hint: () => 'The usual 0.4 s, plus the 0.4 s the payment service adds.', note: 'Over the Hair-trigger’s 0.6 s ✗: it calls every payment slow and opens. Under 1 s ✓',
      },
      {
        id: 'blip', label: 'Slow requests in a 0.6 s blip', formula: '600 × 0.6', unit: 'requests', answer: 360, accept: v => v === 360,
        hint: () => 'Payments per second times the length of the blip.', note: 'More than the Twitchy breaker’s 100 ✗ (it opens); fewer than 1,000 ✓',
      },
    ],
    plan: { breaker: 'tight', blocks: 2 },
    planText: 'The Tight breaker (slow after 1 s, open after 1,000) and 2 extra blocks of slots, 2,000 in all: $120/mo.',
  },

  quiz: [
    {
      tag: 'Cascades',
      q: <>A payment service hangs. Why can <b>product pages</b>, which never call it, stop working too?</>,
      options: [
        { text: 'The pages secretly depend on payments', why: 'These pages never call it. The link is the shared worker slots, not the data.' },
        { text: 'Waiting payment requests use up the web server’s worker slots, until none are left for anyone', correct: true, why: 'Every request in progress holds a slot. If payments hold them for a long time, browsing finds none free.' },
        { text: 'The web server crashes when it sees an error', why: 'It keeps running. It simply has no free slot for new requests.' },
        { text: 'The load balancer sends traffic to the wrong place', why: 'Routing is fine. The problem is inside the web server.' },
      ],
    },
    {
      tag: 'Math',
      q: <>A web server has <b>2,000</b> slots and sends <b>500 payment requests/s</b> to a service that hangs, with no timeout. How long until the slots run out?</>,
      options: [
        { text: '0.25 s', why: 'That’s 500 ÷ 2,000, upside down.' },
        { text: '4 seconds', correct: true, why: '2,000 slots ÷ 500 per second = 4 s. After that, everything is refused.' },
        { text: '40 seconds', why: 'Check the units: slots are in requests, and the rate is per second.' },
        { text: 'Never: slots free themselves', why: 'A slot is only freed when the call is answered, and a hung service never answers.' },
      ],
    },
    {
      tag: 'States',
      q: <>A circuit breaker is <b>open</b>. A shopper pays. What happens?</>,
      options: [
        { text: 'It waits for the full timeout, then fails', why: 'Waiting is exactly what an open breaker avoids.' },
        { text: 'It fails at once, without calling the payment service', correct: true, why: 'Fail fast: the shopper gets an error quickly, and no slot is tied up.' },
        { text: 'It goes to the payment service at low priority', why: 'An open breaker sends nothing at all to the service.' },
        { text: 'It is retried until it works', why: 'That would put the load back. An open breaker stops the calls.' },
      ],
    },
    {
      tag: 'Tuning',
      q: <>A breaker opens after only <b>2</b> slow requests. The payment service has a half-second blip and recovers. What do shoppers see?</>,
      options: [
        { text: 'Nothing: it recovered', why: 'The breaker doesn’t know that. It stays open until its cooldown ends.' },
        { text: 'Payments are refused for the whole cooldown, though the service is already fine', correct: true, why: 'A breaker that’s too jumpy turns a blip into an outage.' },
        { text: 'The whole site goes down', why: 'Only payments fail; browsing keeps its slots.' },
        { text: 'Payments are slower but work', why: 'An open breaker refuses payments, it doesn’t slow them.' },
      ],
    },
    {
      tag: 'Half-open',
      q: <>Why does a breaker send one <b>trial request</b> after its cooldown?</>,
      options: [
        { text: 'To find out whether the service has recovered, without risking a flood', correct: true, why: 'One request is cheap. If it is answered in time, the breaker closes; if not, it opens again.' },
        { text: 'To warm up the cache', why: 'Caches aren’t involved here.' },
        { text: 'To punish the shopper who sent it', why: 'Nothing personal: any one request can be the trial.' },
        { text: 'So the breaker stays open forever', why: 'The trial is how it closes again.' },
      ],
    },
  ],
}
