import type { Rng } from './rng'

export type NodeId = string
export type BlockKind = 'shoppers' | 'server' | 'balancer' | 'cache' | 'database' | 'bots' | 'limiter' | 'queue'
/** who a request belongs to: a real shopper, a bot, or a background job taken from a queue */
export type Client = 'shopper' | 'bot' | 'job'
export type BalanceRule = 'rr' | 'random' | 'least' | 'key'

export interface NodeSpec {
  id: NodeId
  kind: BlockKind
  col: number
  label: string
  /** Where this node sends requests (shoppers: first entry; balancer: candidates). */
  to?: NodeId[]
  /** Servers: requests per second it can handle. */
  capacity?: number
  /** Servers: the colour of the requests it handles. */
  color?: string
  /** Balancers: how it picks a server. */
  rule?: BalanceRule
  /** Balancers: a short name drawn instead of “Balancer” (drawing only). */
  title?: string
  /** Balancers with rule 'key': drawn as a load balancer with sticky sessions (each shopper always goes back to the same server). Drawing only. */
  sticky?: boolean
  /** Balancers: stop sending to a server whose answers are being held back (see the 'lag' event) once a health check notices, like a dead one. */
  ejectSlow?: boolean
  /** Servers: seconds one request is worked on here, when this part does slower work than the usual WORK_S (e.g. charging a card). */
  workS?: number
  /** Balancers: switch servers in `to` on as needed. The first `min` are always on; each new one takes `bootS` seconds to start.
   *  Every half second it aims for (total busyness, averaged over ~2 s, ÷ target) servers. */
  autoscale?: { min: number; target: number; bootS: number }
  /** rule 'key': the share of requests each target owns (same order as `to`) */
  shares?: number[]
  /** Caches: share of requests answered from the cache (0..1). */
  hitRate?: number
  /** Caches: when items go missing (see the 'flush' event), requests for an item someone is already fetching wait for that fetch instead of asking the database too. */
  coalesce?: boolean
  /** Caches: a warm copy takes over when the cache crashes, so a 'flush' event with `crash` loses nothing. */
  replica?: boolean
  /** Caches: how much a tagged 'flush' event loses on this cache (share of all requests), instead of the event's own share. */
  lose?: Record<string, number>
  /** Bots: total requests per second, and how many separate bot clients send them. */
  rate?: number
  clients?: number
  /** Shoppers: requests per second one real shopper sends. */
  perClient?: number
  /** Rate limiters: most requests per second allowed from one client. */
  limit?: number
  /** Queues: most jobs held, and how long (s) a job may wait before it's thrown away. */
  maxWait?: number
  /** Shoppers: when a server turns a request away, try again up to `max` more times, waiting `delayS`
   *  (doubled each time with `backoff`, randomly 0.5–1.5× with `jitter`). Only the last failure counts.
   *  `budget`: retries in the last second may be at most this share of new requests in that second. */
  retry?: { max: number; delayS: number; backoff: boolean; jitter: boolean; budget?: number }
  /** Shoppers: give up on a request whose reply takes longer than this (seconds). The server still did the work. */
  timeoutS?: number
  /** Shoppers: share of requests that change data (writes); the rest only read. */
  writeShare?: number
  /** Servers: where writes go (reads follow `to`). */
  writeTo?: NodeId
  /** Servers: most requests that may be in progress at once, counting the ones still waiting on a part further down. A full pool turns every new request away. */
  pool?: number
  /** Servers at the end of a chain: remember each request's key, so an attempt of a request already carried out gets the saved answer at once
   *  instead of being done again (an idempotency key). */
  dedupe?: boolean
  /** Servers: give up on a forwarded request after this long (s). Its pool slot is freed and the circuit breaker counts a failure. */
  callTimeoutS?: number
  /** Servers: a circuit breaker on forwarded requests. A call still unanswered after `slowS` seconds counts as a failure (the caller keeps
   *  waiting until its own call timeout). After `failures` of them within `windowS` seconds the breaker opens: forwarded requests fail at
   *  once. After `cooldownS` it lets one trial request through; if that is answered in time it closes again. */
  breaker?: { slowS: number; failures: number; windowS: number; cooldownS: number }
  /** Databases: copies of this one, in the order they’d take over. When it dies, the first copy still alive takes over, and requests
   *  answered in the last `lagS` seconds of that copy were never copied: they count as lost. */
  copies?: NodeId[]
  /** Database copies: how far behind the main database this copy is (s); 0 or unset for a copy that confirms every write (synchronous). */
  lagS?: number
  /** Extra network time (ms, there and back) to reach this part: how far away it is. */
  netMs?: number
  /** Fixed vertical position on the canvas (otherwise spread down the column). */
  y?: number
  /** Drawing only. Servers: drawn as this many racks side by side (a bigger machine). */
  racks?: number
  /** Drawing only. Servers: a receipt slip under the card lists what it charged; a charge done twice prints in red. */
  receipts?: boolean
  /** Drawing only. Shoppers: drawn as a phone (requests come from an app). */
  app?: boolean
  /** Drawing only. A part whose `to` holds a main and a standby: a heartbeat line joins the two. */
  heartbeat?: boolean
  /** Drawing only. Tagged "no backup": nothing takes over if it dies. */
  noBackup?: boolean
  /** Drawing only. A small tag above the card saying what this part holds (e.g. its share of carts); `deadText` once it has died. */
  tag?: { text: string; deadText?: string }
  /** Drawing only. Caches: how keys are spread over `nodes` cache nodes, drawn above the card: `mod` buckets (hash mod n),
   *  a hash `ring`, or a ring with virtual nodes (`vnodes`). The share of keys that moved lights up while they refill. */
  ring?: { nodes: number; scheme: 'mod' | 'ring' | 'vnodes' }
}

