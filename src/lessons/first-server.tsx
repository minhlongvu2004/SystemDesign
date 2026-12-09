import type { TrafficCase } from '../sim/runner'
import { designCost } from './designs'
import { burst, directTopology, fmt, steadyExamples } from './shop'
import type { Design, Lesson, PartDef } from './types'

const BUDGET = 250
const SIZES = {
  tiny: { name: 'Tiny', capacity: 250, price: 20 },
  small: { name: 'Small', capacity: 500, price: 60 },
  mid: { name: 'Mid', capacity: 600, price: 70 },
  medium: { name: 'Medium', capacity: 1000, price: 100 },
  plus: { name: 'Medium+', capacity: 1500, price: 150 },
  large: { name: 'Large', capacity: 2500, price: 250 },
} as const
type Size = keyof typeof SIZES
const ORDER = Object.keys(SIZES) as Size[]

const parts: PartDef[] = ORDER.map(id => ({
  type: 'count', id, icon: id === 'large' ? '🗄' : '🖥', label: `${SIZES[id].name} server`,
  spec: `$${SIZES[id].price}/mo · ~${fmt(SIZES[id].capacity)} req/s`, price: SIZES[id].price, max: 1,
}))

const chosen = (d: Design): Size | undefined => ORDER.find(id => Number(d[id]) > 0)
const topology = (d: Design) => {
  const s = chosen(d)
  return directTopology(s ? [{ label: `${SIZES[s].name} server`, capacity: SIZES[s].capacity }] : [])
}
const yourServer = directTopology([{ label: 'Your server', capacity: 1000 }])

const hidden: TrafficCase[] = [
  { name: 'Quiet morning', desc: '200 req/s', need: 200, at: t => Math.min(200, 200 * t), dur: 5, from: 1.5 },
  { name: 'Lunchtime', desc: '450 req/s', need: 450, at: t => Math.min(450, 450 * t), dur: 6, from: 1.5 },
  { name: 'Evening peak', desc: '600 req/s, wobbling up to 660', need: 660, at: t => Math.min(1, t) * 600 * burst(t), dur: 7, from: 1.5 },
  { name: 'Flash sale', desc: '150 → 700 req/s in an instant', need: 700, at: t => (t < 1.5 ? 150 : 640 * burst(t)), dur: 7, from: 1.5 },
]

