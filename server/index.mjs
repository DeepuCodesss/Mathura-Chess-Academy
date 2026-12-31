import { createServer } from 'node:http'
import { readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { tournamentApi } from './tournament-api.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dist = path.join(root, 'dist')
const api = tournamentApi(root)
const mime = new Map([
  ['.html','text/html; charset=utf-8'],['.js','text/javascript; charset=utf-8'],['.mjs','text/javascript; charset=utf-8'],['.css','text/css; charset=utf-8'],
  ['.svg','image/svg+xml'],['.png','image/png'],['.jpg','image/jpeg'],['.jpeg','image/jpeg'],['.webp','image/webp'],['.ico','image/x-icon'],['.json','application/json; charset=utf-8'],['.txt','text/plain; charset=utf-8'],
])

function staticFile(req, res) {
  if (!['GET','HEAD'].includes(req.method || 'GET')) { res.statusCode=405; res.end('Method not allowed.'); return }
  const pathname = new URL(req.url || '/', 'http://localhost').pathname
  let requested
  try { requested = decodeURIComponent(pathname) } catch { res.statusCode=400; res.end('Invalid path.'); return }
  const relative = requested === '/' ? 'index.html' : requested.replace(/^\/+/, '')
  let target = path.resolve(dist, relative)
  if (!target.startsWith(`${dist}${path.sep}`) && target !== path.join(dist,'index.html')) { res.statusCode=403; res.end('Forbidden.'); return }
  try { if (!statSync(target).isFile()) throw new Error('not a file') }
  catch {
    if (requested.startsWith('/api/') || path.extname(requested)) { res.statusCode=404; res.end('Not found.'); return }
    target = path.join(dist,'index.html')
  }
  let bytes
  try { bytes = readFileSync(target) } catch { res.statusCode=404; res.end('Not found.'); return }
  res.statusCode=200
  res.setHeader('content-type',mime.get(path.extname(target).toLowerCase()) || 'application/octet-stream')
  res.setHeader('content-length',bytes.length)
  res.setHeader('x-content-type-options','nosniff')
  res.setHeader('referrer-policy','strict-origin-when-cross-origin')
  if (target.includes(`${path.sep}assets${path.sep}`) || target.includes(`${path.sep}academy${path.sep}optimized${path.sep}`)) res.setHeader('cache-control','public, max-age=31536000, immutable')
  else res.setHeader('cache-control','no-cache')
  res.end(req.method === 'HEAD' ? undefined : bytes)
}

const server = createServer((req,res) => api(req,res,() => staticFile(req,res)))
const port = Number(process.env.PORT || 8445)
const host = process.env.MATHURA_HOST || '127.0.0.1'
server.listen(port,host,() => process.stdout.write(`Mathura Chess Academy server listening on http://${host}:${port}\n`))
server.on('close',() => api.close())
for (const signal of ['SIGINT','SIGTERM']) process.on(signal,() => server.close(() => process.exit(0)))
