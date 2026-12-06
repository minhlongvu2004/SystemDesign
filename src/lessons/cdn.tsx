import type { NodeSpec, Topology } from '../sim/types'
import type { TrafficCase } from '../sim/runner'
import { designCost } from './designs'
import { burst, fmt, steadyExamples } from './shop'
import type { Design, Lesson, PartDef } from './types'

const BUDGET = 250
const MAX_MS = 150
const FAR_MS = 300
const ORIGIN = { normal: 2000, big: 4000 }
const CDNS = {
  cdnBasic: { name: 'CDN: images only', hit: 0.6, price: 40 },
  cdnFull: { name: 'CDN: images + pages', hit: 0.9, price: 100 },
} as const
type CdnId = keyof typeof CDNS
const CDN_IDS = Object.keys(CDNS) as CdnId[]

const parts: PartDef[] = [
  ...CDN_IDS.map(id => ({
    type: 'count' as const, id, icon: '🌐', label: CDNS[id].name, spec: `$${CDNS[id].price}/mo · ~${CDNS[id].hit * 100}% answered nearby`, price: CDNS[id].price, max: 1,
  })),
  { type: 'toggle', id: 'bigOrigin', icon: '🗄', label: 'Bigger origin server', spec: '+$200/mo · 4,000 req/s instead of 2,000', price: 200 },
]

const cdnOf = (d: Design): CdnId | undefined => CDN_IDS.find(id => Number(d[id]) > 0)

/** Shoppers → (CDN edge, close by) → your origin server, far away. */
function shop(hitRate: number | null, cap = ORIGIN.normal): Topology {
  const origin: NodeSpec = { id: 'origin', kind: 'server', col: 2, label: 'Origin server', capacity: cap, color: '#3b82f6', netMs: FAR_MS }
  if (hitRate == null) return { colX: [90, 330, 610], nodes: [{ id: 'shop', kind: 'shoppers', col: 0, label: 'Shoppers', to: ['origin'] }, origin] }
  return {
    colX: [90, 330, 610],
    nodes: [
      { id: 'shop', kind: 'shoppers', col: 0, label: 'Shoppers', to: ['cdn'] },
      { id: 'cdn', kind: 'cache', col: 1, label: 'CDN edge', hitRate, to: ['origin'], netMs: 10 },
      origin,
    ],
  }
}
const topology = (d: Design) => { const c = cdnOf(d); return shop(c ? CDNS[c].hit : null, d.bigOrigin ? ORIGIN.big : ORIGIN.normal) }

const hidden: TrafficCase[] = [
  { name: 'Normal day', desc: '1,000 req/s from around the world', need: 1000, at: t => Math.min(1000, 1000 * t), dur: 5, from: 1.5 },
  { name: 'Evening', desc: '2,000 req/s', need: 2000, at: t => Math.min(2000, 2000 * t), dur: 6, from: 1.5 },
  { name: 'Global launch', desc: '3,000 req/s, wobbling up to 3,300', need: 3300, at: t => Math.min(1, t) * 3000 * burst(t), dur: 7, from: 1.5 },
  { name: 'Sudden fame', desc: '500 → 3,000+ req/s in an instant', need: 3300, at: t => (t < 1.5 ? 500 : 3000 * burst(t)), dur: 7, from: 1.5 },
]

