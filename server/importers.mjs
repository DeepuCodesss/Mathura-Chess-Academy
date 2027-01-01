import { lookup } from 'node:dns/promises'
import { isIP } from 'node:net'
import { setTimeout as delay } from 'node:timers/promises'
import { parse } from 'node-html-parser'
import * as XLSX from '@stackline/xlsx'

const cache = new Map()
let providerQueue = Promise.resolve()
let lastProviderRequest = 0
const MAX_HTML_BYTES = 4 * 1024 * 1024
const MAX_IMPORT_ROWS = 5000

function isPrivateAddress(address) {
  if (isIP(address) === 4) {
    const octets = address.split('.').map(Number)
    const [a, b] = octets
    return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || (a === 198 && (b === 18 || b === 19))
  }
  const normalized = address.toLowerCase().split('%')[0]
  return normalized === '::' || normalized === '::1' || normalized.startsWith('fc') || normalized.startsWith('fd') || /^fe[89ab]/.test(normalized) || normalized.startsWith('ff') || normalized.startsWith('2001:db8:') || /^::ffff:(10\.|127\.|169\.254\.|192\.168\.)/.test(normalized)
}

export function parseTournamentUrl(value) {
  let url
  try { url = new URL(String(value).trim()) } catch { throw new Error('Enter a full tournament URL.') }
  if (url.protocol !== 'https:') throw new Error('Tournament links must use HTTPS.')
  const host = url.hostname.toLowerCase()
  if (host === 'chess-results.com' || host.endsWith('.chess-results.com')) {
    const match = /(?:^|\/)tnr(\d+)\.aspx$/i.exec(url.pathname)
    if (!match) throw new Error('This Chess-Results link is not a supported tnrNNNNNN.aspx tournament URL.')
    return { provider: 'chess-results', providerId: match[1], sourceUrl: url.href, host }
  }
  if (host === 'www.chess.com' || host === 'chess.com') {
    const match = /^\/tournament\/([^/]+)\/?$/i.exec(url.pathname)
    if (!match || !/^-?[a-z0-9][a-z0-9_-]{2,140}$/i.test(match[1])) throw new Error('This Chess.com link is unsupported. Paste a published tournament URL shaped like chess.com/tournament/<id>.')
    return { provider: 'chess-com', providerId: decodeURIComponent(match[1]), sourceUrl: url.href, host }
  }
  throw new Error('Supported links are Chess-Results tournament pages and Chess.com published tournament pages.')
}

async function verifyPublicHost(hostname, allowed) {
  if (!allowed(hostname)) throw new Error('The provider host is not on the import allowlist.')
  const addresses = await lookup(hostname, { all: true, verbatim: true })
  if (!addresses.length || addresses.some(entry => isPrivateAddress(entry.address))) throw new Error('The provider resolved to a non-public network address.')
}

async function fetchBounded(urlString, allowedHost) {
  let url = new URL(urlString)
  const cached = cache.get(url.href)
  if (cached && Date.now() - cached.at < 60_000) return cached
  const previous = providerQueue
  let release
  providerQueue = new Promise(resolve => { release = resolve })
  await previous
  try {
    for (let hop = 0; hop <= 3; hop++) {
      if (url.protocol !== 'https:') throw new Error('The provider redirected to a non-HTTPS URL.')
      await verifyPublicHost(url.hostname, allowedHost)
      const pause = Math.max(0, 1100 - (Date.now() - lastProviderRequest))
      if (pause) await delay(pause)
      lastProviderRequest = Date.now()
      const controller = new AbortController()
      const timeout = setTimeout(() => controller.abort(), 12_000)
      let result
      try {
        result = await fetch(url.href, { redirect: 'manual', signal: controller.signal, headers: { accept: 'text/html,application/json;q=0.9,*/*;q=0.1', 'user-agent': 'MathuraChessAcademyTournamentImporter/1.0 (local organiser import)' } })
      } catch (error) {
        throw new Error(error?.name === 'AbortError' ? 'The provider request timed out. Existing imported data was kept.' : 'The provider could not be reached. Existing imported data was kept.')
      } finally { clearTimeout(timeout) }
      if ([301, 302, 303, 307, 308].includes(result.status)) {
        if (hop === 3) throw new Error('The provider redirected too many times.')
        const location = result.headers.get('location')
        if (!location) throw new Error('The provider returned an invalid redirect.')
        url = new URL(location, url)
        continue
      }
      if (!result.ok) throw new Error(`The provider returned HTTP ${result.status}. Existing imported data was kept.`)
      const declared = Number(result.headers.get('content-length') || 0)
      if (declared > MAX_HTML_BYTES) throw new Error('The provider response was larger than the 4 MB import limit.')
      const reader = result.body.getReader()
      const chunks = []
      let size = 0
      while (true) {
        const { value, done } = await reader.read()
        if (done) break
        size += value.byteLength
        if (size > MAX_HTML_BYTES) { await reader.cancel(); throw new Error('The provider response was larger than the 4 MB import limit.') }
        chunks.push(value)
      }
      const value = { body: Buffer.concat(chunks.map(chunk => Buffer.from(chunk))).toString('utf8'), contentType: result.headers.get('content-type') || '', at: Date.now() }
      cache.set(url.href, value)
      return value
    }
    throw new Error('The provider request could not be completed.')
  } finally {
    release()
  }
}

