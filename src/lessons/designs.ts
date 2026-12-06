import type { Design, Lesson, PartDef } from './types'

export function designCost(parts: PartDef[], d: Design): number {
  let cost = 0
  for (const p of parts) {
    if (p.type === 'count') cost += Number(d[p.id] ?? 0) * p.price
    else if (p.type === 'toggle' && d[p.id] === true) cost += p.price
  }
  return cost
}

export function canAdd(lesson: Lesson, d: Design, partId: string): boolean {
  const part = lesson.build.parts.find(p => p.id === partId)
  if (!part || part.type !== 'count') return false
  if (Number(d[partId] ?? 0) >= part.max) return false
  const g = lesson.build.group
  if (g && g.parts.includes(partId)) {
    const total = g.parts.reduce((a, id) => a + Number(d[id] ?? 0), 0)
    if (total >= g.max) return false
  }
  return true
}

export function sameDesign(a: Design, b: Design, keys: string[]): boolean {
  return keys.every(k => a[k] === b[k])
}
