import { describe, it, expect } from 'vitest'
import { designCost, canAdd, sameDesign } from '../../src/lessons/designs'
import { loadBalancing } from '../../src/lessons/load-balancing'

const parts = loadBalancing.build.parts

describe('designs', () => {
  it('prices 4 small servers + a load balancer at $450', () => {
    expect(designCost(parts, { small: 4, big: 0, lb: true, rule: 'rr' })).toBe(450)
  })
  it('prices 1 small + 1 big + a load balancer at $450', () => {
    expect(designCost(parts, { small: 1, big: 1, lb: true, rule: 'rr' })).toBe(450)
  })
  it('does not charge for the balancing rule', () => {
    expect(designCost(parts, { small: 1, big: 0, lb: true, rule: 'least' })).toBe(150)
  })
  it('refuses a 7th server across small and big', () => {
    expect(canAdd(loadBalancing, { small: 4, big: 2, lb: false, rule: 'rr' }, 'small')).toBe(false)
    expect(canAdd(loadBalancing, { small: 4, big: 1, lb: false, rule: 'rr' }, 'big')).toBe(true)
  })
  it('compares designs on the given keys only', () => {
    expect(sameDesign({ small: 4, big: 0, lb: true, rule: 'least' }, { small: 4, big: 0, lb: true }, ['small', 'big', 'lb'])).toBe(true)
  })
})
