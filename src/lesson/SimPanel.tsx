import type { ReactNode } from 'react'
import type { SimController } from './useSimulation'

const fmt = (n: number) => Math.round(n).toLocaleString('en-US')

interface Props {
  sim: SimController
  label: string
  showChart: boolean
  /** when given, replaces the canvas (used by the quick check) */
  replacement?: ReactNode
  /** show the slowest-5% reply time (p95) as the main response figure */
  showP95?: boolean
}

export function SimPanel({ sim, label, showChart, replacement, showP95 }: Props) {
  const { stats } = sim
  const failCls = stats.dropPct > 0.02 ? 'bad' : stats.served ? 'ok' : ''
  return (
    <section className="stagebox" aria-label="Live simulation">
      <div className="phead">
        <span>LIVE SIMULATION</span>
        <span className="live">LIVE</span>
      </div>
      {replacement ? <div className="quiz">{replacement}</div> : null}
      <div className="canvas-box" style={{ display: replacement ? 'none' : undefined }}>
        <canvas ref={sim.canvasRef} width={760} height={420} role="img" aria-label={label} />
      </div>
      {!replacement && (
        <div className="metrics">
          <div className="m"><b>{fmt(sim.traffic)}</b><span>req/s in</span></div>
          <div className="m"><b>{fmt(stats.served)}</b><span>served/s</span></div>
          <div className={`m ${failCls}`}><b>{(stats.dropPct * 100).toFixed(0)}%</b><span>failed</span></div>
          {showP95 ? (
            <div className="m"><b>{stats.p95 == null ? '–' : fmt(stats.p95) + ' ms'}</b><span>p95 · avg {stats.ms == null ? '–' : fmt(stats.ms)} ms</span></div>
          ) : (
            <div className={`m ${stats.ms != null && stats.ms > 400 ? 'bad' : ''}`}><b>{stats.ms == null ? '–' : fmt(stats.ms) + ' ms'}</b><span>response</span></div>
          )}
        </div>
      )}
      <div className="chartWrap" style={{ display: showChart && !replacement ? 'block' : 'none' }}>
        <canvas ref={sim.chartRef} width={760} height={120} aria-label="Traffic chart: incoming, served and dropped requests per second" role="img" />
        <div className="legend">
          <span><i style={{ background: 'var(--sfaint)' }} />incoming</span>
          <span><i style={{ background: 'var(--sok)' }} />served</span>
          <span><i style={{ background: 'var(--shot)' }} />dropped</span>
          <span><i style={{ background: 'var(--sline3)' }} />case boundary</span>
        </div>
      </div>
    </section>
  )
}
