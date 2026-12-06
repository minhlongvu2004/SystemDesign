import type { BlockBehavior } from './index'

/** Shoppers only send requests (spawning lives in world.ts); replies arriving back are visual. */
export const shoppers: BlockBehavior = {
  create: () => ({ kind: 'shoppers' }),
  receive: () => {},
}
