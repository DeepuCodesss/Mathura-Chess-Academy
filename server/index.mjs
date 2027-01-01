import { createServer } from 'node:http'
import { readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { tournamentApi } from './tournament-api.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dist = path.join(root, 'dist')
const api = tournamentApi(root)
const publicOrigin = (process.env.PUBLIC_SITE_URL || 'https://mathurachessacademy.onrender.com').replace(/\/$/, '')
const pageDescriptions = {
  '/': 'Chess classes for ages 4 to 19 at Mathura Chess Academy in Mahavidhya Colony. Regular coaching Monday to Thursday, weekend practice and free entry to internal academy tournaments for enrolled students.',
  '/classes': 'See the Mathura Chess Academy class schedule, monthly fee, weekend practice sessions and tournament benefit for enrolled students.',
  '/admissions': 'Learn about Mathura Chess Academy admissions, class times, fees, age range and how to contact the academy.',
  '/about': 'Learn about Mathura Chess Academy in Mathura, its coaching and its affiliation with Mathura Chess Association.',
  '/tournaments': 'Find Mathura Chess Academy tournaments, categories, entry details, player lists and results.',
  '/visit': 'Find Mathura Chess Academy at Radha Rani Guest House in Mahavidhya Colony, Mathura, and arrange a visit.',
  '/faq': 'Answers about Mathura Chess Academy classes, fees, age eligibility, location and tournaments.',
  '/coaches': 'Meet Mathura Chess Academy coaches and explore their chess credentials and tournament achievements.',
  '/practice': 'Try the Mathura Chess Academy two-rook checkmate in one practice puzzle.',
}
const escapeHtml = value => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
function setMeta(html, selector, content) {
  const escaped = escapeHtml(content)
  if (selector === 'title') return html.replace(/<title>[^<]*<\/title>/i, `<title>${escaped}</title>`)
  const [attribute, value] = selector.split('=')
  const pattern = new RegExp(`<meta\\s+[^>]*${attribute}=[\"']${value}[\"'][^>]*content=[\"'][^\"']*[\"'][^>]*>`, 'i')
  const alternate = new RegExp(`<meta\\s+[^>]*content=[\"'][^\"']*[\"'][^>]*${attribute}=[\"']${value}[\"'][^>]*>`, 'i')
  const tag = `<meta ${attribute}=${JSON.stringify(value)} content="${escaped}">`
  if (pattern.test(html)) return html.replace(pattern, tag)
  if (alternate.test(html)) return html.replace(alternate, tag)
  return html.replace('</head>', `  ${tag}\n</head>`)
}
function setCanonical(html, url) {
  const tag = `<link rel="canonical" href="${escapeHtml(url)}">`
  return /<link\s+[^>]*rel=[\"']canonical[\"']/i.test(html) ? html.replace(/<link\s+[^>]*rel=[\"']canonical[\"'][^>]*>/i, tag) : html.replace('</head>', `  ${tag}\n</head>`)
}
async function pageHtml(bytes, pathname) {
  let html = bytes.toString('utf8')
  const titleMap = { '/': 'Chess classes in Mathura', '/classes': 'Classes & fees', '/admissions': 'Admissions', '/about': 'About the academy', '/tournaments': 'Tournaments', '/visit': 'Visit us in Mathura', '/faq': 'Parent FAQs', '/coaches': 'Your coaches', '/practice': 'Chess practice puzzle' }
  let title = titleMap[pathname] || 'Mathura Chess Academy'
  let description = pageDescriptions[pathname] || 'Mathura Chess Academy in Mathura, Uttar Pradesh.'
  let image = `${publicOrigin}/academy/optimized/Mathura-Sunset-Hero-1280.webp`
  let robots = 'index, follow'
  if (pathname.startsWith('/tournaments/')) {
    const slug = pathname.slice('/tournaments/'.length).split('/')[0]
    try {
      const port = server.address()?.port
      const response = await fetch(`http://127.0.0.1:${port}/api/events/${encodeURIComponent(slug)}`, { signal: AbortSignal.timeout(2500) })
      if (response.ok) {
        const { event } = await response.json()
        title = `${event.name} - ${new Intl.DateTimeFormat('en-IN', { dateStyle: 'full', timeZone: 'Asia/Kolkata' }).format(new Date(event.starts))} | Mathura Chess Academy`
        description = `${event.name} in Mathura on ${new Intl.DateTimeFormat('en-IN', { dateStyle: 'full', timeZone: 'Asia/Kolkata' }).format(new Date(event.starts))}. Reporting time ${new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' }).format(new Date(event.starts))} IST. Entry fee INR ${event.fee} per player.`
        if (event.bannerUrl?.startsWith('/')) image = `${publicOrigin}${event.bannerUrl}`
      }
    } catch { description = 'Tournament details are loading at Mathura Chess Academy.' }
  }
  if (pathname === '/organiser' || pathname.startsWith('/registration-status/')) robots = 'noindex, nofollow'
  html = setMeta(html, 'title', title)
  html = setMeta(html, 'name=description', description)
  html = setMeta(html, 'property=og:title', title)
  html = setMeta(html, 'property=og:description', description)
  html = setMeta(html, 'property=og:image', image)
  html = setMeta(html, 'name=twitter:image', image)
  html = setMeta(html, 'name=robots', robots)
  html = setCanonical(html, `${publicOrigin}${pathname}`)
  return Buffer.from(html, 'utf8')
}

const mime = new Map([
  ['.html','text/html; charset=utf-8'],['.js','text/javascript; charset=utf-8'],['.mjs','text/javascript; charset=utf-8'],['.css','text/css; charset=utf-8'],
  ['.svg','image/svg+xml'],['.png','image/png'],['.jpg','image/jpeg'],['.jpeg','image/jpeg'],['.webp','image/webp'],['.ico','image/x-icon'],['.json','application/json; charset=utf-8'],['.txt','text/plain; charset=utf-8'],
])

async function staticFile(req, res) {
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
  if (target === path.join(dist, 'index.html')) bytes = await pageHtml(bytes, requested)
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
