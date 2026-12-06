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
