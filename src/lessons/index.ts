import { firstServer } from './first-server'
import { scalingUp } from './scaling-up'
import { loadBalancing } from './load-balancing'
import { caching } from './caching'
import { rateLimiting } from './rate-limiting'
import { failover } from './failover'
import { messageQueues } from './message-queues'
import { cdn } from './cdn'
import { readReplicas } from './read-replicas'
import { sharding } from './sharding'
import { autoscaling } from './autoscaling'
import { retries } from './retries'
import { estimation } from './estimation'
import { zones } from './zones'
import { circuitBreakers } from './circuit-breakers'
import { sessions } from './sessions'
import { coldCaches } from './cold-caches'
import { consistentHashing } from './consistent-hashing'
import { replication } from './replication'
import { tailLatency } from './tail-latency'
import { idempotency } from './idempotency'
import { bulkheads } from './bulkheads'
import type { Lesson } from './types'

/** Every playable lesson. Adding a lesson file here puts it on the home page. */
export const LESSONS: Lesson[] = [firstServer, scalingUp, loadBalancing, caching, rateLimiting, failover, messageQueues, cdn, readReplicas, sharding, autoscaling, retries, estimation, zones, circuitBreakers, sessions, coldCaches, consistentHashing, replication, tailLatency, idempotency, bulkheads].sort((a, b) => a.order - b.order)

export interface Section {
  id: string
  title: string
  /** lessons not built yet, shown as "Coming soon" */
  planned: { order: number; title: string }[]
}

export const SECTIONS: Section[] = [
  {
    id: 'scaling-basics',
    title: 'Scaling basics',
    planned: [
    ],
  },
  { id: 'going-further', title: 'Going further', planned: [] },
  { id: 'data-and-state', title: 'Data and state', planned: [] },
  { id: 'reliability', title: 'Reliability', planned: [] },
]
