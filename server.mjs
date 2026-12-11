// Serves the built site and stores the owner's notes in Postgres. The site must keep working if the database doesn't.
import { createHash, timingSafeEqual } from 'node:crypto'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.woff2': 'font/woff2',
}
const MAX_BODY = 200_000
const digest = s => createHash('sha256').update(s).digest()

async function readBody(req) {
  const chunks = []
  let size = 0
  for await (const c of req) {
    size += c.length
    if (size > MAX_BODY) throw new RangeError('too big')
    chunks.push(c)
  }
  return Buffer.concat(chunks).toString('utf8')
}

/** store: { all(): Promise<Record<string,string>>, put(section, text): Promise<void> } or null without a database. */
export function createApp({ store, token, dist }) {
  const root = resolve(dist)
  const json = (res, status, body) => {
    res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' })
    res.end(JSON.stringify(body))
  }

  async function api(req, res, path) {
    if (!token || !store) return json(res, 503, { error: 'notes storage is not set up' })
    if (!timingSafeEqual(digest(req.headers.authorization ?? ''), digest(`Bearer ${token}`))) return json(res, 401, { error: 'wrong password' })
    if (path === '/api/notes' && req.method === 'GET') return json(res, 200, { notes: await store.all() })
    const section = path.match(/^\/api\/notes\/([a-z0-9-]{1,64})$/)?.[1]
    if (!section || req.method !== 'PUT') return json(res, 404, { error: 'not found' })
    let text
    try {
      text = JSON.parse(await readBody(req)).text
    } catch (e) {
      return json(res, e instanceof RangeError ? 413 : 400, { error: 'bad request' })
    }
    if (typeof text !== 'string') return json(res, 400, { error: 'bad request' })
    await store.put(section, text)
    return json(res, 200, { ok: true })
  }

  async function file(req, res, path) {
    const full = resolve(join(root, path === '/' ? 'index.html' : path))
    let body
    try {
      if (!full.startsWith(root + sep)) throw new Error('outside')
      body = await readFile(full)
    } catch {
      res.writeHead(404, { 'content-type': 'text/plain' })
      return res.end('Not found')
    }
    const type = TYPES[extname(full)] ?? 'application/octet-stream'
    const headers = { 'content-type': type, 'cache-control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache' }
    if (/^text|svg/.test(type) && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '')) {
      body = gzipSync(body)
      headers['content-encoding'] = 'gzip'
      headers.vary = 'accept-encoding'
    }
    res.writeHead(200, headers)
    res.end(req.method === 'HEAD' ? undefined : body)
  }

  return createServer(async (req, res) => {
    try {
      const path = decodeURIComponent(new URL(req.url, 'http://x').pathname)
      await (path.startsWith('/api/') ? api(req, res, path) : file(req, res, path))
    } catch (e) {
      console.error(e.message)
      if (!res.headersSent) json(res, 503, { error: 'unavailable' })
      else res.end()
    }
  })
}

export async function pgStore(url) {
  const { default: pg } = await import('pg')
  const pool = new pg.Pool({ connectionString: url, connectionTimeoutMillis: 5000 })
  pool.on('error', e => console.error('database:', e.message))
  let ready
  // created on first use, and tried again if the database wasn't reachable yet
  const table = () =>
    (ready ??= pool
      .query('create table if not exists notes (section text primary key, body text not null, updated_at timestamptz not null default now())')
      .catch(e => { ready = undefined; throw e }))
  return {
    async all() {
      await table()
      const { rows } = await pool.query('select section, body from notes')
      return Object.fromEntries(rows.map(r => [r.section, r.body]))
    },
    async put(section, text) {
      await table()
      await pool.query(
        'insert into notes (section, body) values ($1, $2) on conflict (section) do update set body = excluded.body, updated_at = now()',
        [section, text],
      )
    },
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const url = process.env.DATABASE_URL
  const port = Number(process.env.PORT) || 8080
  createApp({ store: url ? await pgStore(url) : null, token: process.env.NOTES_TOKEN, dist: fileURLToPath(new URL('./dist', import.meta.url)) })
    .listen(port, () => console.log(`listening on ${port}, database ${url ? 'configured' : 'missing'}`))
}
