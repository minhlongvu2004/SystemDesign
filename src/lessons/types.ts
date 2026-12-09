import type { ReactNode } from 'react'
import type { CaseEvent, Topology } from '../sim/types'
import type { CaseResult, TrafficCase } from '../sim/runner'

export type Design = Record<string, number | boolean | string>

interface PartBase {
  id: string
  label: string
}
export type PartDef =
  | (PartBase & { type: 'count'; icon: string; spec: string; price: number; max: number })
  | (PartBase & { type: 'toggle'; icon: string; spec: string; price: number })
  | (PartBase & { type: 'choice'; options: { value: string; label: string }[]; showIf?: (d: Design) => boolean })

export interface LearnStep {
  title: string
  text: ReactNode
  topology: Topology
  traffic: number
  events?: CaseEvent[]
  replayLabel?: string
}

export interface WorksheetRow {
  id: string
  label: string
  formula: string
  unit: string
  answer: number
  accept(v: number): boolean
  hint(v: number): ReactNode
  note?: ReactNode
}

export interface QuizQuestion {
  tag: string
  q: ReactNode
  options: { text: ReactNode; correct?: true; why: ReactNode }[]
}

export interface Lesson {
  id: string
  section: string
  order: number
  kicker: string
  title: string
  lede: string
  command: string
  /** rough time per part, one per tab */
  times: string[]
  /** 1 Easy, 2 Moderate, 3 Hard: sets the map's kicker and how much altitude the waypoint climbs */
  difficulty: 1 | 2 | 3
  /** what the home page's briefing says about the lesson before it's opened */
  brief: {
    /** one line with the build challenge's real numbers; a test checks each number appears in build.task */
    job: string
  }
  problem: {
    text: ReactNode
    brokenText: ReactNode
    topology: Topology
    slider: { min: number; max: number; step: number; start: number }
    /** broken once failures pass failPct (or, if given, the slowest 5% pass p95Ms) for forSeconds; with onDup, also as soon as anything is done twice */
    breakAt: { failPct: number; forSeconds: number; p95Ms?: number; onDup?: boolean }
    /** things that happen on their own while the learner watches, e.g. a crash */
    events?: CaseEvent[]
  }
  learn: LearnStep[]
  build: {
    task: ReactNode
    budget: number
    parts: PartDef[]
    start: Design
    group?: { parts: string[]; max: number }
    topology(d: Design): Topology
    isEmpty(d: Design): boolean
    describe(d: Design): string
    practice: { min: number; max: number; step: number; start: number; note: string }
    examples: TrafficCase[]
  }
  submit: {
    cases: TrafficCase[]
    maxFailPct: number
    /** if set, a case also fails when replies average slower than this (ms) */
    maxMs?: number
    /** if set, a case also fails when more requests than this were answered and then lost (a database died before copying them) */
    maxLost?: number
    /** if set, a case also fails when the slowest 5% of replies take longer than this (ms); the live panel then shows the p95 too */
    maxP95?: number
    /** if set, a case also fails when more writes than this were carried out twice (a retry of a request that had already gone through) */
    maxDup?: number
    /** if set, a case also fails when this share of writes (e.g. checkouts) failed, whatever happened to reads */
    maxWriteFailPct?: number
    seed: number
    hint(d: Design, failedAt: number, r: CaseResult): ReactNode
    /** a monthly cost only the run can show (e.g. servers billed by the minute); it counts against the budget with the design's price */
    bill?: { extra(d: Design, results: CaseResult[]): number; label: string }
    /** the cheapest design that passes; after a pass the learner is told what it costs (not what it is) */
    best?: Design
  }
  math: {
    intro: ReactNode
    scenario: ReactNode
    rows: WorksheetRow[]
    plan: Design
    planText: string
  }
  quiz: QuizQuestion[]
}