/** A coloured backdrop on the canvas (a zone, a region), drawn behind the parts. Drawing only: the simulation ignores it. */
export interface Area {
  id: string
  label: string
  tone: 'zoneA' | 'zoneB' | 'zoneC' | 'city' | 'region' | 'overseas'
  /** drawn around these parts (or around other areas, by area id) */
  around?: string[]
  /** or this fixed box, for an area with nothing in it */
  rect?: { x: number; y: number; w: number; h: number }
  /** shown after the label, e.g. 'empty' */
  note?: string
  /** the area goes dark (a power cut) while this part is dead, or while every one of these parts is dead */
  darkWhen?: NodeId | NodeId[]
  /** what a dark area says (default: power cut) */
  darkLabel?: string
  /** draw an ocean beside it: above it, or to its left */
  ocean?: 'above' | 'left'
  /** hug the parts closely, label written up the left side (for a tall column of parts) */
  tight?: boolean
}

export interface Topology {
  colX: number[]
  nodes: NodeSpec[]
  /** coloured backdrops: zones and regions */
  areas?: Area[]
  /** Drawing only: a live chart of reply times in the corner, marking where the slowest 5% start */
  replyChart?: boolean
  /** Drawing only: a slow server shows the answers it is holding back, piled beside its card */
  heldPile?: boolean
}

export interface Vec {
  x: number
  y: number
}

export type CaseEvent =
  | { at: number; kind: 'kill'; node: NodeId }
  | { at: number; kind: 'revive'; node: NodeId }
  | { at: number; kind: 'killBiggestServer' }
  /** From now on this server takes `s` extra seconds to answer each request (0 = back to normal). Requests wait; it doesn't refuse them. */
  | { at: number; kind: 'lag'; node: NodeId; s: number }
  /** A cache loses items: `share` of all requests stop being hits. They stay lost for `holdS` seconds, then come back evenly over `refillS`.
   *  `dup`: the share of those misses that ask for an item already being fetched (a cache with `coalesce` lets them wait instead).
   *  `crash`: the cache itself restarted empty (a cache with a `replica` loses nothing).
   *  `tag`: the cache's own `lose[tag]`, if it has one, replaces `share` (how much moves depends on how the cache is built). */
  | { at: number; kind: 'flush'; node: NodeId; share: number; holdS: number; refillS: number; dup: number; crash?: boolean; tag?: string }

export interface LiveStats {
  /** req/s served over the stats window */
  served: number
  /** req/s dropped over the stats window */
  dropped: number
  dropPct: number
  /** average reply time, or null when nothing was served */
  ms: number | null
  /** reply time that 95% of answered requests beat (ms), or null when nothing was served */
  p95?: number | null
  /** requests carried out twice so far in this world */
  dup?: number
  /** something was carried out twice in the last 1.5 s */
  dupRecent?: boolean
}

export interface Dot {
  from: Vec
  to: Vec
  /** progress 0..1 */
  t: number
  dur: number
  color: string
  kind: 'request' | 'reply'
  /** node that receives the dot on arrival (null for replies) */
  target: NodeId | null
  /** node that sent it (null for replies) */
  source: NodeId | null
  /** seconds this request has already spent waiting and being worked on at earlier parts */
  acc?: number
  /** who sent it (default: a real shopper) */
  client?: Client
  /** it changes data (a write), so it must reach the primary database */
  write?: boolean
  /** how many times this request has already been retried */
  tries?: number
  /** the pool slot a calling server holds for this request while it waits for the answer */
  hold?: Hold
  /** an earlier attempt of this request was already carried out (the shopper gave up waiting and tried again) */
  done?: boolean
}

/** A calling server's claim on one forwarded request. `dead`: the caller gave up and already counted it as failed. */
export interface Hold {
  id: NodeId
  at: number
  dead: boolean
  /** the single request a half-open breaker lets through to test the part */
  trial?: boolean
  /** the breaker has already counted this request as a failure */
  counted?: boolean
}

export interface FallingDot {
  /** it will be tried again (drawn amber, not red) */
  retry?: boolean
  x: number
  y: number
  vx: number
  vy: number
  life: number
  /** a bot request turned away by a rate limiter (grey, not a failure) */
  blocked?: boolean
}

