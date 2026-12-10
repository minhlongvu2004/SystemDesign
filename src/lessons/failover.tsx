import type { CaseEvent, NodeSpec, Topology } from '../sim/types'
import type { TrafficCase } from '../sim/runner'
import { SERVER_COLORS } from '../render/palette'
import { designCost } from './designs'
import { burst, fmt, steadyExamples } from './shop'
import type { Design, Lesson, PartDef } from './types'

const BUDGET = 900
const CAP = 1000
const MEDIUM_CAP = 2000
const NAMES = 'ABCDEF'

const parts: PartDef[] = [
  { type: 'count', id: 'servers', icon: '🖥', label: 'Small server', spec: '$100/mo · ~1,000 req/s', price: 100, max: 6 },
  { type: 'count', id: 'medium', icon: '🗄', label: 'Medium server', spec: '$190/mo · ~2,000 req/s', price: 190, max: 6 },
  { type: 'toggle', id: 'standbyLb', icon: '⚖️', label: 'Standby load balancer', spec: '$50/mo · takes over if the main one dies', price: 50 },
  { type: 'toggle', id: 'standbyDb', icon: '🛢', label: 'Standby database', spec: '$150/mo · a kept-up-to-date copy', price: 150 },
]

/** Shoppers → load balancer (+ standby) → servers → database (+ standby). */
function shop(servers: number | number[], standbyLb: boolean, standbyDb: boolean): Topology {
  const caps = typeof servers === 'number' ? Array<number>(servers).fill(CAP) : servers
  const ids = caps.map((_, i) => `s${i}`)
  const dbs = standbyDb ? ['db', 'db2'] : ['db']
  const nodes: NodeSpec[] = [
    { id: 'shop', kind: 'shoppers', col: 0, label: 'Shoppers', to: standbyLb ? ['lb', 'lb2'] : ['lb'], heartbeat: standbyLb },
    { id: 'lb', kind: 'balancer', col: 1, label: 'Load balancer', rule: 'rr', to: ids, y: standbyLb ? 135 : undefined, noBackup: !standbyLb },
    ...(standbyLb ? [{ id: 'lb2', kind: 'balancer' as const, col: 1, label: 'Standby balancer', rule: 'rr' as const, to: ids, y: 290 }] : []),
    ...ids.map((id, i) => ({ id, kind: 'server' as const, col: 2, label: `${caps[i] > CAP ? 'Medium server' : 'Server'} ${NAMES[i]}`, capacity: caps[i], color: SERVER_COLORS[i], to: dbs, heartbeat: standbyDb })),
    { id: 'db', kind: 'database', col: 3, label: 'Database', capacity: 6000, color: '#8b5cf6', noBackup: !standbyDb },
    ...(standbyDb ? [{ id: 'db2', kind: 'database' as const, col: 3, label: 'Standby DB', capacity: 6000, color: '#8b5cf6' }] : []),
  ]
  return { colX: [70, 225, 425, 640], nodes }
}
/** Medium servers first: the cases kill Server A and then B, so the biggest machines are the ones that die. */
const capsOf = (d: Design) => [...Array(Number(d.medium ?? 0)).fill(MEDIUM_CAP), ...Array(Number(d.servers)).fill(CAP)] as number[]
const topology = (d: Design) => shop(capsOf(d), d.standbyLb === true, d.standbyDb === true)

const kill = (at: number, node: string): CaseEvent => ({ at, kind: 'kill', node })
const peak = (t: number) => Math.min(1, t) * 2400 * burst(t)
const hidden: TrafficCase[] = [
  { name: 'Busy evening', desc: '2,400 req/s, wobbling up to 2,640', need: 2640, at: peak, dur: 6, from: 1.5 },
  { name: 'A server dies', desc: 'Server A dies at peak (measured after the health check notices)', need: 2640, at: peak, dur: 8, from: 3.5, events: [kill(1.5, 's0')] },
  { name: 'Two in a row', desc: 'Server A dies, then Server B two seconds later', need: 2640, at: peak, dur: 14, from: 5.5, events: [kill(1.5, 's0'), kill(3.5, 's1')] },
  { name: 'Load balancer dies', desc: 'the main load balancer dies at peak', need: 2640, at: peak, dur: 8, from: 3.5, events: [kill(1.5, 'lb')] },
  { name: 'Database dies', desc: 'the database dies at peak', need: 2640, at: peak, dur: 8, from: 3.5, events: [kill(1.5, 'db')] },
]

