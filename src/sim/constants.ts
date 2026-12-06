/** Canvas size the simulation is laid out on. */
export const W = 760
export const H = 420
/** Fixed simulation step: grading never depends on frame rate. */
export const STEP = 1 / 60
/** One dot on screen stands for this many requests per second. */
export const REQ_PER_DOT = 50
/** A request waiting longer than this in a queue is dropped (queue limit is time-based). */
export const TIMEOUT_S = 0.5
/** Fixed network time added to every reply. */
export const NET_MS = 40
/** Time a cache takes to look up an answer. */
export const CACHE_S = 0.002
/** How long a balancer takes to notice a dead server. */
export const HEALTH_DETECT_S = 1.6
/** Live stats look back this far. */
export const STATS_WINDOW_S = 1
/** Request travel: distance / speed, clamped to [min, max] seconds. */
export const DOT_SPEED = 600
export const DOT_MIN_S = 0.3
export const DOT_MAX_S = 0.6