function text(element) { return (element?.text || '').replace(/\s+/g, ' ').trim() }
export function normalizeHeading(value) { return String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() }
function numeric(value) {
  const cleaned = String(value || '').replace(/[, ]/g, '')
  return /^\d+(?:\.\d+)?$/.test(cleaned) ? Number(cleaned) : null
}
function ratingKindFor(heading) {
  const value = normalizeHeading(heading)
  if (value.includes('rapid')) return 'rapid'
  if (value.includes('blitz')) return 'blitz'
  if (value.includes('standard') || value.includes('classical')) return 'standard'
  return 'source-reported'
}

function mapColumn(headers, names) {
  return headers.findIndex(header => names.some(name => normalizeHeading(header) === name || normalizeHeading(header).startsWith(`${name} `)))
}

export function extractChessResults(html, sourceUrl, groupName) {
  if (html.length > MAX_HTML_BYTES) throw new Error('The tournament page exceeds the import size limit.')
  const root = parse(html, { lowerCaseTagName: true, comment: false, blockTextElements: { script: false, style: false, pre: false } })
  const title = text(root.querySelector('h1')) || text(root.querySelector('title')) || ''
  const documentText = text(root.querySelector('body'))
  const found = {}
  const missing = []
  if (title) found.name = title
  const format = documentText.match(/(Swiss[- ]System|Round Robin|Knock[- ]out|Single Elimination)/i)?.[0]
  if (format) found.format = format
  const timeControl = documentText.match(/\b\d{1,3}\s*\+\s*\d{1,3}(?:\s*\+\s*\d{1,3})?\b/)?.[0]
  if (timeControl) found.timeControl = timeControl.replace(/\s/g, '')
  // Chess-Results sometimes renders this as "Number of rounds5" with no
  // whitespace or colon between the label and value.
  const rounds = documentText.match(/\b(?:number\s+of\s+)?rounds?\s*[:#-]?\s*(\d{1,2})\b/i)?.[1]
    || documentText.match(/\b(\d{1,2})\s+rounds?\b/i)?.[1]
  if (rounds) found.rounds = Number(rounds)

  const tables = root.querySelectorAll('table')
  const parsedTables = tables.map(table => table.querySelectorAll('tr').map(row => row.querySelectorAll('th,td').map(text)).filter(row => row.length))
  const roster = []
  const pairings = []
  let standingsAvailable = false
  for (const rows of parsedTables) {
    const headerIndex = rows.findIndex(row => (mapColumn(row, ['name', 'player']) >= 0 || (mapColumn(row, ['white', 'white player']) >= 0 && mapColumn(row, ['black', 'black player']) >= 0)) && row.length >= 3)
    if (headerIndex < 0) continue
    const headers = rows[headerIndex]
    const nameColumn = mapColumn(headers, ['name', 'player'])
    const fideColumn = mapColumn(headers, ['fideid', 'fide id', 'fide no', 'fide number'])
    const ratingColumn = mapColumn(headers, ['rtg', 'rating', 'elo'])
    const titleColumn = mapColumn(headers, ['title'])
    const sexColumn = mapColumn(headers, ['sex', 'gender'])
    const ageTypeColumn = mapColumn(headers, ['typ', 'age type', 'age group', 'category'])
    const clubColumn = mapColumn(headers, ['club', 'federation', 'fed'])
    const rankColumn = mapColumn(headers, ['rank', 'r'])
    const pointColumn = mapColumn(headers, ['points', 'pts', 'point'])
    const tieBreakColumns = headers.map((heading, index) => ({ heading, index })).filter(({ heading }) => /buchholz|sonneborn|direct encounter|progressive|median|performance|tie.?break/i.test(heading))
    const boardColumn = mapColumn(headers, ['board', 'bo'])
    const whiteColumn = mapColumn(headers, ['white', 'white player'])
    const blackColumn = mapColumn(headers, ['black', 'black player'])
    const resultColumn = mapColumn(headers, ['result', 'res'])
    const hasPairings = whiteColumn >= 0 && blackColumn >= 0 && resultColumn >= 0
    if (hasPairings) {
      for (const row of rows.slice(headerIndex + 1)) {
        if (row.length <= Math.max(whiteColumn, blackColumn, resultColumn)) continue
        pairings.push({ board: numeric(row[boardColumn]), white: row[whiteColumn] || '', black: row[blackColumn] || '', result: row[resultColumn] || '' })
      }
      continue
    }
    if (nameColumn < 0) continue
    const headerText = headers.map(normalizeHeading).join(' ')
    const hasRosterColumn = /fide id|rating|rtg|points|rank|club|fed/.test(headerText)
    if (!hasRosterColumn) continue
    standingsAvailable ||= pointColumn >= 0 || tieBreakColumns.length > 0
    for (const row of rows.slice(headerIndex + 1)) {
      const name = row[nameColumn]?.trim()
      const normalizedName = normalizeHeading(name)
      const normalizedFide = fideColumn >= 0 ? normalizeHeading(row[fideColumn]) : ''
      // Reject repeated header rows and footer/separator rows structurally.
      // Names and identifiers are both checked because some exports repeat
      // only the FIDE ID heading in the first cell of a continued table.
      if (!name || /^(name|player|player name|fide id|fideid|rank|total|average rating|number of rounds)$/.test(normalizedName)) continue
      if (normalizedFide === 'fide id' || normalizedFide === 'fideid') continue
      if (!/[\p{L}\p{N}]/u.test(name) || /^[\s._|–—-]+$/.test(name)) continue
      if (row.length <= nameColumn || row.length < 2) continue
      const fideId = fideColumn >= 0 ? String(row[fideColumn] || '').replace(/\D/g, '') : ''
      const rating = ratingColumn >= 0 ? numeric(row[ratingColumn]) : null
      const sexValue = sexColumn >= 0 ? normalizeHeading(row[sexColumn]) : ''
      const sex = ['f', 'female'].includes(sexValue) ? 'female' : ['m', 'male'].includes(sexValue) ? 'male' : ''
      const rank = rankColumn >= 0 ? numeric(row[rankColumn]) : null
      const points = pointColumn >= 0 ? numeric(row[pointColumn]) : null
      const externalKey = fideId ? `fide:${fideId}` : `name:${normalizeHeading(name)}`
      const ageType = ageTypeColumn >= 0 ? String(row[ageTypeColumn] || '').trim() : ''
      roster.push({ externalKey, name, fideId, rating, ratingKind: ratingColumn >= 0 ? ratingKindFor(headers[ratingColumn]) : 'unknown', title: titleColumn >= 0 ? row[titleColumn] || '' : '', sex, club: clubColumn >= 0 ? row[clubColumn] || '' : '', rank, points, tieBreaks: tieBreakColumns.map(column => ({ name: column.heading, value: row[column.index] || '' })), category: ageType || '', groupName, raw: row })
    }
  }
  if (roster.length > MAX_IMPORT_ROWS || pairings.length > MAX_IMPORT_ROWS) throw new Error('The tournament contains more than 5,000 rows. Narrow the import or use an official export.')
  for (const key of ['name', 'format', 'timeControl', 'rounds']) if (!found[key]) missing.push(key)
  if (!roster.length) missing.push('starting list or results table')
  const pdf = root.querySelectorAll('a[href]').map(anchor => anchor.getAttribute('href') || '').find(href => /\.pdf(?:\?|$)/i.test(href))
  const uniqueRoster = [...new Map(roster.map(player => [player.externalKey, player])).values()]
  return { provider: 'chess-results', providerId: parseTournamentUrl(sourceUrl).providerId, sourceUrl, groupName, found, missing, conflicts: [], roster: uniqueRoster, pairings, standingsAvailable, brochureSuggestion: pdf ? new URL(pdf, sourceUrl).href : '' }
}

async function fetchChessResults(parsed, groupName) {
  const value = await fetchBounded(parsed.sourceUrl, host => host === 'chess-results.com' || host.endsWith('.chess-results.com'))
  if (!/text\/html|application\/xhtml/i.test(value.contentType) && !value.body.trimStart().startsWith('<')) throw new Error('The Chess-Results source did not return a supported public HTML page.')
  return extractChessResults(value.body, parsed.sourceUrl, groupName)
}

function chessComId(parsed) {
  return encodeURIComponent(parsed.providerId)
}

async function fetchChessComJson(url) {
  const value = await fetchBounded(url, host => host === 'api.chess.com')
  if (!/json/i.test(value.contentType)) throw new Error('Chess.com did not return its documented JSON API format.')
  try { return JSON.parse(value.body) } catch { throw new Error('Chess.com returned invalid JSON.') }
}

async function fetchChessCom(parsed, groupName) {
  const rootUrl = `https://api.chess.com/pub/tournament/${chessComId(parsed)}`
  const main = await fetchChessComJson(rootUrl)
  const roster = (Array.isArray(main.players) ? main.players : []).map((player, index) => ({ externalKey: `username:${String(player.username || index).toLowerCase()}`, name: String(player.username || ''), fideId: '', rating: null, ratingKind: 'online-unknown', title: '', club: '', rank: null, points: null, tieBreaks: [], category: groupName, sourceStatus: String(player.status || '') })).filter(player => player.name)
  const pairings = []
  const standings = []
  const roundUrls = (Array.isArray(main.rounds) ? main.rounds : []).slice(0, 30)
  for (let roundIndex = 0; roundIndex < roundUrls.length; roundIndex++) {
    const item = roundUrls[roundIndex]
    const roundUrl = typeof item === 'string' ? item : item?.url || item?.['@id'] || `${rootUrl}/${roundIndex + 1}`
    const apiUrl = roundUrl.startsWith('http') ? roundUrl : `${rootUrl}/${encodeURIComponent(String(roundUrl))}`
    const round = await fetchChessComJson(apiUrl)
    for (const player of round.players || []) standings.push({ externalKey: `username:${String(player.username || '').toLowerCase()}`, name: String(player.username || ''), rank: null, points: null, tieBreaks: [], groupName, roundNumber: roundIndex + 1 })
    for (const group of (round.groups || []).slice(0, 100)) {
      const groupUrl = typeof group === 'string' ? group : group?.url || group?.['@id'] || ''
      if (!groupUrl) continue
      const groupData = await fetchChessComJson(groupUrl)
      for (const player of groupData.players || []) standings.push({ externalKey: `username:${String(player.username || '').toLowerCase()}`, name: String(player.username || ''), rank: null, points: Number.isFinite(player.points) ? player.points : null, tieBreaks: Number.isFinite(player.tie_break) ? [player.tie_break] : [], groupName, roundNumber: roundIndex + 1 })
      for (const game of groupData.games || []) pairings.push({ board: Number.isFinite(game.board) ? game.board : null, white: String(game.white || '').split('/').filter(Boolean).at(-1) || '', black: String(game.black || '').split('/').filter(Boolean).at(-1) || '', result: String(game.result || ''), roundNumber: roundIndex + 1 })
    }
  }
  return {
    provider: 'chess-com', providerId: parsed.providerId, sourceUrl: parsed.sourceUrl, groupName,
    found: { name: main.name || '', format: main.settings?.type || '', rounds: main.settings?.total_rounds ?? roundUrls.length, timeControl: main.settings?.time_control || '', onlinePlatform: 'Chess.com' },
    missing: ['FIDE ratings and verified real-world identity'], conflicts: [], roster: roster.slice(0, MAX_IMPORT_ROWS), pairings: pairings.slice(0, MAX_IMPORT_ROWS), standings, standingsAvailable: standings.length > 0,
    notice: 'Chess.com usernames and online tournament data are not verified real-world identities or FIDE ratings. Mathura Chess Academy is independent of Chess.com.',
  }
}

export async function fetchTournamentImport(value, groupName = '') {
  const parsed = parseTournamentUrl(value)
  return parsed.provider === 'chess-results' ? fetchChessResults(parsed, groupName) : fetchChessCom(parsed, groupName)
}

export function parseCSV(textValue) {
  const rows = []
  let row = [], cell = '', quoted = false
  const source = String(textValue).replace(/^\uFEFF/, '')
  for (let index = 0; index < source.length; index++) {
    const char = source[index]
    if (quoted) {
      if (char === '"' && source[index + 1] === '"') { cell += '"'; index++ }
      else if (char === '"') quoted = false
      else cell += char
    } else if (char === '"' && cell === '') quoted = true
    else if (char === ',') { row.push(cell.trim()); cell = '' }
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && source[index + 1] === '\n') index++
      row.push(cell.trim()); cell = ''
      if (row.some(value => value !== '')) rows.push(row)
      row = []
    } else cell += char
  }
  if (quoted) throw new Error('The CSV has an unclosed quoted field.')
  row.push(cell.trim())
  if (row.some(value => value !== '')) rows.push(row)
  if (!rows.length) throw new Error('The CSV file is empty.')
  return rows
}

