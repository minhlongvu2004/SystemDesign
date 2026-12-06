import { firstServer } from './first-server'
import { scalingUp } from './scaling-up'
import { loadBalancing } from './load-balancing'
import { caching } from './caching'
import { rateLimiting } from './rate-limiting'
import type { Lesson } from './types'

/** Every playable lesson. Adding a lesson file here puts it on the home page. */
export const LESSONS: Lesson[] = [firstServer, scalingUp, loadBalancing, caching, rateLimiting].sort((a, b) => a.order - b.order)

export interface Section {
  id: string
  title: string
  /** lessons not built yet, shown as "Coming soon" */
  planned: { order: number; title: string }[]
}

export const SECTIONS: Section[] = [
  {
    id: 'scaling-basics',
    title: 'Scaling basics',
    planned: [
      { order: 6, title: 'When a server dies' },
    ],
  },
]