export type SimEvent = { t: number; type: 'serve'; wait: number } | { t: number; type: 'drop' }

export interface ShoppersState {
  kind: 'shoppers'
}

export interface ServerState {
  kind: 'server'
  capacity: number
  /** seconds to serve one dot */
  service: number
  /** most dots that may wait in the queue */
  qmax: number
  /** waiting dots: when each joined the queue, and its time spent at earlier parts */
  queue: { enq: number; acc: number; client: Client; write: boolean; tries: number; hold?: Hold; done?: boolean }[]
  busy: { enq: number; start: number; end: number; acc: number; client: Client; write: boolean; tries: number; hold?: Hold; done?: boolean } | null
  /** extra seconds each answer is held back (see the 'lag' event) */
  lag: number
  /** when the current lag started */
  lagAt: number
  /** answers held back by the lag, with the reply time they will show when released */
  lagging: { end: number; total: number; client: Client; write: boolean; tries: number; hold?: Hold; done?: boolean }[]
  /** when this server last did a write a second time (see `dedupe`) */
  lastDup: number
  /** circuit breaker state (only used when the spec has a breaker) */
  guard: BreakerState
  freeAt: number
  /** dots travelling towards this server */
  inflight: number
  /** smoothed 0..1 busy fraction */
  util: number
  alive: boolean
  killedAt: number | null
  /** the balancer has noticed it is dead */
  detected: boolean
  lastDrop: number
  lastServe: number
  /** when it is (or will be) switched on; null = off. Ordinary servers are on from 0. */
  bootAt: number | null
}

export interface BreakerState {
  state: 'closed' | 'open' | 'half'
  /** times of recent timeouts */
  fails: number[]
  openedAt: number
  /** a trial request is out, and when it was sent */
  trial: boolean
  trialAt: number
}

export interface BalancerState {
  kind: 'balancer'
  /** round-robin counter */
  rr: number
  /** rule 'key': running credit per target, so shares come out exactly */
  credit: number[]
  /** autoscale: next time to check, and total busyness of the on servers averaged over ~2 s */
  nextScale: number
  work: number
  alive: boolean
  killedAt: number | null
  /** shoppers' health check has noticed it is dead */
  detected: boolean
}

export interface CacheState {
  kind: 'cache'
  hitRate: number
  /** items lost by a 'flush' event, while they come back */
  cold: { at: number; share: number; holdS: number; refillS: number; dup: number } | null
  /** hit credit: a hit happens each time it reaches 1, so hits are exact and repeatable */
  credit: number
  hits: number
  total: number
  lastHit: number
}

export interface BotsState {
  kind: 'bots'
}

export interface LimiterState {
  kind: 'limiter'
  limit: number
  /** pass credit per client type: a request passes each time it reaches 1 */
  credit: Record<'shopper' | 'bot', number>
  blocked: number
  lastBlock: number
}

export interface QueueState {
  kind: 'queue'
  capacity: number
  maxWait: number
  /** waiting jobs, oldest first */
  jobs: { enq: number }[]
  lastDrop: number
}

export type NodeState = ShoppersState | ServerState | BalancerState | CacheState | BotsState | LimiterState | QueueState

export interface World {
  now: number
  rng: Rng
  topology: Topology
  specs: Record<NodeId, NodeSpec>
  pos: Record<NodeId, Vec>
  nodes: Record<NodeId, NodeState>
  dots: Dot[]
  falling: FallingDot[]
  /** serve/drop events inside the stats window, oldest first */
  events: SimEvent[]
  /** server-seconds the autoscaler's extra servers have been switched on (what the cloud bills by the minute) */
  spareSec: number
  /** cumulative dots served / dropped since the world was created */
  counters: { served: number; dropped: number; waitSum: number; lost: number; dup: number; wServed: number; wDropped: number }
  /** every shopper reply time (s) in this world, only kept when a run grades the slowest 5% */
  waits: number[] | null
  /** when recent shopper requests were answered (only kept when some database has copies) */
  recentServes: number[] | null
  /** current requests per second */
  traffic: number
  nextSpawn: number
  scheduled: CaseEvent[]
  /** bot requests per second, split across this many bot clients */
  botTraffic: number
  botClients: number
  nextBotSpawn: number
  /** requests per second one real shopper sends */
  shopperPerClient: number
  /** share of shopper requests that are writes, and the credit that spreads them evenly */
  writeShare: number
  writeCredit: number
  /** shopper requests waiting to be tried again */
  retries: { at: number; tries: number; acc: number; write: boolean; done?: boolean }[]
  retriesSent: number
  /** times of new shopper requests and of scheduled retries in the last second (for the retry budget) */
  recentNew: number[]
  recentRetry: number[]
  /** bot requests: never part of shopper stats or grading */
  botCounters: { served: number; dropped: number; blocked: number }
  /** background jobs taken from queues: finished, and thrown away for waiting too long */
  jobCounters: { done: number; expired: number }
}
