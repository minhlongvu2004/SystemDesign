import { describe, it, expect } from 'vitest'
import { drawWorld } from '../../src/render/drawWorld'
import { drawChart } from '../../src/render/drawChart'
import { createWorld, stepWorld, setTraffic } from '../../src/sim/world'
import { balanced, server } from '../sim/helpers'

function ctx2d() {
  const c = document.createElement('canvas')
  return c.getContext('2d')!
}
function texts(ctx: CanvasRenderingContext2D): string[] {
  // vitest-canvas-mock records every call
  return (ctx as unknown as { __getEvents(): { type: string; props: { text?: string } }[] })
    .__getEvents().filter(e => e.type === 'fillText').map(e => e.props.text ?? '')
}

describe('drawWorld', () => {
  const world = () => {
    const w = createWorld(balanced('rr', server('a', 1000, 'Server A'), server('b', 1000, 'Server B'), server('c', 1000, 'Server C'), server('d', 1000, 'Server D')), 1)
    setTraffic(w, 3000)
    for (let i = 0; i < 180; i++) stepWorld(w)
    return w
  }
  it('draws a running world without throwing', () => {
    expect(() => drawWorld(ctx2d(), world(), { mood: 0, reducedMotion: false })).not.toThrow()
  })
  it('labels the shoppers, the servers and the mood', () => {
    const ctx = ctx2d()
    drawWorld(ctx, world(), { mood: 2, reducedMotion: true })
    const t = texts(ctx)
    expect(t).toContain('Shoppers')
    expect(t).toContain('Server A')
    expect(t).toContain('angry!')
  })
})

describe('drawChart', () => {
  it('draws samples and boundaries without throwing', () => {
    const samples = Array.from({ length: 50 }, (_, i) => ({ traffic: i * 60, served: i * 50, dropped: i * 10 }))
    expect(() => drawChart(ctx2d(), samples, [0, 25], 760, 120)).not.toThrow()
  })
})
