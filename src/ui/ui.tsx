import type { CSSProperties, ReactNode } from 'react'

import { hue } from './hue'

export function Badge({ index, size }: { index: number; size?: 'sm' }) {
  return (
    <span className={`badge ${size ?? ''}`} style={{ background: hue(index) }} aria-hidden="true">
      {index + 1}
    </span>
  )
}

export function StatPill({ children }: { children: ReactNode }) {
  return <span className="pill">{children}</span>
}

export function ProgressBar({ value, color, label, className }: { value: number; color?: string; label?: string; className?: string }) {
  const pct = Math.max(0, Math.min(1, value)) * 100
  return (
    <span
      className={`bar ${className ?? ''}`}
      style={{ '--c': color ?? 'var(--accent)' } as CSSProperties}
      role={label ? 'progressbar' : undefined}
      aria-label={label}
      aria-valuenow={label ? Math.round(pct) : undefined}
      aria-valuemin={label ? 0 : undefined}
      aria-valuemax={label ? 100 : undefined}
      aria-hidden={label ? undefined : true}
    >
      <i style={{ width: `${pct}%` }} />
    </span>
  )
}

export function LockIcon({ size = 12 }: { size?: number }) {
  return (
    <svg className="lock" width={size} height={size} viewBox="0 0 12 12" aria-hidden="true">
      <path d="M3.5 5V3.6a2.5 2.5 0 0 1 5 0V5" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <rect x="2" y="5" width="8" height="6" rx="1.5" fill="currentColor" />
    </svg>
  )
}
