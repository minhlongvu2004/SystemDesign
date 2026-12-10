import { describe, it, expect } from 'vitest'
import { drawWorld } from '../../src/render/drawWorld'
import { createWorld, killNode, setTraffic, stepWorld } from '../../src/sim/world'
import type { NodeSpec, Topology, World } from '../../src/sim/types'

function draw(w: World): string[] {
  const ctx = document.createElement('canvas').getContext('2d')!
  drawWorld(ctx, w, { mood: 0, reducedMotion: true })
  return (ctx as unknown as { __getEvents(): { type: string; props: { text?: string } }[] })
    .__getEvents().filter(e => e.type === 'fillText').map(e => e.props.text ?? '')
}
const run = (t: Topology, rps: number, steps: number, prep?: (w: World) => void) => {
  const w = createWorld(t, 1)
  prep?.(w)
  setTraffic(w, rps)
  for (let i = 0; i < steps; i++) stepWorld(w)
  return w
}
const srv = (id: string, extra: Partial<NodeSpec> = {}): NodeSpec => ({ id, kind: 'server', col: 1, label: id, capacity: 1000, color: '#3b82f6', ...extra })

describe('lesson props', () => {
  it('a payment server with receipts prints charges on a slip', () => {
    const w = run({ colX: [80, 400], nodes: [{ id: 'shop', kind: 'shoppers', col: 0, label: 'Shoppers', to: ['pay'] }, srv('pay', { receipts: true })] }, 300, 1)
    draw(w)
    for (let i = 0; i < 120; i++) { stepWorld(w); draw(w) }
    const t = draw(w)
    expect(t).toContain('RECEIPTS')
    expect(t.some(s => /^#\d+ charged ✓$/.test(s))).toBe(true)
  })
  it('shoppers using an app are drawn as a phone, so their label sits lower than on the usual card', () => {
    const labelY = (app: boolean) => {
      const w = run({ colX: [80, 400], nodes: [{ id: 'shop', kind: 'shoppers', col: 0, label: 'Shoppers’ app', app, to: ['s'] }, srv('s')] }, 300, 30)
      const ctx = document.createElement('canvas').getContext('2d')!
      drawWorld(ctx, w, { mood: 0, reducedMotion: true })
      const ev = (ctx as unknown as { __getEvents(): { type: string; props: { text?: string; y?: number } }[] }).__getEvents()
      return ev.find(e => e.type === 'fillText' && e.props.text === 'Shoppers’ app')!.props.y! - w.pos.shop.y
    }
    expect(labelY(false)).toBe(68)
    expect(labelY(true)).toBe(76)
  })
  it('a part and its standby are joined by a heartbeat that stops when the main one dies', () => {
    const t: Topology = { colX: [80, 400], nodes: [{ id: 'shop', kind: 'shoppers', col: 0, label: 'Shoppers', to: ['a', 'b'], heartbeat: true }, srv('a', { y: 120 }), srv('b', { y: 300 })] }
    expect(draw(run(t, 300, 30))).toContain('heartbeat')
    const dead = run(t, 300, 30)
    killNode(dead, 'a')
    expect(draw(dead).some(s => s.startsWith('✖ no heartbeat'))).toBe(true)
  })
  it('a part with no backup is tagged', () => {
    expect(draw(run({ colX: [80, 400], nodes: [{ id: 'shop', kind: 'shoppers', col: 0, label: 'Shoppers', to: ['s'] }, srv('s', { noBackup: true })] }, 300, 10))).toContain('⚠ no backup')
  })
  it('a breaker on a forwarded line is drawn as a switch that says its state', () => {
    const t: Topology = {
      colX: [80, 300, 600],
      nodes: [
        { id: 'shop', kind: 'shoppers', col: 0, label: 'Shoppers', to: ['web'], writeShare: 0.5 },
        { id: 'web', kind: 'server', col: 1, label: 'Web', capacity: 5000, color: '#3b82f6', writeTo: 'pay', pool: 500, breaker: { slowS: 0.5, failures: 3, windowS: 2, cooldownS: 2 } },
        { id: 'pay', kind: 'server', col: 2, label: 'Pay', capacity: 3000, color: '#10b981' },
      ],
    }
    expect(draw(run(t, 300, 30))).toContain('breaker closed')
  })
  it('a server drawn with more racks gets a wider card', () => {
    const one = { colX: [80, 400], nodes: [{ id: 'shop', kind: 'shoppers', col: 0, label: 'Shoppers', to: ['s'] }, srv('s')] } as Topology
    const three = { ...one, nodes: [one.nodes[0], srv('s', { racks: 3 })] } as Topology
    const labelX = (t: Topology) => {
      const ctx = document.createElement('canvas').getContext('2d')!
      drawWorld(ctx, run(t, 100, 5), { mood: 0, reducedMotion: true })
      return (ctx as unknown as { __getEvents(): { type: string; props: { text?: string; x?: number } }[] }).__getEvents().find(e => e.type === 'fillText' && e.props.text === 's')!.props.x!
    }
    expect(labelX(three) - labelX(one)).toBe(44)
  })
  it('a part is tagged with what it holds, and the tag changes once it has died', () => {
    const t: Topology = { colX: [80, 400], nodes: [{ id: 'shop', kind: 'shoppers', col: 0, label: 'Shoppers', to: ['s'] }, srv('s', { tag: { text: '🛒 33% of carts', deadText: '🛒 its carts are gone' } })] }
    expect(draw(run(t, 300, 10))).toContain('🛒 33% of carts')
    expect(draw(run(t, 300, 10, w => killNode(w, 's')))).toContain('🛒 its carts are gone')
  })
  it('a slow server shows the answers it is holding back, only where the lesson asks for it', () => {
    const held = (heldPile: boolean) => {
      const t: Topology = { colX: [80, 400], nodes: [{ id: 'shop', kind: 'shoppers', col: 0, label: 'Shoppers', to: ['s'] }, srv('s')], heldPile }
      const w = createWorld(t, 1, [{ at: 0, kind: 'lag', node: 's', s: 0.4 }])
      setTraffic(w, 500)
      for (let i = 0; i < 40; i++) stepWorld(w)
      return draw(w).some(s => /^⏳ \d+ held$/.test(s))
    }
    expect(held(true)).toBe(true)
    expect(held(false)).toBe(false)
  })
  it('a topology with a reply chart draws where the slowest 5% start', () => {
    const t: Topology = { colX: [80, 400], nodes: [{ id: 'shop', kind: 'shoppers', col: 0, label: 'Shoppers', to: ['s'] }, srv('s')], replyChart: true }
    const text = draw(run(t, 500, 90))
    expect(text).toContain('REPLY TIMES')
    expect(text.some(s => /^slowest 5%: \d+ ms\+$/.test(s))).toBe(true)
  })
  it('a cache with a ring shows the share of keys that moved while it refills', () => {
    const t: Topology = {
      colX: [80, 300, 600],
      nodes: [
        { id: 'shop', kind: 'shoppers', col: 0, label: 'Shoppers', to: ['c'] },
        { id: 'c', kind: 'cache', col: 1, label: 'Cache', hitRate: 0.8, ring: { nodes: 4, scheme: 'ring' }, to: ['db'] },
        { id: 'db', kind: 'database', col: 2, label: 'DB', capacity: 3000, color: '#8b5cf6' },
      ],
    }
    expect(draw(run(t, 300, 10))).toContain('hash ring · 4 nodes')
    const w = createWorld(t, 1, [{ at: 0.1, kind: 'flush', node: 'c', share: 0.4, holdS: 5, refillS: 5, dup: 0 }])
    setTraffic(w, 300)
    for (let i = 0; i < 30; i++) stepWorld(w)
    expect(draw(w)).toContain('50% of keys moved')
    // it stays at the share that moved while those keys are fetched again, rather than shrinking as they come back
    for (let i = 0; i < 360; i++) stepWorld(w)
    expect(draw(w)).toContain('50% of keys moved')
  })
  it('a cache spread by hash mod n shows numbered buckets, not a ring', () => {
    const t: Topology = {
      colX: [80, 300, 600],
      nodes: [
        { id: 'shop', kind: 'shoppers', col: 0, label: 'Shoppers', to: ['c'] },
        { id: 'c', kind: 'cache', col: 1, label: 'Cache', hitRate: 0.8, ring: { nodes: 4, scheme: 'mod' }, to: ['db'] },
        { id: 'db', kind: 'database', col: 2, label: 'DB', capacity: 3000, color: '#8b5cf6' },
      ],
    }
    const text = draw(run(t, 300, 10))
    expect(text).toContain('hash mod 4')
    expect(text).toEqual(expect.arrayContaining(['0', '1', '2', '3']))
    expect(text.some(s => s.startsWith('hash ring'))).toBe(false)
  })
})
