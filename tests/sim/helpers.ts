import type { Topology, NodeSpec } from '../../src/sim/types'

export const COLS = [80, 320, 620]

export function server(id: string, capacity: number, label = id): NodeSpec {
  return { id, kind: 'server', col: 2, label, capacity, color: '#3b82f6' }
}

/** shoppers → servers directly (only the first server gets traffic) */
export function direct(...servers: NodeSpec[]): Topology {
  return { colX: COLS, nodes: [{ id: 'shop', kind: 'shoppers', col: 0, label: 'Shoppers', to: [servers[0].id] }, ...servers] }
}

/** shoppers → balancer → servers */
export function balanced(rule: 'rr' | 'random' | 'least', ...servers: NodeSpec[]): Topology {
  return {
    colX: COLS,
    nodes: [
      { id: 'shop', kind: 'shoppers', col: 0, label: 'Shoppers', to: ['lb'] },
      { id: 'lb', kind: 'balancer', col: 1, label: 'Load balancer', rule, to: servers.map(s => s.id) },
      ...servers,
    ],
  }
}
