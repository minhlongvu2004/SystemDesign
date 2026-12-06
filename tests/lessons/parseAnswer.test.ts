import { describe, it, expect } from 'vitest'
import { parseAnswer } from '../../src/lessons/parseAnswer'

describe('parseAnswer', () => {
  it('reads numbers with thousands separators', () => expect(parseAnswer('3,000')).toBe(3000))
  it('reads money', () => expect(parseAnswer('$450')).toBe(450))
  it('ignores surrounding spaces', () => expect(parseAnswer(' 300 ')).toBe(300))
  it('ignores a trailing unit', () => expect(parseAnswer('3000 req/s')).toBe(3000))
  it('reads decimals', () => expect(parseAnswer('3.3')).toBe(3.3))
  it('returns null for an empty box', () => expect(parseAnswer('')).toBeNull())
  it('returns null for words', () => expect(parseAnswer('abc')).toBeNull())
  it('returns null for mixed junk', () => expect(parseAnswer('3x4')).toBeNull())
})
