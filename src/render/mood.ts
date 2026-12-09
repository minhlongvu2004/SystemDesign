import type { LiveStats } from '../sim/types'

/** 0 happy, 1 waiting, 2 angry */
export type Mood = 0 | 1 | 2

/** `tail`: the lesson grades the slowest 5%, so a slow p95 upsets shoppers even when the average looks fine. */
export function moodTarget(s: LiveStats, tail = false): Mood {
  if (s.dropPct > 0.05 || s.dupRecent) return 2
  if (s.dropPct > 0.005 || (s.ms ?? 0) > 200 || (tail && (s.p95 ?? 0) > 300)) return 1
  return 0
}

/** Mood worsens after the target holds 0.4 s and recovers after 1.2 s, so it never flickers. */
export function createMoodTracker(): { update(target: Mood, dt: number): Mood } {
  let mood: Mood = 0
  let hold = 0
  return {
    update(target, dt) {
      if (target === mood) {
        hold = 0
        return mood
      }
      hold += dt
      if (hold > (target > mood ? 0.4 : 1.2) - 1e-9) {
        mood = target
        hold = 0
      }
      return mood
    },
  }
}
