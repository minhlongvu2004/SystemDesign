import type { CaseEvent, NodeSpec, Topology } from '../sim/types'
import type { TrafficCase } from '../sim/runner'
import { designCost } from './designs'
import { fmt } from './shop'
import type { Design, Lesson, PartDef } from './types'

const BUDGET = 100
const KEYS_PRICE = 40
const AVG_ORDER = 50

type Policy = 'none' | 'once' | 'backoff'
const POLICIES: Record<Policy, { label: string; retry?: NonNullable<NodeSpec['retry']> }> = {
  none: { label: 'Don’t retry: show an error' },
  once: { label: 'Retry once, after 0.3 s', retry: { max: 1, delayS: 0.3, backoff: false, jitter: false } },
  backoff: { label: 'Retry up to 3 times, with backoff + jitter', retry: { max: 3, delayS: 0.3, backoff: true, jitter: true } },
}
type Wait = 'short' | 'long'
const WAITS: Record<Wait, { label: string; s: number }> = { short: { label: 'Give up after 1 s', s: 1 }, long: { label: 'Give up after 5 s', s: 5 } }

const parts: PartDef[] = [
  { type: 'choice', id: 'policy', label: 'When a payment fails, the app should', options: (Object.keys(POLICIES) as Policy[]).map(value => ({ value, label: POLICIES[value].label })) },
  { type: 'choice', id: 'wait', label: 'The app waits for an answer', options: (Object.keys(WAITS) as Wait[]).map(value => ({ value, label: WAITS[value].label })) },
  { type: 'toggle', id: 'keys', icon: '🔑', label: 'Idempotency keys', spec: `$${KEYS_PRICE}/mo · each checkout sends a unique key; payments remembers keys and answers a repeat with the saved result`, price: KEYS_PRICE },
]

interface Shape { policy?: Policy; wait?: Wait; keys?: boolean }

/** The shoppers’ app (retry rule + timeout) → checkout server → payment service. Every request here is a payment: a write. */
function shop(o: Shape = {}): Topology {
  const policy = o.policy ?? 'once'
  return {
    colX: [90, 330, 600],
    nodes: [
      { id: 'shop', kind: 'shoppers', col: 0, label: 'Shoppers’ app', app: true, to: ['web'], retry: POLICIES[policy].retry, timeoutS: WAITS[o.wait ?? 'short'].s, writeShare: 1 },
      { id: 'web', kind: 'server', col: 1, label: 'Checkout server', capacity: 5000, color: '#3b82f6', to: ['pay'] },
      { id: 'pay', kind: 'server', col: 2, label: o.keys ? 'Payments · keys' : 'Payments', capacity: 3000, color: '#8b5cf6', dedupe: o.keys, receipts: true },
    ],
  }
}
const shapeOf = (d: Design): Shape => ({ policy: d.policy as Policy, wait: d.wait as Wait, keys: d.keys === true })
const topology = (d: Design) => shop(shapeOf(d))

const blink = (at: number): CaseEvent[] => [{ at, kind: 'kill', node: 'pay' }, { at: at + 0.4, kind: 'revive', node: 'pay' }]
/** For `forS` seconds, every payment that arrives takes `s` seconds to be answered. It still goes through. */
const hang = (at: number, s: number, forS = 1): CaseEvent[] => [{ at, kind: 'lag', node: 'pay', s }, { at: at + forS, kind: 'lag', node: 'pay', s: 0 }]

const steady = (v: number) => (t: number) => Math.min(v, v * t)
const hidden: TrafficCase[] = [
  { name: 'Checkout rush', desc: '1,500 payments/s', need: 1500, at: steady(1500), dur: 6, from: 1.5 },
  { name: 'Payments blink', desc: 'the payment service drops out for 0.4 s', need: 1500, at: steady(1500), dur: 8, from: 1.5, events: blink(3) },
  {
    name: 'Payments hang', desc: 'for 1 s, every payment takes 6 s to be answered (errors are fine here; charging twice isn’t)', need: 1500, at: steady(1500),
    dur: 12, from: 1.5, events: hang(2, 6), maxFailPct: 1,
  },
]