export const failover: Lesson = {
  id: 'failover',
  section: 'scaling-basics',
  order: 6,
  kicker: 'LESSON 06 // SCALING BASICS',
  title: 'When a Server Dies',
  lede: 'Find every part that can take the whole shop down, and give it a backup.',
  command: './learn failover',
  times: ['~1 min', '~4 min', '~3 min', '~3 min', '~3 min', '~2 min'],
  difficulty: 3,
  brief: { job: 'Peak 2,400 req/s. Survive servers, the load balancer and the database dying, within $900/month.' },

  problem: {
    text: (
      <>
        <p>
          Your shop has <b>four servers</b> behind a load balancer: one spare, just like you learned in lesson 3. Losing a server no longer
          scares you.
        </p>
        <p>
          But servers aren’t the only machines in the picture. <b>Watch for a few seconds.</b> You can move the traffic, but it won’t save you.
        </p>
      </>
    ),
    brokenText: (
      <>
        💥 <b>The load balancer died</b>, and every request goes through it. Four healthy servers sit there with nothing to do, and the whole shop is
        down.
        <br />
        <br />
        Spare servers protect you from one kind of failure. What about everything else?
      </>
    ),
    topology: shop(4, false, false),
    slider: { min: 500, max: 5000, step: 100, start: 1500 },
    breakAt: { failPct: 0.08, forSeconds: 1 },
    events: [kill(4, 'lb')],
  },

  learn: [
    {
      title: 'One spare covers one failure',
      text: (
        <>
          A quick reminder from lesson 3: with four servers for 2,000 req/s, losing <b>Server A</b> still leaves 3,000. One spare server is called{' '}
          <b>N+1</b>.
        </>
      ),
      topology: shop(4, false, false),
      traffic: 2000,
      events: [kill(2, 's0')],
      replayLabel: '↻ Crash Server A again',
    },
    {
      title: 'Bad luck comes in pairs',
      text: (
        <>
          Failures often come together: the same bad update, the same overheating rack. Here B dies two seconds after A. Two servers are left for
          2,600 req/s, and they can’t keep up. Surviving two failures takes <b>N+2</b>.
        </>
      ),
      topology: shop(4, false, false),
      traffic: 2600,
      events: [kill(2, 's0'), kill(4, 's1')],
      replayLabel: '↻ Crash them again',
    },
    {
      title: 'Who watches the load balancer?',
      text: (
        <>
          Every request passes through the <b>load balancer</b>. If it dies, it doesn’t matter how many servers you have. Any part that everything
          depends on, with no backup, is a <b>single point of failure</b>.
        </>
      ),
      topology: shop(4, false, false),
      traffic: 1500,
      events: [kill(2, 'lb')],
      replayLabel: '↻ Crash it again',
    },
    {
      title: 'A standby takes over',
      text: (
        <>
          Add a second load balancer on <b>standby</b> (dashed line). When a health check notices the main one is gone, shoppers are sent to the
          standby instead. This switch is called <b>failover</b>. It isn’t instant: requests in the gap before anyone notices are lost.
        </>
      ),
      topology: shop(4, true, false),
      traffic: 1500,
      events: [kill(2, 'lb')],
      replayLabel: '↻ Crash the main one again',
    },
    {
      title: 'The database needs a backup too',
      text: (
        <>
          Every server needs the <b>database</b>, so it’s a single point of failure as well. A <b>standby database</b> keeps an up-to-date copy of
          the data (this copying is called <b>replication</b>), and the servers switch to it when the main one dies.
        </>
      ),
      topology: shop(4, false, true),
      traffic: 1500,
      events: [kill(2, 'db')],
      replayLabel: '↻ Crash the database again',
    },
    {
      title: 'Recap',
      text: (
        <>
          Go through your design part by part and ask: <b>if this dies, does the shop die?</b> Give each such part a backup: spare servers (
          <b>N+1</b>, <b>N+2</b>), a standby load balancer, a standby database. Backups cost money, so buy the ones the risks call for.
        </>
      ),
      topology: shop(5, true, true),
      traffic: 2000,
    },
  ],

  build: {
    task: (
      <>
        <b>The job.</b> Traffic peaks around <b>2,400 req/s</b>, bursting above that. Survive a server dying, <b>two servers dying in a row</b>,
        the <b>load balancer</b> dying and the <b>database</b> dying. Each crash is measured once the health check has noticed it.
        <br />
        Keep failed requests under <b>2%</b>, within <b>${BUDGET}/month</b>. The main load balancer and database are already paid for.
      </>
    ),
    budget: BUDGET,
    parts,
    start: { servers: 4, medium: 0, standbyLb: false, standbyDb: false },
    topology,
    group: { parts: ['servers', 'medium'], max: 6 },
    isEmpty: d => capsOf(d).length === 0,
    describe: d => {
      const small = Number(d.servers), med = Number(d.medium ?? 0), n = small + med
      const counts = [small ? `${small} small` : '', med ? `${med} medium` : ''].filter(Boolean).join(' + ')
      const extras = [d.standbyLb ? 'standby load balancer' : '', d.standbyDb ? 'standby database' : ''].filter(Boolean)
      return `${counts} server${n === 1 ? '' : 's'}${extras.length ? ' + ' + extras.join(' + ') : ', no standbys'} · $${designCost(parts, d)}/mo`
    },
    practice: { min: 100, max: 600, step: 100, start: 300, note: 'Practice runs have no crashes in them: only the hidden cases do.' },
    examples: steadyExamples([200, 400, 600]),
  },

  submit: {
    cases: hidden,
    maxFailPct: 0.02,
    seed: 6,
    best: { servers: 5, medium: 0, standbyLb: true, standbyDb: true },
    hint: (d, failedAt) => {
      const c = hidden[failedAt], caps = capsOf(d), total = caps.reduce((a, x) => a + x, 0)
      const killed = c.events?.filter(e => e.kind === 'kill' && e.node.startsWith('s')).length ?? 0
      if (c.events?.some(e => e.kind === 'kill' && e.node === 'lb') && !d.standbyLb)
        return 'Your only load balancer died, and shoppers had nowhere else to go. Even a load balancer can be a single point of failure.'
      if (c.events?.some(e => e.kind === 'kill' && e.node === 'db') && !d.standbyDb)
        return 'Your only database died, and every server needs it to answer. Nothing could be served until it came back.'
      const rest = caps.slice(killed).reduce((a, x) => a + x, 0)
      if (killed && rest < c.need * 1.15)
        return (
          <>
            After losing {killed === 1 ? 'one server' : `${killed} servers`} you have about <b>{fmt(rest)} req/s</b> left, but this case needs{' '}
            <b>{fmt(c.need)}</b>.
          </>
        )
      return (
        <>
          This case needs about <b>{fmt(c.need)} req/s</b>, and your servers handle about <b>{fmt(total)}</b>.
        </>
      )
    },
  },

  math: {
    intro: <>Reliability is arithmetic too: how many servers the traffic needs, plus how many failures you must survive, plus the backups.</>,
    scenario: (
      <>
        📈 Peak <b>2,400 req/s</b> · bursts <b>+10%</b> · servers handle <b>1,000 req/s</b> for <b>$100</b> (or <b>2,000 for $190</b>, but then the one that dies takes more with it) · survive <b>2 server failures</b> ·
        standby load balancer <b>$50</b> · standby database <b>$150</b> · budget <b>${BUDGET}/mo</b>.
      </>
    ),
    rows: [
      {
        id: 'need', label: 'Servers needed with nothing broken', formula: '2,640 ÷ 1,000, rounded up', unit: 'servers', answer: 3, accept: v => v === 3,
        hint: v => (v === 2 ? <>Bursts reach <b>2,640</b>, more than 2 servers can take. Round up.</> : '2,640 ÷ 1,000 = 2.64. You can’t buy part of a server: round up.'),
      },
      {
        id: 'spares', label: 'Servers including spares', formula: 'needed + 2 that may fail', unit: 'servers', answer: 5, accept: v => v === 5,
        hint: () => 'Two can fail in a row, so add two spares: 3 + 2.', note: 'This is N+2.',
      },
      {
        id: 'serverCost', label: 'Server cost', formula: '5 × $100', unit: '$', answer: 500, accept: v => v === 500,
        hint: () => '5 servers at $100 each.',
      },
      {
        id: 'standbys', label: 'Standby cost', formula: '$50 + $150', unit: '$', answer: 200, accept: v => v === 200,
        hint: () => 'One standby load balancer and one standby database.',
      },
      {
        id: 'total', label: 'Monthly total', formula: 'servers + standbys', unit: '$', answer: 700, accept: v => v === 700,
        hint: () => '$500 + $200.', note: 'The cheapest design that survives every crash. Bigger servers or more spares pass too, but cost more ✓',
      },
    ],
    plan: { servers: 5, medium: 0, standbyLb: true, standbyDb: true },
    planText: '5 servers + a standby load balancer + a standby database, $700/mo.',
  },

  quiz: [
    {
      tag: 'Words',
      q: <>What is a <b>single point of failure</b>?</>,
      options: [
        { text: 'The slowest part of the system', why: 'That’s the bottleneck. A single point of failure is about breaking, not speed.' },
        { text: 'A part that takes the whole system down when it breaks, because nothing backs it up', correct: true, why: 'Everything depends on it and there’s no backup, so one failure stops everything.' },
        { text: 'The first server to crash', why: 'Any part can crash. What matters is whether the system survives it.' },
        { text: 'A server with no load balancer', why: 'That’s one example, but the idea is wider: load balancers and databases can be single points too.' },
      ],
    },
    {
      tag: 'Spares',
      q: <>You need <b>3 servers</b> at peak and must survive <b>2 failures at once</b>. How many servers do you buy?</>,
      options: [
        { text: '3', why: 'Then the first failure already leaves you short.' },
        { text: '4', why: 'That covers one failure (N+1). The second one would leave only 2.' },
        { text: '5', correct: true, why: '3 needed + 2 spares = 5. That’s N+2.' },
        { text: '6', why: 'That works, but it’s one more than you need: you pay for a spare you don’t need.' },
      ],
    },
    {
      tag: 'Failover',
      q: <>You have a standby load balancer, yet a few requests still fail when the main one dies. Why?</>,
      options: [
        { text: 'The standby is broken', why: 'It takes over fine. The failures happen before it does.' },
        { text: 'It takes a moment for the health check to notice and switch', correct: true, why: 'Until someone notices the main one is gone, requests keep going to it and are lost. Faster checks shrink this gap.' },
        { text: 'Standbys are slower than main balancers', why: 'They’re the same machine. The loss is in the switch-over gap.' },
        { text: 'The servers rejected them', why: 'The servers were fine. The requests never reached them.' },
      ],
    },
    {
      tag: 'Spot the risk',
      q: <>A shop has <b>6 servers</b>, <b>one load balancer</b> and <b>one database</b>. What’s its weakest point?</>,
      options: [
        { text: 'Too few servers', why: 'Six servers leave plenty of spares for most shops.' },
        { text: 'The load balancer and the database: there’s only one of each', correct: true, why: 'Either one dying takes the whole shop down, however many servers there are.' },
        { text: 'Too many servers', why: 'Extra servers cost money but don’t make the shop less reliable.' },
        { text: 'Nothing: it’s fully protected', why: 'Ask the key question for each part: if this dies, does the shop die? For two of them the answer is yes.' },
      ],
    },
  ],
}