function toPlayers(headers, rows, mapping = {}) {
  const lower = headers.map(normalizeHeading)
  const find = (field, aliases) => {
    const selected = mapping[field]
    if (selected) return headers.findIndex(header => header === selected)
    return lower.findIndex(header => aliases.some(alias => header === alias || header.startsWith(`${alias} `)))
  }
  const cols = {
    name: find('name', ['name', 'player']), fideId: find('fideId', ['fide id', 'fideid']), rating: find('rating', ['rating', 'rtg', 'elo']),
    title: find('title', ['title']), club: find('club', ['club', 'federation', 'fed']), rank: find('rank', ['rank', 'place']), points: find('points', ['points', 'pts']), category: find('category', ['category', 'group']),
  }
  if (cols.name < 0) throw new Error('Map a Name or Player column before importing this file.')
  const players = []
  const errors = []
  rows.slice(1, MAX_IMPORT_ROWS + 2).forEach((row, index) => {
    const name = String(row[cols.name] ?? '').trim()
    if (!name) { errors.push({ row: index + 2, error: 'Player name is missing.' }); return }
    const fideId = cols.fideId >= 0 ? String(row[cols.fideId] ?? '').replace(/\D/g, '') : ''
    players.push({
      externalKey: fideId ? `fide:${fideId}` : `name:${normalizeHeading(name)}`, name, fideId,
      rating: cols.rating >= 0 ? numeric(row[cols.rating]) : null, ratingKind: cols.rating >= 0 ? ratingKindFor(headers[cols.rating]) : 'unknown',
      title: cols.title >= 0 ? String(row[cols.title] ?? '').trim() : '', club: cols.club >= 0 ? String(row[cols.club] ?? '').trim() : '',
      rank: cols.rank >= 0 ? numeric(row[cols.rank]) : null, points: cols.points >= 0 ? numeric(row[cols.points]) : null,
      category: cols.category >= 0 ? String(row[cols.category] ?? '').trim() : '', tieBreaks: [], raw: row,
    })
  })
  return { players, errors, columns: headers }
}

