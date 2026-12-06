/** In-memory Storage; can be told to throw like a blocked or full browser store. */
export class FakeStorage implements Storage {
  data = new Map<string, string>()
  private opts: { throwOnGet?: boolean; throwOnSet?: boolean }
  constructor(opts: { throwOnGet?: boolean; throwOnSet?: boolean } = {}) { this.opts = opts }
  get length() { return this.data.size }
  clear() { this.data.clear() }
  key(i: number) { return [...this.data.keys()][i] ?? null }
  getItem(k: string) { if (this.opts.throwOnGet) throw new Error('blocked'); return this.data.get(k) ?? null }
  setItem(k: string, v: string) { if (this.opts.throwOnSet) throw new Error('QuotaExceededError'); this.data.set(k, v) }
  removeItem(k: string) { this.data.delete(k) }
}
