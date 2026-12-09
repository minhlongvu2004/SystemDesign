import { describe, it, expect } from 'vitest'
import { parseHash, lessonHash, mapHash } from '../../src/app/route'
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
  it('opens a section map', () =>
    expect(parseHash('#/map/scaling-basics', lessons, emptyProgress())).toEqual({ page: 'map', section: 'scaling-basics' }))
  it('opens a section map with a lesson selected', () =>
    expect(parseHash('#/map/scaling-basics/load-balancing', lessons, emptyProgress())).toEqual({ page: 'map', section: 'scaling-basics', lesson: 'load-balancing' }))
  it('lets a locked lesson be selected on the map', () => {
    const locked = [{ ...loadBalancing, id: 'a', order: 1 }, { ...loadBalancing, id: 'b', order: 2 }]
    expect(parseHash('#/map/scaling-basics/b', locked, emptyProgress())).toEqual({ page: 'map', section: 'scaling-basics', lesson: 'b' })
  })
  it('ignores a lesson from another section', () =>
    expect(parseHash('#/map/scaling-basics/nope', lessons, emptyProgress())).toEqual({ page: 'map', section: 'scaling-basics' }))
  it('sends an unknown section home with a note', () =>
    expect(parseHash('#/map/nowhere', lessons, emptyProgress())).toEqual({ page: 'home', note: 'That part of the map doesn’t exist yet.' }))
  it('builds map hashes', () => {
    expect(mapHash('scaling-basics')).toBe('#/map/scaling-basics')
    expect(mapHash('scaling-basics', 'caching')).toBe('#/map/scaling-basics/caching')
  })
  it('builds lesson hashes', () => expect(lessonHash('load-balancing', 3)).toBe('#/lesson/load-balancing/3'))
})
