// @vitest-environment node
import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createApp } from '../server.mjs'

const notes = {}
const store = { all: async () => notes, put: async (s, t) => { notes[s] = t } }
const auth = { authorization: 'Bearer secret' }
let server, base, dir

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'sdl-'))
  mkdirSync(join(dir, 'dist'))
  writeFileSync(join(dir, 'dist', 'index.html'), '<title>site</title>')
  writeFileSync(join(dir, 'private.txt'), 'no')
  server = createApp({ store, token: 'secret', dist: join(dir, 'dist') })
  await new Promise(r => server.listen(0, r))
  base = `http://localhost:${server.address().port}`
})
afterAll(() => { server.close(); rmSync(dir, { recursive: true, force: true }) })

describe('server', () => {
  it('serves the site and nothing outside it', async () => {
    const home = await fetch(`${base}/`)
    expect(home.headers.get('content-type')).toContain('text/html')
    expect(await home.text()).toContain('site')
    expect((await fetch(`${base}/assets/missing.js`)).status).toBe(404)
    expect((await fetch(`${base}/..%2fprivate.txt`)).status).toBe(404)
  })

  it('refuses notes without the password', async () => {
    expect((await fetch(`${base}/api/notes`)).status).toBe(401)
    const put = await fetch(`${base}/api/notes/reliability`, { method: 'PUT', headers: { authorization: 'Bearer nope' }, body: '{"text":"x"}' })
    expect(put.status).toBe(401)
    expect(notes).toEqual({})
  })

  it('saves a note and reads it back', async () => {
    const put = await fetch(`${base}/api/notes/reliability`, { method: 'PUT', headers: auth, body: JSON.stringify({ text: 'good' }) })
    expect(put.status).toBe(200)
    const got = await fetch(`${base}/api/notes`, { headers: auth })
    expect(got.headers.get('cache-control')).toBe('no-store')
    expect(await got.json()).toEqual({ notes: { reliability: 'good' } })
  })

  it('rejects a malformed save', async () => {
    expect((await fetch(`${base}/api/notes/reliability`, { method: 'PUT', headers: auth, body: 'nope' })).status).toBe(400)
  })

  it('keeps serving the site without a database', async () => {
    const bare = createApp({ store: null, token: 'secret', dist: join(dir, 'dist') })
    await new Promise(r => bare.listen(0, r))
    const url = `http://localhost:${bare.address().port}`
    expect((await fetch(`${url}/`)).status).toBe(200)
    expect((await fetch(`${url}/api/notes`, { headers: auth })).status).toBe(503)
    bare.close()
  })
})
