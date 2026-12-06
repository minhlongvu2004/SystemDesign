import { firstServer } from './first-server'
import { loadBalancing } from './load-balancing'
import type { Lesson } from './types'

/** Every playable lesson. Adding a lesson file here puts it on the home page. */
export const LESSONS: Lesson[] = [firstServer, loadBalancing].sort((a, b) => a.order - b.order)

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
      { order: 2, title: 'One server isn’t enough' },
      { order: 4, title: 'Caching' },
      { order: 5, title: 'Rate limiting' },
      { order: 6, title: 'When a server dies' },
    ],
  },
]
