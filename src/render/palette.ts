/** Every colour the simulation drawing uses (friendly-icons style, light only). */
export const SERVER_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#f97316', '#0ea5e9']

export const CANVAS_BG = '#ffffff'
export const GRID_DOT = '#e2e8f0'
export const LINK = '#d3dbe7'
export const LINK_BAD = '#fecaca'
export const DROP_DOT = '#ef4444'
export const FAINT_TEXT = '#64748b'
export const BANNER_TEXT = '#00768e'
export const HEADING_TEXT = '#1a2638'

export const MOODS = [
  { word: 'happy', c: '#2563eb', fill: '#eef4ff', stroke: '#c7d7fb', text: '#1e40af' },
  { word: 'waiting…', c: '#d97706', fill: '#fff8e6', stroke: '#fcd58a', text: '#92400e' },
  { word: 'angry!', c: '#dc2626', fill: '#fff0f0', stroke: '#fca5a5', text: '#b91c1c' },
] as const

export const CACHE = { fill: '#ecfeff', stroke: '#a5f3fc', icon: '#0e7490', text: '#155e75', sub: '#5f7189' }

export const BOT = { fill: '#f1f5f9', stroke: '#cbd5e1', icon: '#334155', text: '#334155', blocked: '#94a3b8' }
export const LIMITER = { fill: '#fff7ed', stroke: '#fed7aa', icon: '#c2410c', text: '#9a3412', sub: '#5f7189' }

export const QUEUE_CARD = { fill: '#f0fdf4', stroke: '#bbf7d0', icon: '#16a34a', text: '#14532d', sub: '#5f7189' }

export const BALANCER = { fill: '#f4efff', stroke: '#dccbff', icon: '#7c3aed', text: '#5b21b6', sub: '#5f7189' }

/** Server card colours per state. */
export const SERVER_STATE = {
  healthy: { fill: '#eafaf2', stroke: '#a7e3c4', icon: '#16a34a', text: '#14532d', bar: '#22c55e', track: '#d5f2e2' },
  busy: { fill: '#fff8e6', stroke: '#fcd58a', icon: '#d97706', text: '#78350f', bar: '#f59e0b', track: '#fdecc8' },
  hot: { fill: '#fff0f0', stroke: '#fca5a5', icon: '#dc2626', text: '#7f1d1d', bar: '#ef4444', track: '#fde0e0' },
  idle: { fill: '#f6f8fb', stroke: '#e2e8f0', icon: '#94a3b8', text: '#475569', bar: '#cbd5e1', track: '#e8edf3' },
  dead: { fill: '#f1f3f6', stroke: '#cbd5e1', icon: '#94a3b8', text: '#556477', bar: '#cbd5e1', track: '#e2e8f0' },
} as const

export const QUEUE = { empty: '#eef2f7', low: '#94a3b8', mid: '#f59e0b', high: '#ef4444' }

export const CHART = { bg: '#ffffff', grid: '#eef2f7', label: '#64748b', boundary: '#cfd9e6', traffic: '#94a3b8', served: '#10b981', dropped: 'rgba(239,68,68,.18)' }

/** Backdrops for zones and regions (see Topology.areas). */
export const AREA = {
  zoneA: { fill: '#eef5ff', stroke: '#bfd5fb', text: '#1d4ed8' },
  zoneB: { fill: '#ecfbf7', stroke: '#a3e8d6', text: '#0f766e' },
  zoneC: { fill: '#fff9ea', stroke: '#fbdf98', text: '#a16207' },
  city: { fill: 'rgba(248,250,252,0.6)', stroke: '#94a3b8', text: '#475569' },
  region: { fill: '#f6f3ff', stroke: '#d9ccfb', text: '#6d28d9' },
  overseas: { fill: '#fdf2fa', stroke: '#f5c2e3', text: '#a21caf' },
  dark: { fill: '#1e293b', stroke: '#0f172a', text: '#fbbf24' },
  ocean: '#93c5fd',
} as const