export const firstServer: Lesson = {
  id: 'first-server',
  section: 'scaling-basics',
  order: 1,
  kicker: 'LESSON 01 // SCALING BASICS',
  title: 'Your First Server',
  lede: 'Learn to read the simulation: requests, reply time, limits, queues and dropped requests.',
  command: './learn first_server',
  times: ['~1 min', '~3 min', '~3 min', '~2 min', '~3 min', '~2 min'],
  difficulty: 1,
  brief: { job: 'Pick one server for a 600 req/s peak. Keep failures under 2%, within $250/month.' },

  problem: {
    text: (
      <>
        <p>
          You’ve just opened an online shop. It runs on <b>one server</b>, a computer that answers every shopper. Each grey dot is a batch of
          requests travelling to it, and the faint green dots are the answers going back. <b>Watch the shopper’s face</b>: it tells you how the shop
          feels from the outside.
        </p>
        <p>
          Today a popular blog mentions your shop. <b>Drag the traffic up</b> and see how far one server can go.
        </p>
      </>
    ),
    brokenText: (
      <>
        💥 <b>Your server can’t keep up.</b> Requests line up in its queue (the bar under the server), and the ones that wait too long are{' '}
        <b>dropped</b>. Those shoppers see an error page.
        <br />
        <br />
        So how much can one server take, and what do all these numbers mean?
      </>
    ),
    topology: yourServer,
    slider: { min: 50, max: 2500, step: 50, start: 200 },
    breakAt: { failPct: 0.08, forSeconds: 1 },
  },

  learn: [
    {
      title: 'Every dot is a request',
      text: (
        <>
          When a shopper opens a page or taps “add to cart”, their browser sends a <b>request</b> and your server sends back a <b>reply</b>. One dot
          stands for 50 requests. We count traffic in <b>requests per second (req/s)</b>. Right now it’s about 200.
        </>
      ),
      topology: yourServer,
      traffic: 200,
    },
    {
      title: 'Reply time, in milliseconds',
      text: (
        <>
          How long a shopper waits for an answer is the <b>reply time</b>, measured in <b>milliseconds (ms)</b>. 1,000 ms is one second. Around 100
          ms feels instant. Part of it is just the trip across the internet, and the rest is the server doing its work.
        </>
      ),
      topology: yourServer,
      traffic: 200,
    },
    {
      title: 'A server has a limit',
      text: (
        <>
          This server can answer about <b>1,000 req/s</b>. At 900 its busy bar is almost full, yet every request still gets a reply. Busy isn’t
          broken.
        </>
      ),
      topology: yourServer,
      traffic: 900,
    },
    {
      title: 'The waiting line: a queue',
      text: (
        <>
          A little past the limit, requests arrive faster than the server can answer them. The extra ones wait in a <b>queue</b>, the small bar under
          the server. Waiting adds to the reply time, and the shopper starts to look worried.
        </>
      ),
      topology: yourServer,
      traffic: 1050,
    },
    {
      title: 'Dropped requests',
      text: (
        <>
          A queue can’t grow forever. A request that would wait more than about half a second is <b>dropped</b>: it falls away in red and the shopper
          gets an error. When people say a site “went down”, this is usually what happened.
        </>
      ),
      topology: yourServer,
      traffic: 1600,
    },
    {
      title: 'Recap',
      text: (
        <>
          <b>Requests</b> come in, <b>replies</b> go back. Traffic is counted in <b>req/s</b>, waiting in <b>ms</b>. A server has a <b>limit</b>;
          past it a <b>queue</b> builds, then requests get <b>dropped</b>. Now pick a server for your own shop.
        </>
      ),
      topology: yourServer,
      traffic: 300,
    },
  ],

  build: {
    task: (
      <>
        <b>The job.</b> Pick <b>one server</b> for your shop. Traffic peaks around <b>600 req/s</b> and sometimes jumps a little higher.
        <br />
        Keep failed requests under <b>2%</b>, within <b>${BUDGET}/month</b>. To swap sizes, remove the one you have first.
      </>
    ),
    budget: BUDGET,
    parts,
    start: { tiny: 1, small: 0, mid: 0, medium: 0, plus: 0, large: 0 },
    group: { parts: ORDER, max: 1 },
    topology,
    isEmpty: d => !chosen(d),
    describe: d => {
      const s = chosen(d)
      return s ? `${SIZES[s].name} server (~${fmt(SIZES[s].capacity)} req/s) · $${designCost(parts, d)}/mo` : 'No server'
    },
    practice: { min: 50, max: 300, step: 50, start: 100, note: 'Your load-testing tool only goes up to 300 req/s.' },
    examples: steadyExamples([100, 200, 300]),
  },

  submit: {
    cases: hidden,
    maxFailPct: 0.02,
    seed: 1,
    best: { tiny: 0, small: 0, mid: 0, medium: 1, plus: 0, large: 0 },
    hint: (d, failedAt) => {
      const c = hidden[failedAt], s = chosen(d), cap = s ? SIZES[s].capacity : 0
      if (cap < c.need)
        return (
          <>
            This case needs about <b>{fmt(c.need)} req/s</b>, and your server handles about <b>{fmt(cap)}</b>. The extra requests queue up and get
            dropped.
          </>
        )
      return 'Your server is almost 100% busy here. Traffic comes in bursts, so leave some room to spare.'
    },
  },

  math: {
    intro: (
      <>
        You found the right server by trying. You can also <b>work it out on paper</b> from numbers a shop owner actually knows, before you spend a
        cent.
      </>
    ),
    scenario: (
      <>
        📈 <b>5.2 million requests a day</b> · busiest hour is <b>10× the average</b> · bursts <b>+10%</b> above that · server sizes{' '}
        <b>250 / 500 / 600 / 1,000 / 1,500 / 2,500 req/s</b> · budget <b>${BUDGET}/mo</b>.
      </>
    ),
    rows: [
      {
        id: 'avg', label: 'Average traffic', formula: '5,200,000 requests ÷ 86,400 seconds in a day', unit: 'req/s', answer: 60,
        accept: v => v >= 58 && v <= 62,
        hint: v => (Math.abs(v - 1444) < 100 ? <>That divides by 3,600, the seconds in an <b>hour</b>. A day has 86,400.</> : 'Requests per day ÷ seconds per day (86,400).'),
      },
      {
        id: 'peak', label: 'Peak traffic', formula: 'average × 10', unit: 'req/s', answer: 600, accept: v => v >= 580 && v <= 620,
        hint: () => <>The busiest hour is <b>10×</b> the average. Multiply by 10.</>,
      },
      {
        id: 'burst', label: 'Room for bursts (+10%)', formula: 'peak × 1.1', unit: 'req/s', answer: 660, accept: v => v >= 640 && v <= 680,
        hint: () => 'Traffic wobbles above the peak. Add 10%: peak × 1.1.',
      },
      {
        id: 'size', label: 'Smallest server that fits', formula: 'first size ≥ your burst number', unit: 'req/s', answer: 1000, accept: v => v === 1000,
        hint: v => (v === 500 || v === 600 ? <>{fmt(v)} is less than 660, so bursts would overflow it. Go one size <b>up</b>.</> : v > 1000 ? 'That works, but it costs more than you need.' : 'Which of 250 / 500 / 600 / 1,000 / 1,500 / 2,500 is the first one at or above 660?'),
      },
      {
        id: 'cost', label: 'Monthly cost', formula: 'price of that server', unit: '$', answer: 100, accept: v => v === 100,
        hint: () => 'The 1,000 req/s server is the medium one, at $100 a month.', note: 'The cheapest server that passes. Bigger ones pass too, at $150 and $250.',
      },
    ],
    plan: { tiny: 0, small: 0, mid: 0, medium: 1, plus: 0, large: 0 },
    planText: 'One medium server (~1,000 req/s), $100/mo.',
  },

  quiz: [
    {
      tag: 'Reading the numbers',
      q: <>Your shop’s dashboard shows <b>400 req/s</b>. What does that mean?</>,
      options: [
        { text: '400 shoppers visited today', why: 'req/s is a rate: it counts requests arriving each second, not visitors per day.' },
        { text: 'About 400 requests arrive every second', correct: true, why: <><b>Requests per second</b>: how many requests reach the server each second, right now.</> },
        { text: 'Each request takes 400 ms', why: 'Time is measured in ms. req/s counts how many requests arrive, not how long they take.' },
        { text: 'The server is at 400% of its limit', why: 'req/s says nothing about the limit on its own. You’d compare it with what the server can handle.' },
      ],
    },
    {
      tag: 'Limits',
      q: <>A server handles about <b>1,000 req/s</b>. Traffic climbs to <b>1,500 req/s</b> and stays there. What happens?</>,
      options: [
        { text: 'The server speeds up to match', why: 'A server’s limit is fixed by its hardware. It can’t work faster because more requests arrive.' },
        { text: 'Requests queue up, and the ones that wait too long are dropped', correct: true, why: 'The extra 500 req/s have nowhere to go. The queue fills, then requests get dropped and shoppers see errors.' },
        { text: 'Everything still works, just a little slower', why: 'A queue can only absorb a short burst. With 500 extra req/s every second, it fills up fast.' },
        { text: 'The extra requests go to another server', why: 'There is only one server here, and nothing sends requests anywhere else.' },
      ],
    },
    {
      tag: 'Reply time',
      q: <>Traffic is just under the server’s limit, and the <b>reply time keeps rising</b>. What’s the most likely reason?</>,
      options: [
        { text: 'Requests are waiting in the queue', correct: true, why: 'Near the limit, requests often arrive while the server is still busy, so they wait. Waiting time adds to every reply.' },
        { text: 'The internet got slower', why: 'The trip across the internet stays about the same. What changed is how busy the server is.' },
        { text: 'The server is about to switch off', why: 'Servers don’t switch off because they’re busy. They just make requests wait.' },
        { text: 'Shoppers’ phones are too old', why: 'Every shopper’s reply time rose at once, so the cause is on your side: the server.' },
      ],
    },
    {
      tag: 'Choosing a server',
      q: <>Traffic peaks at <b>700 req/s</b>. You can buy servers for <b>500 req/s ($60)</b>, <b>1,000 req/s ($100)</b> or <b>2,500 req/s ($250)</b>. Which is the best buy?</>,
      options: [
        { text: 'The 500 req/s server', why: '500 is less than 700, so at peak the queue fills and requests get dropped.' },
        { text: 'The 1,000 req/s server', correct: true, why: 'It covers 700 with room for bursts, at the lowest price that works.' },
        { text: 'The 2,500 req/s server', why: 'It works, but you pay 2.5× more for capacity you’ll never use.' },
        { text: 'Two 500 req/s servers', why: <>Two servers sounds clever, but shoppers only know <b>one address</b>, so only one of them would get any traffic. More on that soon.</> },
      ],
    },
  ],
}
