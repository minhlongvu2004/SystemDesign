import type { BlockBehavior } from './index'

/** Temporary stub (Task 2). Replaced in Task 4. */
export const balancer: BlockBehavior = {
  create: () => ({ kind: 'balancer', rr: 0 }),
  receive: () => {},
}
