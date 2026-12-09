import { expect } from 'vitest'
import { createElement, Fragment } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { sanitizeDesign, designCost } from '../../src/lessons/designs'
import { createShownWorld, setTraffic, stepWorld, liveStats } from '../../src/sim/world'
import type { Lesson } from '../../src/lessons/types'

/** The numbers in a piece of text, commas dropped: "$1,300/month at 2.5 s" → ["1300", "2.5"]. */
export function numbersIn(text: string): string[] {
  return (text.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map(n => n.replace(/,/g, ''))
}

/** The build task as plain text. */
export function taskText(L: Lesson): string {
  return renderToStaticMarkup(createElement(Fragment, null, L.build.task)).replace(/<[^>]*>/g, '').replace(/&amp;/g, '&')
}

/** Checks every lesson file must pass, whatever its topic. */
export function checkLessonShape(L: Lesson): void {
  expect(L.times).toHaveLength(6)
  expect([1, 2, 3]).toContain(L.difficulty)
  // the briefing's job line may only quote numbers the build task really uses
  expect(L.brief.job.length).toBeGreaterThan(20)
  const inTask = new Set(numbersIn(taskText(L)))
  for (const n of numbersIn(L.brief.job)) expect(inTask, `job number ${n} is not in the ${L.id} build task`).toContain(n)
  expect(L.learn.length).toBeGreaterThanOrEqual(3)
  expect(L.quiz.length).toBeGreaterThanOrEqual(3)
  for (const q of L.quiz) expect(q.options.filter(o => o.correct)).toHaveLength(1)
  expect(sanitizeDesign(L, L.build.start)).toEqual(L.build.start)
  expect(designCost(L.build.parts, L.math.plan)).toBeLessThanOrEqual(L.build.budget)
  for (const r of L.math.rows) expect(r.accept(r.answer)).toBe(true)
  // the problem's slider can reach a breaking point
  const w = createShownWorld(L.problem.topology, 1, L.problem.events)
  setTraffic(w, L.problem.slider.max)
  let worst = 0, dup = 0
  for (let i = 0; i < 60 * 8; i++) { stepWorld(w); if (i > 120) worst = Math.max(worst, liveStats(w).dropPct); dup = liveStats(w).dup ?? 0 }
  if (L.problem.breakAt.onDup) expect(dup).toBeGreaterThan(0)
  else expect(worst).toBeGreaterThan(L.problem.breakAt.failPct)
}
