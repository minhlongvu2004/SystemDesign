import type { CaseResult, TrafficCase } from '../../sim/runner'

interface Props {
  cases: TrafficCase[]
  results: CaseResult[]
  /** index of the case running now, or null */
  running: number | null
  hidden: boolean
  /** also show each case's average reply time */
  showMs?: boolean
  /** also show the reply time the fastest 95% beat */
  showP95?: boolean
}

/** One row per test case: ✓ passed, ✗ failed, ▶ running, 🔒 hidden and not run yet. */
export function CaseList({ cases, results, running, hidden, showMs, showP95 }: Props) {
  return (
    <div className="cases">
      {cases.map((c, i) => {
        const r = results[i]
        let cls = '', st = '○', label = `${c.name} · ${c.desc}`
        if (r) { cls = r.pass ? 'pass' : 'fail'; st = r.pass ? '✓' : '✗' }
        else if (i === running) { cls = 'run'; st = '▶' }
        else if (hidden) { cls = 'locked'; st = '🔒'; label = `Hidden case ${i + 1}` }
        const status = r ? (r.pass ? 'passed' : 'failed') : i === running ? 'running' : 'not run yet'
        return (
          <div key={i} className={`case ${cls}`}>
            <span className="st" aria-hidden="true">{st}</span>
            <span>{label}</span>
            <span className="pct">{r ? `${(r.failPct * 100).toFixed(1)}% failed${showMs && r.ms != null ? ` · ${Math.round(r.ms)} ms` : ''}${showP95 && r.p95 != null ? ` · p95 ${Math.round(r.p95)} ms` : ''}${r.lost ? ` · ${r.lost.toLocaleString('en-US')} lost after confirming` : ''}${r.dup ? ` · ${r.dup.toLocaleString('en-US')} done twice` : ''}${r.writeFailPct != null ? ` · checkouts ${(r.writeFailPct * 100).toFixed(1)}% failed` : ''}` : ''}</span>
            <span className="sr-only">{status}</span>
          </div>
        )
      })}
    </div>
  )
}
