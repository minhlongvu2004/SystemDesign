import { describe, it, expect } from 'vitest'
import { partMinutes, totalMinutes, minutesLeft } from '../../src/lessons/time'
import { LESSONS } from '../../src/lessons'
import { loadBalancing } from '../../src/lessons/load-balancing'
import { numbersIn, taskText } from './lesson-shape'

describe('lesson times', () => {
  it('reads "~3 min" strings as minutes', () => {
    expect(partMinutes(loadBalancing)).toEqual([1, 3, 4, 2, 3, 2])
    expect(totalMinutes(loadBalancing)).toBe(15)
  })
  it('counts only the parts not done', () => {
    expect(minutesLeft(loadBalancing, [true, true, false, false, false, false])).toBe(11)
    expect(minutesLeft(loadBalancing, undefined)).toBe(15)
    expect(minutesLeft(loadBalancing, [true, true, true, true, true, true])).toBe(0)
  })
  it('gives every lesson a positive time for every part', () => {
    for (const l of LESSONS) expect(partMinutes(l).every(m => m > 0), l.id).toBe(true)
  })
})

describe('briefing data', () => {
  it('finds numbers with commas and decimals', () => expect(numbersIn('$1,300/month at 2.5 s, 10×')).toEqual(['1300', '2.5', '10']))
  it.each(LESSONS.map(l => [l.id, l] as const))('%s: job numbers all appear in the build task', (_, l) => {
    const inTask = new Set(numbersIn(taskText(l)))
    for (const n of numbersIn(l.brief.job)) expect(inTask).toContain(n)
    expect([1, 2, 3]).toContain(l.difficulty)
  })
})
