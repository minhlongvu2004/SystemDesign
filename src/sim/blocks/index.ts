import type { BlockKind, Dot, NodeId, NodeSpec, NodeState, World } from '../types'
import { shoppers } from './shoppers'
import { server } from './server'
import { balancer } from './balancer'
import { cache } from './cache'
import { limiter } from './limiter'
import { queue } from './queue'

/** A building block: how one kind of part behaves. Add new kinds here. */
export interface BlockBehavior {
  create(spec: NodeSpec): NodeState
  receive(w: World, id: NodeId, dot: Dot): void
  step?(w: World, id: NodeId): void
}

export const BLOCKS: Record<BlockKind, BlockBehavior> = { shoppers, server, balancer, cache, database: server, bots: shoppers, limiter, queue }
