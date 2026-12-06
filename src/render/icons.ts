/** Small canvas drawing helpers and the line icons. */
type Ctx = CanvasRenderingContext2D

export function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, fill?: string, stroke?: string, lw = 1.2): void {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
  if (fill) { ctx.fillStyle = fill; ctx.fill() }
  if (stroke) { ctx.lineWidth = lw; ctx.strokeStyle = stroke; ctx.stroke() }
}

export function text(ctx: Ctx, t: string, x: number, y: number, font: string, color: string, align: CanvasTextAlign = 'center'): void {
  ctx.font = font
  ctx.fillStyle = color
  ctx.textAlign = align
  ctx.textBaseline = 'middle'
  ctx.fillText(t, x, y)
}

export function line(ctx: Ctx, color: string, width: number, path: () => void): void {
  ctx.beginPath()
  path()
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.stroke()
}

/** Server rack: a rounded box with two shelf lines. */
export function rackIcon(ctx: Ctx, x: number, y: number, color: string): void {
  roundRect(ctx, x, y - 14, 18, 28, 3, '#ffffff', color, 2)
  line(ctx, color, 2, () => { ctx.moveTo(x + 4, y - 5); ctx.lineTo(x + 14, y - 5); ctx.moveTo(x + 4, y + 4); ctx.lineTo(x + 14, y + 4) })
}

/** Database: a cylinder (three stacked discs). */
export function databaseIcon(ctx: Ctx, x: number, y: number, color: string): void {
  const cx = x + 9, rx = 9, ry = 3.5
  ctx.beginPath(); ctx.rect(x, y - 11, 18, 22); ctx.fillStyle = '#ffffff'; ctx.fill()
  line(ctx, color, 2, () => {
    ctx.ellipse(cx, y - 11, rx, ry, 0, 0, Math.PI * 2)
    ctx.moveTo(x, y - 11); ctx.lineTo(x, y + 11)
    ctx.moveTo(x + 18, y - 11); ctx.lineTo(x + 18, y + 11)
  })
  line(ctx, color, 2, () => { ctx.ellipse(cx, y, rx, ry, 0, 0, Math.PI) })
  line(ctx, color, 2, () => { ctx.ellipse(cx, y + 11, rx, ry, 0, 0, Math.PI) })
}

/** Bot: a square robot head with an antenna. */
export function botIcon(ctx: Ctx, cx: number, cy: number, color: string): void {
  roundRect(ctx, cx - 13, cy - 9, 26, 20, 4, '#ffffff', color, 2.2)
  line(ctx, color, 2.2, () => { ctx.moveTo(cx, cy - 9); ctx.lineTo(cx, cy - 15) })
  ctx.beginPath(); ctx.arc(cx, cy - 16, 2.4, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill()
  ctx.fillRect(cx - 7, cy - 2, 4, 4); ctx.fillRect(cx + 3, cy - 2, 4, 4)
  line(ctx, color, 2, () => { ctx.moveTo(cx - 5, cy + 6); ctx.lineTo(cx + 5, cy + 6) })
}

/** Rate limiter: a gate (a post with a barrier arm). */
export function limiterIcon(ctx: Ctx, cx: number, cy: number, color: string): void {
  line(ctx, color, 2.4, () => {
    ctx.moveTo(cx - 12, cy + 12); ctx.lineTo(cx - 12, cy - 10)
    ctx.moveTo(cx - 12, cy - 6); ctx.lineTo(cx + 14, cy - 6)
    ctx.moveTo(cx - 4, cy - 6); ctx.lineTo(cx - 4, cy - 2)
    ctx.moveTo(cx + 5, cy - 6); ctx.lineTo(cx + 5, cy - 2)
    ctx.moveTo(cx - 17, cy + 12); ctx.lineTo(cx - 7, cy + 12)
  })
}

/** Cache: a lightning bolt (fast answers). */
export function cacheIcon(ctx: Ctx, cx: number, cy: number, color: string): void {
  line(ctx, color, 2.4, () => {
    ctx.moveTo(cx + 3, cy - 12); ctx.lineTo(cx - 6, cy + 1); ctx.lineTo(cx + 1, cy + 1)
    ctx.lineTo(cx - 3, cy + 12); ctx.lineTo(cx + 6, cy - 2); ctx.lineTo(cx - 1, cy - 2); ctx.closePath()
  })
}

/** Load balancer: one line splitting into three arrows. */
export function balancerIcon(ctx: Ctx, cx: number, cy: number, color: string): void {
  const x = cx - 14, y = cy - 10
  line(ctx, color, 2.6, () => {
    ctx.moveTo(x, y); ctx.lineTo(x + 12, y); ctx.lineTo(x + 24, y - 10)
    ctx.moveTo(x + 12, y); ctx.lineTo(x + 24, y + 10)
    ctx.moveTo(x + 12, y); ctx.lineTo(x + 26, y)
    ctx.moveTo(x + 21, y - 13); ctx.lineTo(x + 25, y - 10); ctx.lineTo(x + 21, y - 7)
    ctx.moveTo(x + 21, y + 7); ctx.lineTo(x + 25, y + 10); ctx.lineTo(x + 21, y + 13)
  })
}

/** The shopper: an outline face drawn from a 40px design ("calm eyes" when happy). */
export function face(ctx: Ctx, cx: number, cy: number, mood: 0 | 1 | 2, color: string): void {
  const k = 1.1
  const P = (x: number, y: number): [number, number] => [cx + x * k, cy + y * k]
  ctx.beginPath(); ctx.arc(cx, cy, 20 * k, 0, Math.PI * 2); ctx.lineWidth = 2.4; ctx.strokeStyle = color; ctx.stroke()
  const dot = (x: number, y: number) => { const [px, py] = P(x, y); ctx.beginPath(); ctx.arc(px, py, 2.1, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill() }
  const M = (x: number, y: number) => ctx.moveTo(...P(x, y))
  const L = (x: number, y: number) => ctx.lineTo(...P(x, y))
  const Q = (x1: number, y1: number, x: number, y: number) => ctx.quadraticCurveTo(...P(x1, y1), ...P(x, y))
  const path = (fn: () => void) => line(ctx, color, 2.4, fn)
  if (mood === 0) {
    path(() => { M(-11, -3); Q(-7, -7, -3, -3); M(3, -3); Q(7, -7, 11, -3) })
    path(() => { M(-6, 5); Q(0, 9, 6, 5) })
  } else if (mood === 1) {
    dot(-7, -4); dot(7, -4)
    path(() => { M(-6, 7); L(6, 7) })
  } else {
    dot(-7, -3); dot(7, -3)
    path(() => { M(-12, -11); L(-4, -7); M(12, -11); L(4, -7) })
    path(() => { M(-7, 10); Q(0, 5, 7, 10) })
  }
}
