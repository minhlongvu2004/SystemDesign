import type { NodeSpec, Topology } from '../sim/types'
import type { TrafficCase } from '../sim/runner'
import { designCost } from './designs'
import { fmt, steadyExamples } from './shop'
import type { Design, Lesson, PartDef } from './types'

const BUDGET = 500
const BASE_CAP = 2000
const EXTRA = { capacity: 1000, price: 200 }
const LIMITS: Record<string, { label: string; value: number }> = {
  strict: { label: 'Strict · 4 req/s', value: 4 },
  tight: { label: 'Tight · 5 req/s', value: 5 },
  balanced: { label: 'Balanced · 10 req/s', value: 10 },
  relaxed: { label: 'Relaxed · 25 req/s', value: 25 },
  loose: { label: 'Loose · 40 req/s', value: 40 },
}

const parts: PartDef[] = [
  { type: 'toggle', id: 'limiter', icon: '🚧', label: 'Rate limiter', spec: '$50/mo · a limit per client', price: 50 },
  {
    type: 'choice', id: 'limit', label: 'Limit per client', showIf: d => d.limiter === true,
    options: Object.entries(LIMITS).map(([value, l]) => ({ value, label: l.label })),
  },
  { type: 'count', id: 'extra', icon: '🖥', label: 'Extra server', spec: `$${EXTRA.price}/mo · +1,000 req/s`, price: EXTRA.price, max: 2 },
]

interface ShopOpts { limit?: number; bots?: number; clients?: number; perClient?: number; cap?: number }
/** Shoppers and a bot → (rate limiter) → your servers. */
function shop(o: ShopOpts): Topology {
  const first = o.limit == null ? 'srv' : 'rl'
  const nodes: NodeSpec[] = [
    { id: 'shop', kind: 'shoppers', col: 0, label: 'Shoppers', to: [first], perClient: o.perClient ?? 3, y: 125 },
    { id: 'bot', kind: 'bots', col: 0, label: 'Bot', to: [first], rate: o.bots ?? 0, clients: o.clients ?? 1, y: 305 },
    { id: 'srv', kind: 'server', col: 2, label: 'Your servers', capacity: o.cap ?? BASE_CAP, color: '#3b82f6' },
  ]
  if (o.limit != null) nodes.splice(2, 0, { id: 'rl', kind: 'limiter', col: 1, label: 'Rate limiter', limit: o.limit, to: ['srv'] })
  return { colX: [95, 330, 590], nodes }
}
const limitOf = (d: Design) => (d.limiter ? LIMITS[String(d.limit)].value : null)
const capOf = (d: Design) => BASE_CAP + Number(d.extra) * EXTRA.capacity
const topology = (d: Design) => shop({ limit: limitOf(d) ?? undefined, cap: capOf(d) })

const hidden: TrafficCase[] = [
  { name: 'Normal day', desc: '800 req/s from shoppers, 3 req/s each', need: 800, at: t => Math.min(800, 800 * t), dur: 5, from: 1.5, perShopper: 3 },
  { name: 'Price scraper', desc: '800 req/s + one bot sending 4,500', need: 5300, at: t => Math.min(800, 800 * t), dur: 7, from: 2, perShopper: 3, bots: { rate: 4500, clients: 1 } },
  { name: 'Flash sale', desc: '1,500 req/s, shoppers clicking 6 times a second', need: 1500, at: t => Math.min(1500, 1500 * t), dur: 6, from: 1.5, perShopper: 6 },
  { name: 'Bot swarm', desc: '600 req/s + 80 bots sending 30 each', need: 3000, at: t => Math.min(600, 600 * t), dur: 8, from: 2, perShopper: 3, bots: { rate: 2400, clients: 80 } },
]

