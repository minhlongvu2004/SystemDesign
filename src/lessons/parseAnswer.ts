/** Read a worksheet answer typed the way people write numbers: "3,000", "$450", "3000 req/s". */
export function parseAnswer(raw: string): number | null {
  const s = raw.replace(/[$,\s]/g, '')
  const m = s.match(/^(-?(?:\d+(?:\.\d+)?|\.\d+))([a-z/%]*)$/i)
  if (!m) return null
  const v = Number(m[1])
  return Number.isFinite(v) ? v : null
}