export function previewTabularImport(buffer, filename, mapping = {}) {
  if (buffer.length > 12 * 1024 * 1024) throw new Error('Import files are limited to 12 MB.')
  let headers, rows
  if (/\.csv$/i.test(filename)) {
    const parsed = parseCSV(buffer.toString('utf8'))
    headers = parsed[0]
    rows = parsed
  } else if (/\.xlsx$/i.test(filename) && buffer.subarray(0, 2).toString() === 'PK') {
    let workbook
    try { workbook = XLSX.read(buffer, { type: 'buffer', cellDates: false, cellFormula: false, sheetRows: MAX_IMPORT_ROWS + 2 }) } catch { throw new Error('The workbook could not be read. Save a clean .xlsx or CSV export and try again.') }
    const sheet = workbook.Sheets[workbook.SheetNames[0]]
    if (!sheet) throw new Error('The workbook has no worksheet.')
    const data = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: false, defval: '' })
    if (!data.length) throw new Error('The worksheet is empty.')
    headers = data[0].map(value => String(value).trim())
    rows = data
  } else throw new Error('Choose a valid .xlsx workbook or .csv file.')
  if (headers.length > 60 || rows.length > MAX_IMPORT_ROWS + 1) throw new Error('The file is too large for one import preview (maximum 5,000 rows and 60 columns).')
  const result = toPlayers(headers, rows, mapping)
  return { ...result, preview: result.players.slice(0, 20), count: result.players.length }
}
