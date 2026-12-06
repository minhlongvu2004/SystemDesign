import { describe, it, expect } from 'vitest'
import { layout } from '../../src/sim/layout'
import { direct, server } from './helpers'

describe('layout', () => {
  it('puts a single server at the column x, vertically centred', () => {
    expect(layout(direct(server('a', 1000))).a).toEqual({ x: 620, y: 210 })
  })
  it('stacks three servers 92px apart around the centre', () => {
    const p = layout(direct(server('a', 1000), server('b', 1000), server('c', 1000)))
    expect([p.a.y, p.b.y, p.c.y]).toEqual([118, 210, 302])
  })
  it('squeezes six servers to a 68px gap', () => {
    const ids = ['a', 'b', 'c', 'd', 'e', 'f']
    const p = layout(direct(...ids.map(i => server(i, 1000))))
    expect(p.b.y - p.a.y).toBeCloseTo(68)
  })
})