export const cdn: Lesson = {
  id: 'cdn',
  section: 'going-further',
  order: 8,
  kicker: 'LESSON 08 // GOING FURTHER',
  title: 'Content Delivery Networks',
  lede: 'Shoppers are everywhere. Put copies of your shop close to them.',
  command: './learn cdn',
  times: ['~1 min', '~3 min', '~3 min', '~2 min', '~3 min', '~2 min'],

  problem: {
    text: (
      <>
        <p>
          Your shop now sells worldwide, but its server still sits in one city. For most shoppers it’s on another continent: every request travels{' '}
          <b>{FAR_MS} ms</b> there and back before any work starts. The face already looks impatient.
        </p>
        <p>
          Your launch campaign goes live tonight. <b>Drag the traffic up.</b>
        </p>
      </>
    ),
    brokenText: (
      <>
        💥 <b>Slow, and now failing too.</b> Every single request crosses the ocean to one server, which is now overloaded.
        <br />
        <br />
        Most of what shoppers ask for, like product photos and pages, is the same for everyone. Why fetch it from so far away every time?
      </>
    ),
    topology: shop(null),
    slider: { min: 200, max: 4000, step: 100, start: 400 },
    breakAt: { failPct: 0.08, forSeconds: 1 },
  },

  learn: [
    {
      title: 'Far away is slow',
      text: (
        <>
          Look at the reply time: about <b>350 ms</b>, even though the server is barely busy. Almost all of it is the journey. Data can’t travel
          faster than light, and a request makes several trips across the ocean before the page shows.
        </>
      ),
      topology: shop(null),
      traffic: 500,
    },
    {
      title: 'A CDN: copies close to the shopper',
      text: (
        <>
          A <b>content delivery network (CDN)</b> runs <b>edge servers</b> in cities all over the world. Each keeps copies of your files, like a
          cache. A shopper’s request goes to the nearest edge, which answers in a few milliseconds when it has a copy.
        </>
      ),
      topology: shop(0.9),
      traffic: 500,
    },
    {
      title: 'What can be copied?',
      text: (
        <>
          Photos and styles never change, so they’re easy to copy: that gets about <b>60%</b> of requests. Product pages change now and then, so
          the CDN keeps them for a short while and refreshes them. Copying those too gets about <b>90%</b>. Your shopping cart is personal: it
          always goes to your own server.
        </>
      ),
      topology: shop(0.6),
      traffic: 500,
    },
    {
      title: 'Averages hide the slow trips',
      text: (
        <>
          With 60% copied, four requests in ten still cross the ocean. The <b>average</b> reply time lands around 180 ms: better, but most of the
          remaining wait comes from those long trips. With 90% copied, only one in ten does.
        </>
      ),
      topology: shop(0.6),
      traffic: 1000,
    },
    {
      title: 'Less work for your server',
      text: (
        <>
          A CDN also shields your server. At <b>3,000 req/s</b> it only sees the 10% that miss, about 300 req/s. Without the CDN it would need to
          handle all 3,000.
        </>
      ),
      topology: shop(0.9),
      traffic: 3000,
    },
    {
      title: 'Recap',
      text: (
        <>
          Distance costs time, and no server upgrade can fix it. A <b>CDN</b> serves copies from <b>edge servers</b> near the shopper: faster
          replies <b>and</b> less load on your <b>origin</b> server. Copy as much as is safe to copy, and never personal data.
        </>
      ),
      topology: shop(0.9),
      traffic: 1000,
    },
  ],

  build: {
    task: (
      <>
        <b>The job.</b> Shoppers all over the world, up to <b>3,000 req/s</b> with bursts. Your origin server is {FAR_MS} ms away and handles{' '}
        <b>2,000 req/s</b>.
        <br />
        Keep failed requests under <b>2%</b> <b>and</b> average replies under <b>{MAX_MS} ms</b>, within <b>${BUDGET}/month</b>.
      </>
    ),
    budget: BUDGET,
    parts,
    start: { cdnBasic: 0, cdnFull: 0, bigOrigin: false },
    group: { parts: CDN_IDS, max: 1 },
    topology,
    isEmpty: () => false,
    describe: d => {
      const c = cdnOf(d)
      return `${c ? CDNS[c].name : 'no CDN'} · ${d.bigOrigin ? '4,000' : '2,000'} req/s origin · $${designCost(parts, d)}/mo`
    },
    practice: { min: 100, max: 500, step: 100, start: 300, note: 'Your load-testing tool only goes up to 500 req/s.' },
    examples: steadyExamples([200, 300, 500]),
  },

  submit: {
    cases: hidden,
    maxFailPct: 0.02,
    maxMs: MAX_MS,
    seed: 8,
    hint: (d, failedAt, r) => {
      const c = hidden[failedAt], cap = d.bigOrigin ? ORIGIN.big : ORIGIN.normal, k = cdnOf(d), hit = k ? CDNS[k].hit : 0
      if (r.failPct >= 0.02)
        return (
          <>
            About <b>{fmt(c.need * (1 - hit))} req/s</b> reached your origin, which handles about <b>{fmt(cap)}</b>.
          </>
        )
      return (
        <>
          Replies averaged about <b>{fmt(r.ms ?? 0)} ms</b>; the target is {MAX_MS}. Every request the CDN can’t answer travels {FAR_MS} ms to your
          origin{hit ? <>, and {Math.round((1 - hit) * 100)}% still do</> : ''}.
        </>
      )
    },
  },

  math: {
    intro: <>Average reply time is a weighted mix of fast hits and slow trips. Work it out before you pay for anything.</>,
    scenario: (
      <>
        🌍 A copy from a nearby edge: about <b>50 ms</b> · a trip to your origin: about <b>375 ms</b> · target average <b>{MAX_MS} ms</b> · CDNs
        answer <b>60%</b> ($40) or <b>90%</b> ($100) nearby · peak <b>3,300 req/s</b>.
      </>
    ),
    rows: [
      {
        id: 'avg60', label: 'Average with 60% answered nearby', formula: '0.6 × 50 + 0.4 × 375', unit: 'ms', answer: 180, accept: v => v >= 175 && v <= 185,
        hint: () => 'Weight each kind of reply by how often it happens: 60% at 50 ms, 40% at 375 ms.', note: 'Over the 150 ms target ✗',
      },
      {
        id: 'avg90', label: 'Average with 90% answered nearby', formula: '0.9 × 50 + 0.1 × 375', unit: 'ms', answer: 82.5, accept: v => v >= 80 && v <= 85,
        hint: () => '90% at 50 ms plus 10% at 375 ms.', note: 'Well under 150 ms ✓',
      },
      {
        id: 'origin', label: 'Origin load at peak with 90%', formula: '3,300 × 0.1', unit: 'req/s', answer: 330, accept: v => v >= 325 && v <= 335,
        hint: () => 'Only the 10% that miss reach the origin.', note: 'Far below its 2,000 limit ✓',
      },
      {
        id: 'cost', label: 'Monthly cost', formula: 'the 90% CDN', unit: '$', answer: 100, accept: v => v === 100,
        hint: () => 'The images + pages CDN costs $100.', note: 'Within the $250 budget ✓',
      },
    ],
    plan: { cdnBasic: 0, cdnFull: 1, bigOrigin: false },
    planText: 'A CDN for images and pages, $100/mo.',
  },

  quiz: [
    {
      tag: 'Basics',
      q: <>What does a CDN do?</>,
      options: [
        { text: 'Makes your server’s processor faster', why: 'Your server is unchanged. The CDN answers many requests before they reach it.' },
        { text: 'Keeps copies of your content on servers close to shoppers', correct: true, why: 'Edge servers near the shopper answer from their copies, so the trip is short.' },
        { text: 'Stores your database', why: 'Your data stays in your own database. A CDN holds copies of files and pages.' },
        { text: 'Blocks bots', why: 'Some CDNs offer that as an extra, but their main job is serving copies nearby.' },
      ],
    },
    {
      tag: 'Distance',
      q: <>Your server is lightly loaded, yet shoppers in another country see <b>400 ms</b> replies. Why?</>,
      options: [
        { text: 'The server is too small', why: 'It’s barely busy, so size isn’t the problem.' },
        { text: 'The requests travel a long way there and back', correct: true, why: 'Distance adds time no matter how fast the server is. Serving from nearby fixes it.' },
        { text: 'The queue is too long', why: 'A lightly loaded server has almost no queue.' },
        { text: 'The shoppers have too many tabs open', why: 'Everyone in that country sees it, so the cause is distance.' },
      ],
    },
    {
      tag: 'Safety',
      q: <>Which of these should a CDN <b>not</b> keep copies of?</>,
      options: [
        { text: 'Product photos', why: 'Photos are the same for everyone, so they’re perfect for a CDN.' },
        { text: 'The shop’s logo and styles', why: 'These rarely change, so they’re ideal to copy.' },
        { text: 'A shopper’s cart and account page', correct: true, why: 'That’s personal. A copy could show one shopper’s details to another, so it must come from your own server.' },
        { text: 'The “About us” page', why: 'It’s the same for everyone and rarely changes.' },
      ],
    },
    {
      tag: 'Math',
      q: <><b>80%</b> of requests are answered nearby in <b>40 ms</b>; the rest take <b>300 ms</b>. What’s the average?</>,
      options: [
        { text: '92 ms', correct: true, why: '0.8 × 40 + 0.2 × 300 = 32 + 60 = 92 ms.' },
        { text: '170 ms', why: 'That’s the halfway point between 40 and 300, but 80% of replies are the fast kind.' },
        { text: '40 ms', why: 'That ignores the 20% that still travel far.' },
        { text: '68 ms', why: 'Check the second part: 20% of 300 is 60, not 28.' },
      ],
    },
  ],
}
