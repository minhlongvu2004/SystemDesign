import { describe, it, expect } from 'vitest'
import { parseHash, lessonHash } from '../../src/app/route'
import { emptyProgress } from '../../src/progress/store'
import { loadBalancing } from '../../src/lessons/load-balancing'

const lessons = [loadBalancing]

describe('routes', () => {
  it('opens home for an empty hash', () => expect(parseHash('', lessons, emptyProgress())).toEqual({ page: 'home' }))
  it('opens a lesson tab', () => expect(parseHash('#/lesson/load-balancing/2', lessons, emptyProgress())).toEqual({ page: 'lesson', id: 'load-balancing', stage: 2 }))
  it('opens a lesson at its first tab', () => expect(parseHash('#/lesson/load-balancing', lessons, emptyProgress())).toEqual({ page: 'lesson', id: 'load-balancing', stage: 0 }))
  it('sends an unknown lesson home with a note', () =>
    expect(parseHash('#/lesson/nope', lessons, emptyProgress())).toEqual({ page: 'home', note: 'That lesson doesn’t exist yet.' }))
  it('sends a locked lesson home with a note', () => {
    const locked = [{ ...loadBalancing, id: 'a', order: 1 }, { ...loadBalancing, id: 'b', order: 2 }]
    expect(parseHash('#/lesson/b', locked, emptyProgress())).toEqual({ page: 'home', note: 'Finish the lessons before it to unlock this one.' })
  })
  it('falls back to the first tab for a bad tab number', () =>
    expect(parseHash('#/lesson/load-balancing/9', lessons, emptyProgress())).toEqual({ page: 'lesson', id: 'load-balancing', stage: 0 }))
  it('builds lesson hashes', () => expect(lessonHash('load-balancing', 3)).toBe('#/lesson/load-balancing/3'))
})
