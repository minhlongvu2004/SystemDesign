import { CHART } from './palette'

export interface Sample {
  traffic: number
  served: number
  dropped: number
}

/** Rolling chart of incoming, served and dropped traffic, with case boundaries. */
export function drawChart(ctx: CanvasRenderingContext2D, samples: Sample[], boundaries: number[], width: number, height: number): void {
  ctx.clearRect(0, 0, width, height)
  ctx.fillStyle = CHART.bg
  ctx.fillRect(0, 0, width, height)
  if (samples.length < 2) return
  const maxY = 3500, n = Math.max(samples.length, 160)
  const X = (i: number) => 30 + ((width - 40) * i) / (n - 1)
  const Y = (v: number) => height - 16 - ((height - 26) * Math.min(v, maxY)) / maxY
  ctx.strokeStyle = CHART.grid; ctx.fillStyle = CHART.label; ctx.font = '10px Inter'; ctx.textAlign = 'right'; ctx.lineWidth = 1
  for (const v of [1000, 2000, 3000]) {
    ctx.beginPath(); ctx.moveTo(30, Y(v)); ctx.lineTo(width - 10, Y(v)); ctx.stroke()
    ctx.fillText(v / 1000 + 'k', 26, Y(v) + 3)
  }
  ctx.strokeStyle = CHART.boundary
  for (const b of boundaries) { ctx.beginPath(); ctx.moveTo(X(b), 6); ctx.lineTo(X(b), height - 16); ctx.stroke() }
  ctx.beginPath(); ctx.moveTo(X(0), Y(0))
  samples.forEach((s, i) => ctx.lineTo(X(i), Y(s.dropped)))
  ctx.lineTo(X(samples.length - 1), Y(0)); ctx.closePath(); ctx.fillStyle = CHART.dropped; ctx.fill()
  const plot = (key: keyof Sample, color: string, lw: number) => {
    ctx.beginPath()
    samples.forEach((s, i) => (i ? ctx.lineTo(X(i), Y(s[key])) : ctx.moveTo(X(i), Y(s[key]))))
    ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.stroke()
  }
  plot('traffic', CHART.traffic, 2)
  plot('served', CHART.served, 2.5)
}
