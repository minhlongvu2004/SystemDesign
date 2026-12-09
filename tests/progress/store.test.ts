import { describe, it, expect } from 'vitest'
import { loadProgress, saveProgress, isUnlocked, emptyProgress, STORAGE_KEY } from '../../src/progress/store'
import { loadBalancing } from '../../src/lessons/load-balancing'
import { FakeStorage } from '../fakeStorage'

const first = { ...loadBalancing, id: 'first', order: 1 }
const second = { ...loadBalancing, id: 'second', order: 2 }

describe('progress store', () => {
  it('saves and loads progress', () => {
    const s = new FakeStorage()
    const p = { version: 1 as const, lessons: { first: { parts: [true, false, false, false, false, false], accepted: true } } }
    saveProgress(p, s)
    expect(loadProgress(s)).toEqual(p)
  })
  it('starts empty when the saved value is not JSON', () => {
    const s = new FakeStorage()
    s.setItem(STORAGE_KEY, '{not json')
    expect(loadProgress(s)).toEqual(emptyProgress())
  })
  it('starts empty when the saved value has another version', () => {
    const s = new FakeStorage()
    s.setItem(STORAGE_KEY, JSON.stringify({ version: 9, lessons: {} }))
    expect(loadProgress(s)).toEqual(emptyProgress())
  })
  it('starts empty when storage is blocked', () => {
    expect(loadProgress(new FakeStorage({ throwOnGet: true }))).toEqual(emptyProgress())
  })
  it('does not throw when storage is full', () => {
    expect(() => saveProgress(emptyProgress(), new FakeStorage({ throwOnSet: true }))).not.toThrow()
  })
  it('locks a lesson until every earlier one is accepted', () => {
    const p = emptyProgress()
    expect(isUnlocked('first', [first, second], p)).toBe(true)
    expect(isUnlocked('second', [first, second], p)).toBe(false)
    p.lessons.first = { parts: [false, false, false, false, false, false], accepted: true }
    expect(isUnlocked('second', [first, second], p)).toBe(true)
  })
})

describe('unlockAll review switch', () => {
  it('opens every lesson when the address has ?unlockAll', async () => {
    const { isUnlocked: unlocked, emptyProgress: empty } = await import('../../src/progress/store')
    const { LESSONS } = await import('../../src/lessons')
    const later = LESSONS[LESSONS.length - 1]
    expect(unlocked(later.id, LESSONS, empty())).toBe(false)
    history.replaceState(null, '', '/?unlockAll')
    try {
      expect(unlocked(later.id, LESSONS, empty())).toBe(true)
    } finally {
      history.replaceState(null, '', '/')
    }
  })
})

describe('current lesson', () => {
  it('is the first lesson not yet accepted', async () => {
    const { currentLesson, emptyProgress: empty } = await import('../../src/progress/store')
    const { LESSONS } = await import('../../src/lessons')
    expect(currentLesson(LESSONS, empty())?.id).toBe(LESSONS[0].id)
    const p = empty()
    p.lessons[LESSONS[0].id] = { parts: [true, true, true, true, true, true], accepted: true }
    p.lessons[LESSONS[1].id] = { parts: [true, false, false, false, false, false], accepted: true }
    expect(currentLesson(LESSONS, p)?.id).toBe(LESSONS[2].id)
  })
  it('is undefined once every lesson is accepted', async () => {
    const { currentLesson, emptyProgress: empty } = await import('../../src/progress/store')
    const { LESSONS } = await import('../../src/lessons')
    const p = empty()
    for (const l of LESSONS) p.lessons[l.id] = { parts: [true, true, true, true, true, true], accepted: true }
    expect(currentLesson(LESSONS, p)).toBeUndefined()
  })
})