export const rateLimiting: Lesson = {
  id: 'rate-limiting',
  section: 'scaling-basics',
  order: 5,
  kicker: 'LESSON 05 // SCALING BASICS',
  title: 'Rate Limiting',
  lede: 'Turn away anyone who asks too often, without turning away your real customers.',
  command: './learn rate_limiting',
  times: ['~1 min', '~4 min', '~3 min', '~2 min', '~3 min', '~2 min'],
  difficulty: 2,
  brief: { job: 'Servers handle 2,000 req/s. Survive a scraper, a flash sale and 80 bots within $500/month.' },

  problem: {
    text: (
      <>
        <p>
          Your servers handle about <b>2,000 req/s</b>, which is plenty for your shoppers. But this week the shop has slowed to a crawl at quiet
          times, and nobody can explain why.
        </p>
        <p>
          Look at the <b>dark square dots</b>. Then <b>drag the shopper traffic</b> and see how little it takes to break the shop.
        </p>
      </>
    ),
    brokenText: (
      <>
        💥 <b>Real shoppers are failing, and it isn’t their fault.</b> A single bot is sending 1,800 requests a second, more than all your shoppers
        put together, and your servers can’t tell the difference.
        <br />
        <br />
        How do you keep the bot out while letting shoppers in?
      </>
    ),
    topology: shop({ bots: 1800 }),
    slider: { min: 100, max: 1500, step: 100, start: 300 },
    breakAt: { failPct: 0.08, forSeconds: 1 },
  },

  learn: [
    {
      title: 'Meet the bot',
      text: (
        <>
          The square dots come from a <b>bot</b>: a program, not a person. This one copies your prices for a competitor, <b>1,800 times a second</b>.
          A real shopper sends maybe 3 requests a second while browsing. The bot is one client acting like 600 shoppers.
        </>
      ),
      topology: shop({ bots: 1800 }),
      traffic: 300,
    },
    {
      title: 'Why more servers don’t fix it',
      text: (
        <>
          Here the servers are half again as big (3,000 req/s). It doesn’t matter: sending requests costs a bot almost nothing, so it just sends
          more. Now it’s at 3,500 and the shop is down again. Buying servers against a bot is a race you lose.
        </>
      ),
      topology: shop({ bots: 3500, cap: 3000 }),
      traffic: 300,
    },
    {
      title: 'A rate limiter: a bouncer at the door',
      text: (
        <>
          A <b>rate limiter</b> counts the requests from <b>each client</b>. Anyone over the limit (here <b>10 req/s</b>) is turned away: watch the
          grey squares bounce off. Shoppers send only a few requests a second, so they walk straight in.
        </>
      ),
      topology: shop({ limit: 10, bots: 1800 }),
      traffic: 300,
    },
    {
      title: 'How it counts: a token bucket',
      text: (
        <>
          A common way to count is a <b>token bucket</b>. Every client has a bucket that refills with 10 tokens a second. Each request spends a
          token, and an empty bucket means “come back later”. A few spare tokens let a real shopper click quickly for a moment, but nobody can keep
          it up.
        </>
      ),
      topology: shop({ limit: 10, bots: 1800 }),
      traffic: 600,
    },
    {
      title: 'Too strict hurts real shoppers',
      text: (
        <>
          During a sale, people click fast: about <b>6 req/s each</b>. A limit of 4 turns away a third of their requests. Those red dots are real
          customers getting errors. Set the limit above what a real person actually does.
        </>
      ),
      topology: shop({ limit: 4, perClient: 6 }),
      traffic: 1200,
    },
    {
      title: 'Too loose lets a swarm in',
      text: (
        <>
          Smarter attackers split up: here <b>80 bots</b> send 30 req/s each. A loose limit of 40 lets every one of them through, and together
          they’re 2,400 req/s. A tighter limit of 10 would cut them to 800.
        </>
      ),
      topology: shop({ limit: 40, bots: 2400, clients: 80 }),
      traffic: 600,
    },
    {
      title: 'Recap',
      text: (
        <>
          A <b>rate limiter</b> caps requests <b>per client</b>. Too <b>strict</b> blocks real shoppers; too <b>loose</b> lets bots through. Pick a
          limit just above what a real person does. Real services often answer a blocked request with the code <b>429 “Too Many Requests”</b>.
        </>
      ),
      topology: shop({ limit: 10, bots: 1800 }),
      traffic: 300,
    },
  ],

  build: {
    task: (
      <>
        <b>The job.</b> Survive a normal day, a price-scraping bot, a flash sale where shoppers click <b>6 times a second</b>, and a swarm of{' '}
        <b>80 bots</b> sending 30 req/s each. Your servers handle <b>2,000 req/s</b>.
        <br />
        Keep failed shopper requests under <b>2%</b> (blocked bots don’t count), within <b>${BUDGET}/month</b>.
      </>
    ),
    budget: BUDGET,
    parts,
    start: { limiter: false, limit: 'balanced', extra: 0 },
    topology,
    isEmpty: () => false,
    describe: d => {
      const l = limitOf(d)
      const lim = l == null ? 'no rate limiter' : `rate limiter at ${l} req/s per client`
      return `${fmt(capOf(d))} req/s of servers · ${lim} · $${designCost(parts, d)}/mo`
    },
    practice: { min: 100, max: 500, step: 100, start: 300, note: 'Practice runs have no bots in them: only the hidden cases do.' },
    examples: steadyExamples([200, 300, 500]),
  },

  submit: {
    cases: hidden,
    maxFailPct: 0.02,
    seed: 5,
    best: { limiter: true, limit: 'balanced', extra: 0 },
    hint: (d, failedAt) => {
      const c = hidden[failedAt], l = limitOf(d), per = c.perShopper ?? 3
      if (c.bots && l == null)
        return (
          <>
            {c.bots.clients > 1 ? `${c.bots.clients} bots` : 'A bot'} sent <b>{fmt(c.bots.rate)} req/s</b> and nothing stopped it. Your servers
            handle about <b>{fmt(capOf(d))}</b>.
          </>
        )
      if (l != null && per > l)
        return (
          <>
            Real shoppers send about <b>{per} req/s</b> each in this case, but your limit is <b>{l}</b>, so real customers were turned away.
          </>
        )
      if (l != null && c.bots && c.bots.rate / c.bots.clients <= l)
        return (
          <>
            {c.bots.clients} bots each sent <b>{c.bots.rate / c.bots.clients} req/s</b>, under your limit of <b>{l}</b>, so they all got in.
          </>
        )
      return 'Your servers ran out of room. Look at how much traffic got past the door.'
    },
  },

  math: {
    intro: <>A good limit sits between what real people do and what attackers do. Find that gap with numbers.</>,
    scenario: (
      <>
        🛒 Shoppers send up to <b>6 req/s</b> each in a sale · swarm: <b>80 bots × 30 req/s</b> + <b>600 req/s</b> of shoppers · servers handle{' '}
        <b>2,000 req/s</b> · extra servers: <b>+1,000 req/s for $200</b> · limits on offer: <b>4, 5, 10, 25, 40</b>.
      </>
    ),
    rows: [
      {
        id: 'floor', label: 'Lowest limit that never blocks a shopper', formula: 'the most one shopper sends', unit: 'req/s', answer: 6, accept: v => v === 6,
        hint: () => 'In the flash sale one person sends 6 requests a second. The limit can’t be lower than that.',
      },
      {
        id: 'loose', label: 'Swarm traffic let in at a limit of 40', formula: '80 bots × min(30, 40)', unit: 'req/s', answer: 2400, accept: v => v === 2400,
        hint: () => 'Each bot sends 30, which is under 40, so all of it gets in: 80 × 30.',
      },
      {
        id: 'looseTotal', label: 'Total load at a limit of 40', formula: 'bots let in + 600 shoppers', unit: 'req/s', answer: 3000, accept: v => v === 3000,
        hint: () => '2,400 from bots plus 600 from shoppers.', note: 'More than the 2,000 your servers handle ✗',
      },
      {
        id: 'tight', label: 'Total load at a limit of 10', formula: '80 bots × 10 + 600 shoppers', unit: 'req/s', answer: 1400, accept: v => v === 1400,
        hint: () => 'Each bot is cut to 10: 80 × 10 = 800, plus 600 from shoppers.', note: 'Comfortably under 2,000 ✓',
      },
      {
        id: 'cost', label: 'Monthly cost', formula: 'rate limiter', unit: '$', answer: 50, accept: v => v === 50,
        hint: () => 'Just the $50 rate limiter: no extra servers needed.', note: 'The cheapest design that passes. A looser limit works too if you pay for extra servers to absorb the bots ✓',
      },
    ],
    plan: { limiter: true, limit: 'balanced', extra: 0 },
    planText: 'A rate limiter at 10 req/s per client, $50/mo.',
  },

  quiz: [
    {
      tag: 'Basics',
      q: <>What does a rate limiter actually limit?</>,
      options: [
        { text: 'The total traffic to the whole shop', why: 'That would block everyone at busy times. A rate limiter looks at each client separately.' },
        { text: 'How many requests each client may send per second', correct: true, why: 'It counts per client, so one noisy client can’t crowd out everybody else.' },
        { text: 'How fast the servers work', why: 'Server speed doesn’t change. The limiter decides which requests reach them.' },
        { text: 'How many shoppers can sign up', why: 'Sign-ups aren’t involved. It’s about request rate.' },
      ],
    },
    {
      tag: 'Tuning',
      q: <>Your limit is <b>5 req/s</b>. Shoppers normally send 2 req/s, but on the checkout page they send <b>8</b>. What happens?</>,
      options: [
        { text: 'Nothing: shoppers are always allowed', why: 'The limiter can’t tell a shopper from a bot except by how fast they send.' },
        { text: 'Some checkout requests get blocked: real customers fail to pay', correct: true, why: '8 is over 5, so some of their requests are turned away at the worst possible moment. The limit is too strict.' },
        { text: 'The checkout page loads faster', why: 'Blocking requests doesn’t speed anything up for that shopper; it fails them.' },
        { text: 'Only bots are affected', why: 'Anyone over 5 req/s is affected, including real shoppers at checkout.' },
      ],
    },
    {
      tag: 'Strategy',
      q: <>Why isn’t buying more servers a good answer to a bot flood?</>,
      options: [
        { text: 'Servers can’t handle bot requests', why: 'They can. That’s the problem: they waste their capacity on them.' },
        { text: 'The bot can cheaply send even more, and you pay for every server', correct: true, why: 'Sending requests costs an attacker almost nothing. A limiter stops it at the door for a fixed cost.' },
        { text: 'More servers make bots faster', why: 'Bots send what they send. The issue is cost, not speed.' },
        { text: 'It is a good answer', why: 'In Build, extra servers alone never survived the scraper.' },
      ],
    },
    {
      tag: 'Token bucket',
      q: <>A client’s bucket holds <b>10 tokens</b> and refills at <b>5 per second</b>. It sends 10 requests at once, then 5 every second after. What happens?</>,
      options: [
        { text: 'All of them are allowed', correct: true, why: 'The full bucket covers the burst of 10, then the refill of 5 per second matches what it sends.' },
        { text: 'The first burst is blocked', why: 'A full bucket has 10 tokens, exactly enough for the burst.' },
        { text: 'Everything after the burst is blocked', why: 'The bucket refills at 5 per second, which matches the client’s 5 per second.' },
        { text: 'Only every other request is allowed', why: 'It never runs short of tokens, so nothing is blocked.' },
      ],
    },
  ],
}