const examples: TrafficCase[] = [
  { name: 'Example 1', desc: '300 payments/s', need: 300, at: () => 300, dur: 3, from: 1 },
  { name: 'Example 2', desc: '300 payments/s, payments blink', need: 300, at: () => 300, dur: 6, from: 1, events: blink(2.5) },
  { name: 'Example 3', desc: '300 payments/s, payments hang (errors fine)', need: 300, at: () => 300, dur: 11, from: 1, events: hang(2, 6), maxFailPct: 1 },
]

export const idempotency: Lesson = {
  id: 'idempotency',
  section: 'reliability',
  order: 21,
  kicker: 'RELIABILITY',
  title: 'Safe Retries',
  lede: 'A request that timed out may still have happened. Make trying again safe, or you’ll charge shoppers twice.',
  command: './learn idempotency',
  times: ['~1 min', '~4 min', '~3 min', '~2 min', '~3 min', '~3 min'],
  difficulty: 2,
  brief: { job: '1,500 payments/s. Survive a blink and a hang without charging anyone twice, within $100/month.' },

  problem: {
    text: (
      <>
        <p>
          Your app sends each payment to the payment service. If no answer comes within <b>1 second</b>, it gives up and <b>tries again</b>, which
          saved you plenty of times when the service blinked.
        </p>
        <p>
          <b>Watch for a few seconds.</b> Today the payment service isn’t down. It’s just slow.
        </p>
      </>
    ),
    brokenText: (
      <>
        💥 <b>Shoppers were charged twice.</b> The payment service was slow, not broken: every payment the app gave up on still went through. Then
        the app sent it again, and it went through again.
        <br />
        <br />
        A timeout tells you the answer didn’t arrive. It doesn’t tell you the work didn’t happen. How can trying again be safe?
      </>
    ),
    topology: shop({ policy: 'once' }),
    slider: { min: 300, max: 3000, step: 100, start: 1500 },
    breakAt: { failPct: 0.08, forSeconds: 1, onDup: true },
    events: hang(3, 2),
  },

  learn: [
    {
      title: 'Retries rescue blips',
      text: (
        <>
          The payment service drops out for 0.4 s. Payments that hit it then are turned away, so the app waits a moment and <b>tries again</b>{' '}
          (amber dots). Most go through on the second try.
        </>
      ),
      topology: shop({ policy: 'once' }),
      traffic: 1500,
      events: blink(2),
      replayLabel: '↻ Blink again',
    },
    {
      title: 'Slow isn’t failed',
      text: (
        <>
          Now the service <b>hangs</b>: for a second, every payment takes far longer than usual. The app gives up after 1 s and will try again (the amber dots show when the repeats arrive). But those
          payments weren’t lost, only late: they <b>went through</b>. The retry goes through too. Charged twice.
        </>
      ),
      topology: shop({ policy: 'once' }),
      traffic: 1500,
      events: hang(2, 2),
      replayLabel: '↻ Hang again',
    },
    {
      title: 'Wait longer?',
      text: (
        <>
          A 5 s timeout survives a 2 s hang. But hangs don’t promise to be short: a 6 s hang beats it, and shoppers stare at a spinner the whole
          time. (Watch: the double charges show up about 7 s after the hang starts.) No timeout is long enough to make a blind retry safe.
        </>
      ),
      topology: shop({ policy: 'once', wait: 'long' }),
      traffic: 1500,
      events: hang(2, 6),
      replayLabel: '↻ Hang again',
    },
    {
      title: 'Idempotency keys',
      text: (
        <>
          The app gives each checkout a unique <b>idempotency key</b> and sends it with every try. The payment service remembers keys it has seen: a
          repeat gets the <b>saved answer</b> instead of a second charge. Now retrying is safe. Real services keep keys for a limited time (Stripe: at least 24 h), and a repeat that arrives while the first try is still running gets a “try again shortly” error, not a second charge.
        </>
      ),
      topology: shop({ policy: 'once', keys: true }),
      traffic: 1500,
      events: hang(2, 2),
      replayLabel: '↻ Hang again',
    },
    {
      title: 'Which requests need keys?',
      text: (
        <>
          A request is <b>idempotent</b> when doing it twice is the same as doing it once. Reading a page is; “set my address to X” is.{' '}
          “Charge $50”, “place an order” and “send an email” aren’t: those need a key, or they shouldn’t be retried blindly.
        </>
      ),
      topology: shop({ policy: 'backoff', keys: true }),
      traffic: 1500,
      events: blink(2),
      replayLabel: '↻ Blink again',
    },
    {
      title: 'Recap',
      text: (
        <>
          Retries fix blips, but a timeout doesn’t mean the work didn’t happen. Make every write that may be retried <b>idempotent</b>: send a key, and
          let the server answer repeats from what it saved.
        </>
      ),
      topology: shop({ policy: 'backoff', keys: true }),
      traffic: 1500,
      events: hang(2, 2),
      replayLabel: '↻ Hang again',
    },
  ],

  build: {
    task: (
      <>
        <b>The job.</b> <b>1,500 payments/s</b>. The payment service will <b>blink</b> (drop out for 0.4 s) and, another day, <b>hang</b> (answers take 6 s
        for a second). Keep failed payments under <b>2%</b> through the blink; during the hang errors are fine, but <b>nobody may be charged twice</b>.
        Within <b>${BUDGET}/month</b>.
      </>
    ),
    budget: BUDGET,
    parts,
    start: { policy: 'once', wait: 'short', keys: false },
    topology,
    isEmpty: () => false,
    describe: d => {
      const o = shapeOf(d)
      return `${POLICIES[o.policy!].label.toLowerCase()} · ${WAITS[o.wait!].label.toLowerCase()}${o.keys ? ' · keys' : ''} · $${designCost(parts, d)}/mo`
    },
    practice: { min: 100, max: 300, step: 50, start: 300, note: 'Your payment sandbox only takes 300 payments/s.' },
    examples,
  },

  submit: {
    cases: hidden,
    maxFailPct: 0.02,
    maxDup: 0,
    seed: 21,
    best: { policy: 'once', wait: 'short', keys: true },
    hint: (d, failedAt, r) => {
      const o = shapeOf(d)
      if (failedAt === 1 && o.policy === 'none')
        return <>Without retries, every payment that reached the service during its 0.4 s blink failed: about <b>{(r.failPct * 100).toFixed(0)}%</b> of all payments in this case, over the 2% limit.</>
      if ((r.dup ?? 0) > 0)
        return (
          <>
            About <b>{fmt(r.dup ?? 0)}</b> payments were charged twice. The app gave up waiting, but the hung payments still went through, and the retry
            went through again{o.wait === 'long' ? '. A 5 s wait was still shorter than the 6 s hang' : ''}.
          </>
        )
      return <>Too many payments failed in this case.</>
    },
  },

  math: {
    intro: <>Count what a blind retry costs during a hang, and what makes it safe.</>,
    scenario: (
      <>
        💳 <b>1,500 payments/s</b> · the service hangs for <b>1 s</b> · every hung payment still goes through · the app retries once · average order{' '}
        <b>${AVG_ORDER}</b> · keys <b>${KEYS_PRICE}/mo</b>.
      </>
    ),
    rows: [
      {
        id: 'hung', label: 'Payments caught in the hang', formula: '1,500 × 1 s', unit: 'payments', answer: 1500, accept: v => v === 1500,
        hint: () => 'Every payment that reaches the service during that second.', note: 'Each one went through, then timed out for the shopper',
      },
      {
        id: 'refunds', label: 'Money charged twice, without keys', formula: '1,500 × $50', unit: '$', answer: 75000, accept: v => v === 75000,
        hint: () => 'Each retried payment charges another $50.', note: 'All of it has to be found and refunded ✗',
      },
      {
        id: 'withKeys', label: 'Double charges with idempotency keys', formula: 'repeats get the saved answer', unit: 'payments', answer: 0, accept: v => v === 0,
        hint: () => 'The service recognises each repeat by its key and doesn’t charge again.', note: 'Safe to retry ✓',
      },
      {
        id: 'cost', label: 'Monthly cost', formula: 'keys', unit: '$', answer: 40, accept: v => v === 40,
        hint: () => 'Retries are free; the key store is $40.', note: 'One retry or three with backoff: both pass ✓',
      },
    ],
    plan: { policy: 'once', keys: true },
    planText: 'Retry once, with idempotency keys, $40/mo.',
  },

  quiz: [
    {
      tag: 'Basics',
      q: <>The app sent a payment and got <b>no answer within 1 s</b>. What do you know?</>,
      options: [
        { text: 'The payment failed', why: 'It may have gone through; only the answer is missing.' },
        { text: 'Not whether the payment happened, only that the answer didn’t arrive in time', correct: true, why: 'Slow and failed look the same from the app.' },
        { text: 'The payment went through', why: 'It might have failed too. You can’t tell.' },
        { text: 'The payment service is down', why: 'It may just be slow.' },
      ],
    },
    {
      tag: '+ a blind retry',
      q: <>The app retries it. The first try <b>had</b> gone through. What happens without any protection?</>,
      options: [
        { text: 'The service ignores the second try', why: 'Without a key, it can’t tell it’s a repeat.' },
        { text: 'The shopper is charged twice', correct: true, why: 'Both tries are carried out.' },
        { text: 'The first payment is cancelled', why: 'Nothing cancels it; it already happened.' },
        { text: 'The bank merges them', why: 'To the bank they’re two separate payments.' },
      ],
    },
    {
      tag: '+ scale',
      q: <>A <b>1 s</b> hang at <b>1,500 payments/s</b>, every hung payment retried once, average order <b>$50</b>. How much is charged twice?</>,
      options: [
        { text: '$50', why: 'That’s one payment; 1,500 were caught.' },
        { text: '$1,500', why: 'That’s the number of payments, not dollars.' },
        { text: '$75,000', correct: true, why: '1,500 payments × $50, each charged a second time.' },
        { text: 'Nothing, the hang was short', why: 'Even a short hang catches every payment in it.' },
      ],
    },
    {
      tag: '+ a key',
      q: <>Each checkout now sends an <b>idempotency key</b>. The retry arrives with the same key, <b>after the first try has finished</b>. What does the service do?</>,
      options: [
        { text: 'Charges again: it’s a new request', why: 'The key says it isn’t new.' },
        { text: 'Rejects it with an error', why: 'It answers it, with the result it saved the first time.' },
        { text: 'Returns the saved result of the first try, without charging again', correct: true, why: 'That’s the point of the key: repeats are safe.' },
        { text: 'Waits for the first try to finish, then charges again', why: 'It never charges twice for the same key.' },
      ],
    },
    {
      tag: '+ which ones',
      q: <>Which of these is <b>safe to retry</b> without a key?</>,
      options: [
        { text: '“Charge $50”', why: 'Twice is $100.' },
        { text: '“Add one item to the cart”', why: 'Twice adds two.' },
        { text: '“Set the delivery address to 1 Main St”', correct: true, why: 'Setting it twice leaves the same address: it’s idempotent.' },
        { text: '“Send the receipt email”', why: 'Twice sends two emails.' },
      ],
    },
    {
      tag: '+ timeouts',
      q: <>Someone suggests waiting <b>5 s</b> instead of adding keys. Why isn’t that enough?</>,
      options: [
        { text: 'It is enough: hangs are always short', why: 'Nothing promises that; a 6 s hang beats it.' },
        { text: 'A longer hang still causes a retry of a payment that went through, and shoppers wait longer meanwhile', correct: true, why: 'A longer timeout means fewer false give-ups but more waiting, and it never makes a blind retry safe.' },
        { text: 'Longer timeouts make payments fail', why: 'They make shoppers wait; they don’t cause failures by themselves.' },
        { text: 'Keys are required by law', why: 'They’re good engineering, not a law.' },
      ],
    },
  ],
}
