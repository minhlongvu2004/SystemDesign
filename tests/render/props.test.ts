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
})
