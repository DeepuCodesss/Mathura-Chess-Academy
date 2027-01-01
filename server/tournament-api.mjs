import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { mkdirSync, readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { PNG } from 'pngjs'
import jpeg from 'jpeg-js'
import { createPostgresDatabase } from './postgres.mjs'
import { saveUpload, readUpload, removeUpload } from './uploads.mjs'
import { fetchTournamentImport, normalizeHeading, parseTournamentUrl, previewTabularImport } from './importers.mjs'

const statuses = new Set(['draft', 'published', 'open', 'closed', 'cancelled', 'archived'])
const registrationRate = new Map()
const publicBannerCache = new Map()
const defaultPayment = Object.freeze({ qrMode: 'default', payeeName: 'Arjun Arora', upiId: 'mathurachess@ptyes', qrUploadKey: 'default-arjun', qrPayload: 'upi://pay?pa=mathurachess@ptyes&pn=ARJUN%20ARORA', qrUrl: '/default-payment-qr.png' })
const json = (res, status, body) => {
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(body))
}

// Older local databases can have a migration number recorded even when a
// previously edited migration did not add every column. Bring only missing
// fields forward; never rebuild tables or touch player/event records.
function ensureCurrentColumns(db) {
  const expected = [
    ['registrations', 'identity_key', "TEXT NOT NULL DEFAULT ''"],
    ['registrations', 'club', "TEXT NOT NULL DEFAULT ''"],
    ['registrations', 'public_show_fide', 'INTEGER NOT NULL DEFAULT 0'],
    ['registrations', 'public_show_club', 'INTEGER NOT NULL DEFAULT 0'],
    ['payments', 'exception_code', "TEXT NOT NULL DEFAULT ''"],
    ['import_sources', 'found_json', "TEXT NOT NULL DEFAULT '{}'"],
    ['import_sources', 'missing_json', "TEXT NOT NULL DEFAULT '[]'"],
    ['imported_players', 'overrides_json', "TEXT NOT NULL DEFAULT '{}'"],
    ['imported_players', 'public_show_fide', 'INTEGER NOT NULL DEFAULT 0'],
    ['imported_players', 'public_show_club', 'INTEGER NOT NULL DEFAULT 0'],
  ]
  for (const [table, column, definition] of expected) {
    const exists = db.isRemote
      ? Boolean(db.prepare("SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = ? AND column_name = ?").get(table, column))
      : db.prepare(`PRAGMA table_info(${table})`).all().some(field => field.name === column)
    if (!exists) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`)
  }
}

function openDatabase(root) {
  if (process.env.DATABASE_URL) {
    const db = createPostgresDatabase(root)
    db.exec('CREATE TABLE IF NOT EXISTS schema_migrations (version BIGINT PRIMARY KEY, applied_at TEXT NOT NULL)')
    const migrations = readdirSync(path.join(root, 'server/migrations')).filter(name => /^\d+-.+\.sql$/.test(name)).sort()
    for (const filename of migrations) {
      const version = Number(filename.split('-')[0])
      if (db.prepare('SELECT version FROM schema_migrations WHERE version = ?').get(version)) continue
      db.exec('BEGIN')
      try {
        db.exec(readFileSync(path.join(root, 'server/migrations', filename), 'utf8'))
        db.prepare('INSERT INTO schema_migrations(version, applied_at) VALUES(?, ?)').run(version, new Date().toISOString())
        db.exec('COMMIT')
      } catch (error) {
        db.exec('ROLLBACK')
        db.close()
        throw error
      }
    }
    ensureCurrentColumns(db)
    const seedEvents = JSON.parse(readFileSync(path.join(root, 'src/events.json'), 'utf8'))
    const insert = db.prepare(`INSERT OR IGNORE INTO tournaments(slug,name,occasion,starts,venue,directions_url,registration_deadline,categories_json,fee,status,registration_url,contact,brochure_url,banner_url,results_a_url,results_b_url,registration_mode,details_json,payment_json,results_json,eligibility_cutoff,created_at,updated_at)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
    const now = new Date().toISOString()
    for (const event of seedEvents) {
      insert.run(event.slug,event.name,event.occasion || '',event.starts,event.venue || '',event.directionsUrl || '',event.registrationDeadline || '',JSON.stringify(event.categories),event.fee,event.status,event.registrationUrl || '',event.contact || '',event.brochureUrl || '',event.bannerUrl || '',event.resultsAUrl || '',event.resultsBUrl || '',event.registrationMode || 'enquiry',JSON.stringify(event.details || {}),JSON.stringify(event.payment || {}),JSON.stringify(event.results || {}),event.eligibilityCutoff || '',now,now)
    }
    return db
  }
  const file = process.env.MATHURA_DB_PATH || path.join(root, '.local', 'tournaments.sqlite')
  mkdirSync(path.dirname(file), { recursive: true })
  const db = new DatabaseSync(file)
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;')
  db.exec('CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL)')
  const migrations = readdirSync(path.join(root, 'server/migrations')).filter(name => /^\d+-.+\.sql$/.test(name)).sort()
  for (const filename of migrations) {
    const version = Number(filename.split('-')[0])
    if (db.prepare('SELECT version FROM schema_migrations WHERE version = ?').get(version)) continue
    db.exec('BEGIN IMMEDIATE')
    try {
      db.exec(readFileSync(path.join(root, 'server/migrations', filename), 'utf8'))
      db.prepare('INSERT INTO schema_migrations(version, applied_at) VALUES(?, ?)').run(version, new Date().toISOString())
      db.exec('COMMIT')
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }
  ensureCurrentColumns(db)
  const seedEvents = JSON.parse(readFileSync(path.join(root, 'src/events.json'), 'utf8'))
  const insert = db.prepare(`INSERT OR IGNORE INTO tournaments(slug,name,occasion,starts,venue,directions_url,registration_deadline,categories_json,fee,status,registration_url,contact,brochure_url,banner_url,results_a_url,results_b_url,registration_mode,details_json,payment_json,results_json,eligibility_cutoff,created_at,updated_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
  const now = new Date().toISOString()
  for (const event of seedEvents) {
    insert.run(event.slug,event.name,event.occasion || '',event.starts,event.venue || '',event.directionsUrl || '',event.registrationDeadline || '',JSON.stringify(event.categories),event.fee,event.status,event.registrationUrl || '',event.contact || '',event.brochureUrl || '',event.bannerUrl || '',event.resultsAUrl || '',event.resultsBUrl || '',event.registrationMode || 'enquiry',JSON.stringify(event.details || {}),JSON.stringify(event.payment || {}),JSON.stringify(event.results || {}),event.eligibilityCutoff || '',now,now)
  }
  return db
}

function fromRow(row) {
  const details = JSON.parse(row.details_json || '{}')
  const storedPayment = JSON.parse(row.payment_json || '{}')
  const customQr = storedPayment.qrMode === 'custom' || (!storedPayment.qrMode && storedPayment.qrUploadKey && storedPayment.qrUploadKey !== defaultPayment.qrUploadKey)
  const payment = customQr
    ? { ...defaultPayment, ...storedPayment, qrMode: 'custom', qrUrl: `/api/events/${encodeURIComponent(row.slug)}/payment-qr` }
    : { ...defaultPayment, ...storedPayment, ...defaultPayment }
  const storedResults = JSON.parse(row.results_json || '{}')
  const results = {
    ...storedResults,
    sources: Array.isArray(storedResults.sources) ? storedResults.sources.map(source => ({
      groupName: source.groupName || source.group_name || '',
      url: source.url || source.source_url || '',
      provider: source.provider || '',
      last_success_at: source.last_success_at || source.lastSuccessAt || '',
    })) : [],
  }
  return {
    id: row.id, slug: row.slug, name: row.name, occasion: row.occasion, starts: row.starts,
    venue: row.venue || undefined, directionsUrl: row.directions_url || undefined,
    registrationDeadline: row.registration_deadline || undefined, categories: JSON.parse(row.categories_json),
    fee: row.fee, status: row.status, registrationUrl: row.registration_url || undefined,
    contact: row.contact || undefined, brochureUrl: row.brochure_url || undefined, bannerUrl: row.banner_url || undefined,
    resultsAUrl: row.results_a_url || undefined, resultsBUrl: row.results_b_url || undefined,
    registrationMode: row.registration_mode || 'enquiry', details, payment, results,
    eligibilityCutoff: row.eligibility_cutoff || '', capacity: row.capacity ?? null,
  }
}

function getEvent(db, id) { return db.prepare('SELECT * FROM tournaments WHERE id = ?').get(id) }
function getEventBySlug(db, slug) { return db.prepare('SELECT * FROM tournaments WHERE slug = ?').get(slug) }
function allEvents(db, publicOnly = false) {
  const rows = publicOnly
    ? db.prepare("SELECT * FROM tournaments WHERE status IN ('published','open','closed','cancelled') ORDER BY starts ASC").all()
    : db.prepare('SELECT * FROM tournaments ORDER BY starts ASC').all()
  return rows.map(row => publicOnly ? publicEvent(db, row) : fromRow(row))
}

function registrationIsOpen(event, now = Date.now()) {
  if (event.status !== 'published' && event.status !== 'open') return false
  if (event.registrationMode === 'closed' || event.status === 'closed' || event.status === 'cancelled') return false
  if (Date.parse(event.starts) <= now) return false
  if (event.registrationDeadline && Date.parse(event.registrationDeadline) <= now) return false
  if (event.registrationMode === 'external') return Boolean(event.registrationUrl)
  if (event.registrationMode === 'native') {
    if (event.fee > 0 && !upiPaymentMatches(event.payment, event.fee)) return false
    return true
  }
  return false
}

function upiPaymentMatches(payment, fee) {
  if (!(payment?.payeeName && payment?.upiId && payment?.qrUploadKey && payment?.qrPayload)) return false
  try {
    const qr = new URL(payment.qrPayload)
    if (qr.protocol !== 'upi:' || qr.hostname !== 'pay') return false
    if (String(qr.searchParams.get('pa') || '').trim().toLowerCase() !== String(payment.upiId).trim().toLowerCase()) return false
    if (String(qr.searchParams.get('pn') || '').trim().toLowerCase() !== String(payment.payeeName).trim().toLowerCase()) return false
    if ((qr.searchParams.get('cu') || 'INR').toUpperCase() !== 'INR') return false
    const amount = qr.searchParams.get('am')
    return !amount || Number(amount) === fee
  } catch { return false }
}

function eventPhase(event, now = Date.now()) {
  if (event.status === 'cancelled') return 'cancelled'
  if (event.status === 'archived' || event.status === 'closed') return 'past'
  const start = Date.parse(event.starts)
  const end = event.details?.ends ? Date.parse(event.details.ends) : null
  if (Number.isFinite(end) && now >= end) return 'past'
  if (now < start) return 'upcoming'
  if (!Number.isFinite(end)) {
    const eventDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(start))
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(now))
    if (today > eventDay) return 'past'
  }
  return 'ongoing'
}

function publicEvent(db, row, publicRoster = null) {
  const event = fromRow(row)
  const confirmedLocal = db.prepare("SELECT COUNT(*) AS count FROM registrations WHERE tournament_id = ? AND status = 'confirmed'").get(row.id).count
  const listedCount = (publicRoster || publicPlayers(db, row.id, event.categories)).length
  const registrationOpen = registrationIsOpen(event)
  const phase = eventPhase(event)
  const payment = registrationOpen && event.registrationMode === 'native' && event.fee > 0 ? {
    payeeName: event.payment.payeeName,
    upiId: event.payment.upiId,
    qrUrl: event.payment.qrUrl,
  } : undefined
  return {
    id: event.id, slug: event.slug, name: event.name, occasion: event.occasion, starts: event.starts,
    venue: event.venue, directionsUrl: event.directionsUrl, registrationDeadline: event.registrationDeadline,
    categories: event.categories, fee: event.fee, status: event.status, contact: event.contact,
    brochureUrl: event.brochureUrl, bannerUrl: event.bannerUrl, registrationMode: registrationOpen ? event.registrationMode : event.status === 'cancelled' || event.status === 'closed' ? 'closed' : event.registrationMode,
    registrationUrl: event.registrationMode === 'external' && registrationOpen ? event.registrationUrl : undefined,
    resultsAUrl: event.resultsAUrl, resultsBUrl: event.resultsBUrl,
    details: event.details, results: event.results, eligibilityCutoff: event.eligibilityCutoff, capacity: event.capacity,
    phase, confirmedCount: confirmedLocal, listedCount, spotsRemaining: event.capacity == null ? null : Math.max(0, event.capacity - activeCount(db, row.id)), registrationOpen, payment,
  }
}

function validUrl(value, field) {
  if (!value) return ''
  let parsed
  try { parsed = new URL(value) } catch { throw new Error(`${field} must be a full URL.`) }
  if (parsed.protocol !== 'https:') throw new Error(`${field} must use HTTPS.`)
  return parsed.href
}
function brochureUrl(value) {
  const url = String(value || '').trim()
  if (/^\/api\/public\/files\/up_[A-Za-z0-9_-]{20,60}$/.test(url)) return url
  return validUrl(url, 'Brochure link')
}

function normalize(input) {
  if (!input || typeof input !== 'object') throw new Error('Event details are required.')
  const name = String(input.name || '').trim()
  const starts = String(input.starts || '').trim()
  const slug = String(input.slug || '').trim().toLowerCase()
  if (name.length < 4 || name.length > 140) throw new Error('Enter an event title between 4 and 140 characters.')
  if (!/^\d{4}-\d{2}-\d{2}t\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:z|[+-]\d{2}:\d{2})$/i.test(starts) || Number.isNaN(Date.parse(starts))) throw new Error('Enter a valid start date and time with a timezone.')
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 80) throw new Error('Use a lowercase URL slug with letters, numbers, and hyphens.')
  if (!statuses.has(input.status)) throw new Error('Choose a valid event status.')
  if (!Array.isArray(input.categories) || input.categories.length > 8) throw new Error('Add up to 8 event categories.')
  const categories = input.categories.map(category => {
    const categoryName = String(category?.name || '').trim()
    const ages = Array.isArray(category?.ages) ? category.ages.map(age => String(age).trim()).filter(Boolean) : []
    if (!categoryName || categoryName.length > 60 || ages.length > 20) throw new Error('Each category needs a name and up to 20 age groups.')
    const minAge = category?.minAge === '' || category?.minAge == null ? null : Number(category.minAge)
    const maxAge = category?.maxAge === '' || category?.maxAge == null ? null : Number(category.maxAge)
    if ((minAge != null && (!Number.isInteger(minAge) || minAge < 0 || minAge > 120)) || (maxAge != null && (!Number.isInteger(maxAge) || maxAge < 0 || maxAge > 120)) || (minAge != null && maxAge != null && minAge > maxAge)) throw new Error(`Age limits for ${categoryName} are invalid.`)
    const ageRules = Array.isArray(category?.ageRules) ? category.ageRules.map(rule => {
      const label = String(rule?.label || '').trim()
      const min = rule?.minAge === '' || rule?.minAge == null ? null : Number(rule.minAge)
      const max = rule?.maxAge === '' || rule?.maxAge == null ? null : Number(rule.maxAge)
      if (!ages.includes(label) || (min != null && (!Number.isInteger(min) || min < 0 || min > 120)) || (max != null && (!Number.isInteger(max) || max < 0 || max > 120)) || (min != null && max != null && min > max)) throw new Error(`Age group rules for ${label || categoryName} are invalid.`)
      return { label, minAge: min, maxAge: max }
    }) : []
    return { name: categoryName, ages, minAge, maxAge, ageRules }
  })
  const fee = Number(input.fee)
  if (!Number.isSafeInteger(fee) || fee < 0 || fee > 10000000) throw new Error('Enter a valid fee in rupees.')
  const deadline = String(input.registrationDeadline || '').trim()
  if (deadline && Number.isNaN(Date.parse(deadline))) throw new Error('Enter a valid registration deadline.')
  const registrationMode = ['native', 'external', 'enquiry', 'closed'].includes(input.registrationMode) ? input.registrationMode : 'enquiry'
  const capacity = input.capacity === '' || input.capacity == null ? null : Number(input.capacity)
  if (capacity != null && (!Number.isInteger(capacity) || capacity < 1 || capacity > 100000)) throw new Error('Capacity must be between 1 and 100,000.')
  const detailsInput = input.details && typeof input.details === 'object' ? input.details : {}
  const details = {
    city: String(detailsInput.city || '').trim().slice(0, 120), format: String(detailsInput.format || '').trim().slice(0, 120),
    rounds: detailsInput.rounds === '' || detailsInput.rounds == null ? null : Number(detailsInput.rounds), timeControl: String(detailsInput.timeControl || '').trim().slice(0, 120),
    firstRoundAt: String(detailsInput.firstRoundAt || '').trim(), ends: String(detailsInput.ends || '').trim(),
    eligibilityRules: String(detailsInput.eligibilityRules || '').trim().slice(0, 1200), prizes: String(detailsInput.prizes || '').trim().slice(0, 1200),
    rules: String(detailsInput.rules || '').trim().slice(0, 2000), organiserContact: String(detailsInput.organiserContact || '').trim().slice(0, 180),
  }
  if (details.rounds != null && (!Number.isInteger(details.rounds) || details.rounds < 1 || details.rounds > 30)) throw new Error('Rounds must be between 1 and 30.')
  for (const [label, value] of [['First round', details.firstRoundAt], ['Event end', details.ends]]) if (value && Number.isNaN(Date.parse(value))) throw new Error(`${label} must be a valid date with a timezone.`)
  const eligibilityCutoff = String(input.eligibilityCutoff || '').trim()
  if (eligibilityCutoff && Number.isNaN(Date.parse(eligibilityCutoff))) throw new Error('Eligibility cutoff must be a valid date with a timezone.')
  const paymentInput = input.payment && typeof input.payment === 'object' ? input.payment : {}
  const payment = paymentInput.qrMode === 'custom' || (paymentInput.qrUploadKey && paymentInput.qrUploadKey !== defaultPayment.qrUploadKey)
    ? { qrMode: 'custom', payeeName: String(paymentInput.payeeName || '').trim().slice(0, 120), upiId: String(paymentInput.upiId || '').trim().slice(0, 150), qrUploadKey: String(paymentInput.qrUploadKey || '').trim(), qrPayload: String(paymentInput.qrPayload || '').slice(0, 2000) }
    : { ...defaultPayment }
  if (payment.upiId && !/^[\w.-]{2,256}@[\w.-]{2,64}$/.test(payment.upiId)) throw new Error('Enter a valid UPI ID.')
  const resultsInput = input.results && typeof input.results === 'object' ? input.results : {}
  const results = {
    sources: Array.isArray(resultsInput.sources) ? resultsInput.sources.flatMap((item, index) => { const url = String(item.url || '').trim(); return url ? [{ groupName: String(item.groupName || '').trim().slice(0, 80) || `Section ${index + 1}`, url: validUrl(url, 'Results source URL') }] : [] }) : [],
    lastUpdated: String(resultsInput.lastUpdated || '').trim(), standingsAvailable: Boolean(resultsInput.standingsAvailable),
  }
  return {
    slug, name, starts, occasion: String(input.occasion || '').trim().slice(0, 500), venue: String(input.venue || '').trim().slice(0, 250),
    directionsUrl: validUrl(String(input.directionsUrl || '').trim(), 'Directions link'), registrationDeadline: deadline,
    categories, fee, status: input.status, registrationUrl: validUrl(String(input.registrationUrl || '').trim(), 'Registration link'),
    contact: String(input.contact || '').trim().slice(0, 150), brochureUrl: brochureUrl(input.brochureUrl), bannerUrl: brochureUrl(input.bannerUrl),
    resultsAUrl: validUrl(String(input.resultsAUrl || '').trim(), 'Category A results link'),
    resultsBUrl: validUrl(String(input.resultsBUrl || '').trim(), 'Category B results link'),
    registrationMode, details, payment, results, eligibilityCutoff, capacity,
  }
}

function secureEqual(a, b) {
  const left = createHash('sha256').update(String(a)).digest()
  const right = createHash('sha256').update(String(b)).digest()
  return timingSafeEqual(left, right)
}

function audit(db, actor, action, subjectType, subjectId, reason = '', before = {}, after = {}) {
  db.prepare('INSERT INTO audit_log(actor,action,subject_type,subject_id,reason,before_json,after_json,created_at) VALUES(?,?,?,?,?,?,?,?)')
    .run(String(actor).slice(0, 120), String(action).slice(0, 120), String(subjectType).slice(0, 80), String(subjectId), String(reason || '').slice(0, 1000), JSON.stringify(before), JSON.stringify(after), new Date().toISOString())
}

const isoNow = () => new Date().toISOString()
const publicName = value => String(value || '').trim().slice(0, 80)
function entryReference() { return `MCA-${new Date().getFullYear()}-${randomBytes(4).toString('hex').toUpperCase()}` }
function normalizeIndianPhone(value) {
  const digits = String(value || '').replace(/\D/g, '')
  if (/^[6-9]\d{9}$/.test(digits)) return `+91${digits}`
  if (/^0[6-9]\d{9}$/.test(digits)) return `+91${digits.slice(1)}`
  if (/^91[6-9]\d{9}$/.test(digits)) return `+${digits}`
  return ''
}
function phoneIsValid(value) { return Boolean(normalizeIndianPhone(value)) }
function registrationIdentity(name, age, ageGroup) {
  return `${String(name).normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()}|${age}|${String(ageGroup).normalize('NFKC').toLowerCase().trim()}`
}
function activeCount(db, tournamentId, now = Date.now()) {
  const registrations = db.prepare(`SELECT COUNT(*) AS count FROM registrations WHERE tournament_id = ? AND (
      status = 'confirmed' OR (status IN ('reserved','payment-review','correction-requested','eligibility-review') AND reserved_until > ?)
    )`).get(tournamentId, new Date(now).toISOString()).count
  const imported = db.prepare("SELECT COUNT(*) AS count FROM imported_players ip JOIN import_sources s ON s.id=ip.source_id WHERE s.tournament_id=? AND ip.status='confirmed' AND ip.linked_registration_id IS NULL").get(tournamentId).count
  return registrations + imported
}
function publicPlayers(db, tournamentId, categories = []) {
  const registrations = db.prepare("SELECT player_name,public_name,title,standard_rating,rapid_rating,blitz_rating,rating_source,rating_as_of,age_group,public_show_fide,public_show_aicf,public_show_sex,public_show_club,fide_id,aicf_id,sex,club FROM registrations WHERE tournament_id=? AND status='confirmed' AND public_opt_in=1 ORDER BY player_name COLLATE NOCASE LIMIT 1000").all(tournamentId)
  const imported = db.prepare("SELECT ip.name,ip.title,ip.rating,ip.rating_kind,ip.club,ip.fide_id,ip.category,ip.rank,ip.points,ip.tie_breaks_json,ip.public_show_fide,ip.public_show_club,ip.sex,ip.public_show_sex,ip.overrides_json,s.group_name FROM imported_players ip JOIN import_sources s ON s.id=ip.source_id WHERE s.tournament_id=? AND ip.status='confirmed' AND ip.linked_registration_id IS NULL ORDER BY s.group_name,ip.name COLLATE NOCASE LIMIT 1000").all(tournamentId)
  return [
    ...registrations.map((row, index) => ({
      id: `local-${index + 1}`, name: row.public_name || row.player_name,
      group: categories.find(category => category.ages.includes(row.age_group))?.name || '', category: row.age_group, title: row.title,
      fideId: row.public_show_fide ? row.fide_id : '', club: row.public_show_club ? row.club : '',
      aicfId: row.public_show_aicf ? row.aicf_id : '', sex: row.public_show_sex ? row.sex : '',
      ratings: { standard: row.standard_rating, rapid: row.rapid_rating, blitz: row.blitz_rating, source: row.rating_source, asOf: row.rating_as_of },
      rank: null, points: null, tieBreaks: [],
    })),
    ...imported.map((row, index) => {
      const override = JSON.parse(row.overrides_json || '{}')
      const name = override.name || row.name
      const rating = override.rating ?? row.rating
      const ratingKind = override.ratingKind || row.rating_kind
      return {
        id: `imported-${index + 1}`, name, group: categories.find(category => category.name === row.group_name)?.name || categories.find(category => category.ages.includes(override.category || row.category))?.name || '', category: override.category || row.category, title: override.title || row.title, rating, ratingKind,
        fideId: row.public_show_fide ? row.fide_id : '', club: row.public_show_club ? override.club || row.club : '', sex: row.public_show_sex ? row.sex : '', ratings: { standard: ratingKind === 'classical' ? rating : null, rapid: ratingKind === 'rapid' ? rating : null, blitz: ratingKind === 'blitz' ? rating : null, source: ratingKind, asOf: '' },
        rank: override.rank ?? row.rank, points: override.points ?? row.points, tieBreaks: JSON.parse(row.tie_breaks_json || '[]'),
      }
    }),
  ]
}
function paymentStats(db, tournamentId = null) {
  const where = tournamentId == null ? '' : ' WHERE r.tournament_id = ?'
  const args = tournamentId == null ? [] : [tournamentId]
  const count = status => db.prepare(`SELECT COUNT(*) AS count FROM payments p JOIN registrations r ON r.id=p.registration_id${where}${where ? ' AND' : ' WHERE'} p.status=?`).get(...args, status).count
  return { confirmed: db.prepare(`SELECT COUNT(*) AS count FROM registrations r WHERE status='confirmed'${tournamentId == null ? '' : ' AND tournament_id=?'}`).get(...args).count,
    pendingReviews: count('submitted') + count('conflict') + count('correction-requested'), verifiedReceipts: count('verified') }
}

function decodeBase64(value, maxBytes, label) {
  const input = String(value || '')
  const match = /^data:([^;,]+);base64,([A-Za-z0-9+/]*={0,2})$/.exec(input)
  const encoded = match ? match[2] : input
  if (!encoded || encoded.length > Math.ceil(maxBytes * 4 / 3) + 8 || encoded.length % 4 !== 0) throw new Error(`${label} is invalid or too large.`)
  const buffer = Buffer.from(encoded, 'base64')
  if (!buffer.length || buffer.length > maxBytes || buffer.toString('base64') !== encoded) throw new Error(`${label} is invalid or too large.`)
  return buffer
}

function sendUpload(res, buffer, mimeType, filename = '', cacheControl) {
  res.statusCode = 200
  res.setHeader('content-type', mimeType)
  res.setHeader('content-length', buffer.length)
  res.setHeader('cache-control', cacheControl || (mimeType === 'application/pdf' ? 'public, max-age=3600' : 'private, no-store'))
  res.setHeader('x-content-type-options', 'nosniff')
  if (filename) res.setHeader('content-disposition', `inline; filename="${filename.replace(/[^a-z0-9._ -]/gi, '')}"`)
  res.end(buffer)
}

function optimizedPublicBanner(uploadKey, buffer, mimeType) {
  const cached = publicBannerCache.get(uploadKey)
  if (cached) return cached
  if (mimeType !== 'image/png' || buffer.length < 350 * 1024) return { buffer, mimeType }
  try {
    const image = PNG.sync.read(buffer)
    const rgba = Buffer.from(image.data)
    for (let i = 0; i < rgba.length; i += 4) {
      const alpha = rgba[i + 3] / 255
      if (alpha < 1) {
        rgba[i] = Math.round(rgba[i] * alpha + 255 * (1 - alpha))
        rgba[i + 1] = Math.round(rgba[i + 1] * alpha + 255 * (1 - alpha))
        rgba[i + 2] = Math.round(rgba[i + 2] * alpha + 255 * (1 - alpha))
        rgba[i + 3] = 255
      }
    }
    const converted = jpeg.encode({ data: rgba, width: image.width, height: image.height }, 86).data
    const result = converted.length < buffer.length * 0.9 ? { buffer: converted, mimeType: 'image/jpeg' } : { buffer, mimeType }
    if (result.buffer !== buffer) {
      if (publicBannerCache.size >= 24) publicBannerCache.delete(publicBannerCache.keys().next().value)
      publicBannerCache.set(uploadKey, result)
    }
    return result
  } catch {
    return { buffer, mimeType }
  }
}

function statusForRegistration(row, paymentMethod = '') {
  const labels = {
    reserved: 'Entry details saved. Complete payment before the reservation expires.',
    'payment-review': 'Payment under review. The organiser will confirm the entry after checking the receiving account.',
    confirmed: 'Entry confirmed.', 'correction-requested': 'The organiser requested a correction. Update the payment reference below; do not pay again.',
    rejected: 'The organiser could not confirm this entry. Contact the organiser using the event contact.',
    withdrawn: 'This entry was withdrawn.', 'eligibility-review': 'The organiser needs to review the age-group eligibility before the entry can continue.',
    'import-review': 'The imported roster entry is waiting for organiser review.',
  }
  return { reference: row.reference, status: row.status, statusLabel: row.status === 'payment-review' && paymentMethod === 'free' ? 'Entry under review' : row.status === 'payment-review' ? 'Payment under review' : row.status === 'confirmed' ? 'Confirmed' : row.status === 'rejected' ? 'Rejected' : row.status === 'correction-requested' ? 'Correction requested' : 'Entry received', message: row.status === 'payment-review' && paymentMethod === 'free' ? 'Your free entry is waiting for organiser approval.' : labels[row.status] || 'Entry status unavailable.', reservationExpiresAt: row.reserved_until || undefined }
}

function tokenRegistration(db, token) {
  if (!/^[A-Za-z0-9_-]{35,60}$/.test(String(token || ''))) return null
  const tokenHash = createHash('sha256').update(token).digest('hex')
  return db.prepare('SELECT * FROM registrations WHERE status_token_hash = ?').get(tokenHash)
}

function paymentByRegistration(db, registrationId) {
  return db.prepare('SELECT * FROM payments WHERE registration_id = ? ORDER BY id DESC LIMIT 1').get(registrationId)
}

function requestRateLimit(req) {
  const key = req.socket?.remoteAddress || 'local'
  const now = Date.now()
  const old = registrationRate.get(key) || []
  const recent = old.filter(time => now - time < 60 * 60 * 1000)
  if (recent.length >= 12) return false
  recent.push(now)
  registrationRate.set(key, recent)
  return true
}

export function ageAtDateOfBirth(dateOfBirth, cutoff) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateOfBirth)
  if (!match) return null
  const [, yearText, monthText, dayText] = match
  const year = Number(yearText), month = Number(monthText), day = Number(dayText)
  const date = new Date(Date.UTC(year, month - 1, day))
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(cutoff))
  const cutoffParts = Object.fromEntries(parts.map(part => [part.type, part.value]))
  const cutoffYear = Number(cutoffParts.year), cutoffMonth = Number(cutoffParts.month), cutoffDay = Number(cutoffParts.day)
  if (date.getTime() > Date.UTC(cutoffYear, cutoffMonth - 1, cutoffDay)) return null
  return cutoffYear - year - (cutoffMonth < month || (cutoffMonth === month && cutoffDay < day) ? 1 : 0)
}

function registerNative(db, eventRow, input) {
  const event = fromRow(eventRow)
  if (!registrationIsOpen(event)) throw Object.assign(new Error('Registration is not open for this event.'), { statusCode: 409 })
  if (event.registrationMode !== 'native') throw Object.assign(new Error('This event is not using native registration.'), { statusCode: 409 })
  const playerName = String(input.playerName || '').trim().replace(/\s+/g, ' ')
  const dateOfBirth = String(input.dateOfBirth || '').trim()
  if (!dateOfBirth) throw new Error('Enter the player date of birth.')
  const age = ageAtDateOfBirth(dateOfBirth, event.eligibilityCutoff || event.starts)
  const ageGroup = String(input.ageGroup || '').trim()
  const group = event.categories.find(category => category.name === String(input.categoryName || '').trim())
  if (playerName.length < 2 || playerName.length > 80) throw new Error('Enter a player name between 2 and 80 characters.')
  if (!Number.isInteger(age)) throw new Error('Enter a valid date of birth on or before the event eligibility date.')
  if (!Number.isInteger(age) || age < 0 || age > 120) throw new Error('Enter the player age at the stated eligibility cutoff.')
  if (!group || !group.ages.includes(ageGroup)) throw new Error('Choose an age group belonging to this tournament category.')
  const ageRule = group.ageRules?.find(rule => rule.label === ageGroup)
  const minAge = ageRule?.minAge ?? group.minAge
  const maxAge = ageRule?.maxAge ?? group.maxAge
  if (minAge != null && age < minAge) throw new Error(`This age is below the ${ageGroup} eligibility range.`)
  if (maxAge != null && age > maxAge) throw new Error(`This age is above the ${ageGroup} eligibility range.`)
  const phone = normalizeIndianPhone(input.phone)
  if (!phone) throw new Error('Enter a valid Indian mobile number.')
  const minor = age < 18
  if (minor && input.guardianApproved !== true) throw new Error('A parent or guardian must approve this entry.')
  const fideId = String(input.fideId || '').replace(/\D/g, '')
  if (fideId && (fideId.length < 6 || fideId.length > 12)) throw new Error('Enter a valid FIDE ID or leave it blank.')
  const aicfId = String(input.aicfId || '').trim().slice(0, 60)
  const sex = ['male', 'female', 'prefer not to say'].includes(String(input.sex || '').toLowerCase()) ? String(input.sex).toLowerCase() : ''
  const address = String(input.address || '').trim().slice(0, 500)
  const club = String(input.club || '').trim().slice(0, 120)
  const publicOptIn = input.publicOptIn === true
  const showFideId = publicOptIn && Boolean(fideId)
  const showAicfId = publicOptIn && Boolean(aicfId)
  const showSex = publicOptIn && Boolean(sex) && sex !== 'prefer not to say'
  // School or club data is organiser-only unless the organiser explicitly approves it later.
  const showClub = false
  const publicDisplayName = publicOptIn ? publicName(input.publicName || playerName) : ''
  if (publicOptIn && publicDisplayName.length < 2) throw new Error('Enter the display name or turn off public listing.')
  const submissionKey = String(input.submissionKey || '')
  const statusToken = String(input.statusToken || '')
  if (!/^[a-f\d-]{36}$/i.test(submissionKey) || !/^[A-Za-z0-9_-]{35,60}$/.test(statusToken)) throw new Error('Registration session expired. Refresh the page and try again.')
  const identityKey = registrationIdentity(playerName, age, ageGroup)
  const tokenHash = createHash('sha256').update(statusToken).digest('hex')
  db.exec('BEGIN IMMEDIATE')
  try {
    const existingRequest = db.prepare('SELECT * FROM registrations WHERE submission_key=?').get(submissionKey)
    if (existingRequest) {
      if (existingRequest.status_token_hash !== tokenHash) throw Object.assign(new Error('This registration request was already used.'), { statusCode: 409 })
      db.exec('COMMIT')
      return { row: existingRequest, statusToken, event, idempotent: true }
    }
    const duplicate = db.prepare("SELECT reference FROM registrations WHERE tournament_id=? AND identity_key=? AND status NOT IN ('withdrawn','rejected') LIMIT 1").get(event.id, identityKey)
    if (duplicate) throw Object.assign(new Error('A registration for this player and age group already exists. Use its private status link or ask the organiser.'), { statusCode: 409 })
    const count = activeCount(db, event.id)
    if (event.capacity != null && count >= event.capacity) throw Object.assign(new Error('This event is full. Contact the organiser about a possible exception.'), { statusCode: 409 })
    const eligibilityReview = !event.eligibilityCutoff || minAge == null || maxAge == null
    const status = event.fee > 0 ? 'reserved' : eligibilityReview ? 'eligibility-review' : 'payment-review'
    const now = new Date()
    const reservedUntil = new Date(now.getTime() + 20 * 60 * 1000).toISOString()
    const reference = entryReference()
    const inserted = db.prepare(`INSERT INTO registrations(tournament_id,reference,status,status_token_hash,submission_key,identity_key,player_name,age_at_cutoff,age_group,guardian_phone,fide_id,date_of_birth,aicf_id,address,sex,guardian_approved,public_opt_in,public_name,public_show_fide,public_show_club,public_show_aicf,public_show_sex,eligibility_review,source_type,club,reserved_until,created_at,updated_at)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'native',?,?,?,?)`).run(event.id, reference, status, tokenHash, submissionKey, identityKey, playerName, age, ageGroup, phone, fideId, dateOfBirth, aicfId, address, sex, minor ? 1 : 0, publicOptIn ? 1 : 0, publicDisplayName, showFideId ? 1 : 0, showClub ? 1 : 0, showAicfId ? 1 : 0, showSex ? 1 : 0, eligibilityReview ? 1 : 0, club, reservedUntil, now.toISOString(), now.toISOString())
    const registrationId = Number(inserted.lastInsertRowid)
    db.prepare('INSERT INTO payments(registration_id,amount,method,status,created_at,updated_at) VALUES(?,?,?,?,?,?)')
      .run(registrationId, event.fee, event.fee > 0 ? 'upi' : 'free', event.fee > 0 ? 'awaiting-payment' : 'submitted', now.toISOString(), now.toISOString())
    audit(db, `entrant:${reference}`, 'registration-created', 'registration', registrationId, '', {}, { status, group: ageGroup, fee: event.fee })
    db.exec('COMMIT')
    return { row: db.prepare('SELECT * FROM registrations WHERE id=?').get(registrationId), statusToken, event, idempotent: false }
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

function adminRegistration(db, registrationId) {
  const row = db.prepare('SELECT * FROM registrations WHERE id=?').get(registrationId)
  if (!row) return null
  const payment = paymentByRegistration(db, row.id)
  const proof = payment?.proof_upload_id ? db.prepare("SELECT upload_key FROM uploads WHERE id=? AND kind='payment-proof' AND deleted_at=''").get(payment.proof_upload_id) : null
  return {
    id: row.id, tournamentId: row.tournament_id, eventName: db.prepare('SELECT name FROM tournaments WHERE id=?').get(row.tournament_id)?.name || '', reference: row.reference, status: row.status,
    playerName: row.player_name, age: row.age_at_cutoff, dateOfBirth: row.date_of_birth, ageGroup: row.age_group, phone: row.guardian_phone,
    fideId: row.fide_id, aicfId: row.aicf_id, address: row.address, sex: row.sex, guardianApproved: Boolean(row.guardian_approved), publicOptIn: Boolean(row.public_opt_in),
    publicName: row.public_name, publicShowFide: Boolean(row.public_show_fide), publicShowClub: Boolean(row.public_show_club),
    eligibilityReview: Boolean(row.eligibility_review), sourceType: row.source_type, club: row.club,
    title: row.title, ratings: { standard: row.standard_rating, rapid: row.rapid_rating, blitz: row.blitz_rating, source: row.rating_source, asOf: row.rating_as_of },
    createdAt: row.created_at, updatedAt: row.updated_at, reservedUntil: row.reserved_until,
    payment: payment ? { id: payment.id, amount: payment.amount, method: payment.method, utr: payment.utr, status: payment.status, duplicateReference: Boolean(payment.duplicate_reference), exceptionCode: payment.exception_code, verifiedAmount: payment.verified_amount, reason: payment.reason, reviewedBy: payment.reviewed_by, reviewedAt: payment.reviewed_at, proofUrl: proof ? `/api/organiser/uploads/${proof.upload_key}` : '' } : null,
  }
}

function paymentReview(db, paymentId, action, input, actor) {
  const payment = db.prepare('SELECT * FROM payments WHERE id=?').get(paymentId)
  if (!payment) throw Object.assign(new Error('Payment review not found.'), { statusCode: 404 })
  const registration = db.prepare('SELECT * FROM registrations WHERE id=?').get(payment.registration_id)
  if (!registration) throw Object.assign(new Error('Registration not found.'), { statusCode: 404 })
  const reason = String(input.reason || '').trim().slice(0, 1000)
  if (action !== 'approve' && reason.length < 5) throw new Error('Record a clear reason of at least five characters.')
  if (action === 'approve' && payment.duplicate_reference && reason.length < 8) throw new Error('This UTR conflicts with another payment. Resolve it manually and record a reason of at least eight characters.')
  if (action === 'approve' && payment.exception_code && reason.length < 8) throw new Error('This payment has an exception. Review it and record a reason of at least eight characters.')
  if (action === 'approve' && registration.status === 'confirmed' && payment.status === 'verified') return { idempotent: true, registration: adminRegistration(db, registration.id) }
  if (action === 'approve' && !['submitted', 'conflict', 'correction-requested'].includes(payment.status)) throw Object.assign(new Error('Only a submitted receipt can be approved.'), { statusCode: 409 })
  if (action === 'approve' && payment.method !== 'free' && payment.method !== 'offline' && !payment.utr) throw Object.assign(new Error('A submitted payment reference is required before review.'), { statusCode: 409 })
  if (action === 'approve' && Number(input.verifiedAmount) !== payment.amount) throw new Error(`Verify the exact registered fee of ₹${payment.amount}.`)
  if (action === 'reverse' && payment.status !== 'verified') throw Object.assign(new Error('Only a verified payment can be reversed.'), { statusCode: 409 })
  const now = isoNow()
  db.exec('BEGIN IMMEDIATE')
  try {
    if (action === 'approve') {
      db.prepare("UPDATE payments SET status='verified',verified_amount=?,reason=?,reviewed_by=?,reviewed_at=?,updated_at=? WHERE id=? AND status IN ('submitted','conflict','correction-requested')")
        .run(payment.amount, reason, actor, now, now, payment.id)
      db.prepare("UPDATE registrations SET status='confirmed',eligibility_review=0,updated_at=? WHERE id=? AND status IN ('reserved','payment-review','correction-requested','eligibility-review')")
        .run(now, registration.id)
    } else if (action === 'correction') {
      db.prepare("UPDATE payments SET status='correction-requested',reason=?,reviewed_by=?,reviewed_at=?,updated_at=? WHERE id=?").run(reason, actor, now, now, payment.id)
      db.prepare("UPDATE registrations SET status='correction-requested',updated_at=? WHERE id=?").run(now, registration.id)
    } else if (action === 'reject') {
      db.prepare("UPDATE payments SET status='rejected',reason=?,reviewed_by=?,reviewed_at=?,updated_at=? WHERE id=?").run(reason, actor, now, now, payment.id)
      db.prepare("UPDATE registrations SET status='rejected',updated_at=? WHERE id=?").run(now, registration.id)
    } else if (action === 'reverse') {
      db.prepare("UPDATE payments SET status='reversed',reason=?,reviewed_by=?,reviewed_at=?,updated_at=? WHERE id=?").run(reason, actor, now, now, payment.id)
      db.prepare("UPDATE registrations SET status='withdrawn',updated_at=? WHERE id=?").run(now, registration.id)
    } else throw new Error('Review action is unsupported.')
    audit(db, actor, `payment-${action}`, 'registration', registration.id, reason, { paymentStatus: payment.status, registrationStatus: registration.status, amount: payment.amount }, { paymentStatus: action === 'approve' ? 'verified' : action === 'correction' ? 'correction-requested' : action === 'reject' ? 'rejected' : 'reversed', registrationStatus: action === 'approve' ? 'confirmed' : action === 'correction' ? 'correction-requested' : action === 'reject' ? 'rejected' : 'withdrawn', verifiedAmount: action === 'approve' ? payment.amount : null })
    db.exec('COMMIT')
  } catch (error) { db.exec('ROLLBACK'); throw error }
  return { idempotent: false, registration: adminRegistration(db, registration.id) }
}

function validateImportedRows(rows, groupName) {
  if (!Array.isArray(rows) || rows.length > 5000) throw new Error('The preview must contain no more than 5,000 player rows.')
  return rows.map((row, index) => {
    const name = String(row?.name || '').trim().slice(0, 120)
    if (!name) throw new Error(`Imported row ${index + 1} has no player name.`)
    const fideId = String(row.fideId || '').replace(/\D/g, '').slice(0, 12)
    const externalKey = String(row.externalKey || (fideId ? `fide:${fideId}` : `name:${registrationIdentity(name, 0, groupName)}:${index + 1}`)).slice(0, 180)
    const rating = row.rating == null || row.rating === '' ? null : Number(row.rating)
    if (rating != null && (!Number.isInteger(rating) || rating < 0 || rating > 4000)) throw new Error(`Imported rating on row ${index + 1} is invalid.`)
    const rank = row.rank == null || row.rank === '' ? null : Number(row.rank)
    const points = row.points == null || row.points === '' ? null : Number(row.points)
    if ((rank != null && (!Number.isInteger(rank) || rank < 1)) || (points != null && (!Number.isFinite(points) || points < 0))) throw new Error(`Imported result on row ${index + 1} is invalid.`)
    return { externalKey, name, fideId, rating, ratingKind: String(row.ratingKind || 'classical').slice(0, 40), title: String(row.title || '').trim().slice(0, 20), sex: ['male','female'].includes(String(row.sex || '').toLowerCase()) ? String(row.sex).toLowerCase() : '', club: String(row.club || '').trim().slice(0, 120), category: String(row.category || '').trim().slice(0, 80), rank, points, tieBreaks: Array.isArray(row.tieBreaks) ? row.tieBreaks.slice(0, 12) : [], raw: row.raw ?? {} }
  })
}

function persistImport(db, eventId, body, actor) {
  const event = getEvent(db, eventId)
  if (!event || ['archived', 'cancelled'].includes(event.status)) throw new Error('Choose a published or draft event that can receive import data.')
  const groupName = String(body.groupName || '').trim().slice(0, 80)
  if (!groupName) throw new Error('Choose a category group before saving the import.')
  const provider = ['chess-results', 'chess-com', 'file'].includes(body.provider) ? body.provider : ''
  if (!provider) throw new Error('The import provider is missing.')
  const sourceUrl = provider === 'file' ? '' : String(body.sourceUrl || '').trim()
  let providerId = String(body.providerId || '').slice(0, 160)
  if (provider !== 'file') {
    const parsed = parseTournamentUrl(sourceUrl)
    if ((provider === 'chess-results' && parsed.provider !== 'chess-results') || (provider === 'chess-com' && parsed.provider !== 'chess-com')) throw new Error('The saved source provider does not match its URL.')
    providerId = parsed.providerId
  }
  if (!providerId) throw new Error('The import needs a stable provider or file identifier.')
  const players = validateImportedRows(body.roster || body.players, groupName)
  if (!players.length) throw new Error('No player rows were found. Existing imports were kept.')
  const pairings = Array.isArray(body.pairings) ? body.pairings.slice(0, 5000) : []
  const standings = Array.isArray(body.standings) ? body.standings.slice(0, 10000) : players.filter(player => player.rank != null || player.points != null).map(player => ({ ...player, roundNumber: null }))
  const now = isoNow()
  db.exec('BEGIN IMMEDIATE')
  try {
    db.prepare(`INSERT INTO import_sources(tournament_id,provider,provider_id,group_name,source_url,last_success_at,last_attempt_at,last_error,last_imported_count,last_changed_count,found_json,missing_json,created_at)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(tournament_id,provider,provider_id,group_name) DO UPDATE SET source_url=excluded.source_url,last_success_at=excluded.last_success_at,last_attempt_at=excluded.last_attempt_at,last_error='',found_json=excluded.found_json,missing_json=excluded.missing_json`)
      .run(eventId,provider,providerId,groupName,sourceUrl,now,now,'',players.length,0,JSON.stringify(body.found || {}),JSON.stringify(body.missing || []),now)
    const source = db.prepare('SELECT id FROM import_sources WHERE tournament_id=? AND provider=? AND provider_id=? AND group_name=?').get(eventId,provider,providerId,groupName)
    let imported = 0, changed = 0
    const conflicts = []
    const upsert = db.prepare(`INSERT INTO imported_players(source_id,external_key,name,fide_id,title,rating,rating_kind,club,category,rank,points,tie_breaks_json,status,public_show_fide,source_updated_at,last_seen_at,payload_json,sex,public_show_sex)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?, 'review',0,?,?,?,?,0) ON CONFLICT(source_id,external_key) DO UPDATE SET name=excluded.name,fide_id=CASE WHEN excluded.fide_id!='' THEN excluded.fide_id ELSE imported_players.fide_id END,title=CASE WHEN excluded.title!='' THEN excluded.title ELSE imported_players.title END,rating=COALESCE(excluded.rating,imported_players.rating),rating_kind=CASE WHEN excluded.rating IS NOT NULL THEN excluded.rating_kind ELSE imported_players.rating_kind END,club=CASE WHEN excluded.club!='' THEN excluded.club ELSE imported_players.club END,category=CASE WHEN excluded.category!='' THEN excluded.category ELSE imported_players.category END,rank=COALESCE(excluded.rank,imported_players.rank),points=COALESCE(excluded.points,imported_players.points),tie_breaks_json=CASE WHEN excluded.tie_breaks_json!='[]' THEN excluded.tie_breaks_json ELSE imported_players.tie_breaks_json END,sex=CASE WHEN excluded.sex!='' THEN excluded.sex ELSE imported_players.sex END,source_updated_at=excluded.source_updated_at,last_seen_at=excluded.last_seen_at,payload_json=excluded.payload_json`)
    for (const player of players) {
      const previous = db.prepare('SELECT * FROM imported_players WHERE source_id=? AND external_key=?').get(source.id, player.externalKey)
      const match = player.fideId ? db.prepare("SELECT id,reference,player_name FROM registrations WHERE tournament_id=? AND fide_id=? AND status NOT IN ('withdrawn','rejected') LIMIT 2").all(eventId, player.fideId) : []
      if (match.length === 1) conflicts.push({ type: 'possible-fide-match', importedName: player.name, registrationId: match[0].id, reference: match[0].reference })
      else if (match.length > 1) conflicts.push({ type: 'multiple-fide-matches', importedName: player.name, fideId: player.fideId })
      const nameMatches = !player.fideId ? db.prepare("SELECT id,reference,player_name FROM registrations WHERE tournament_id=? AND lower(player_name)=lower(?) AND status NOT IN ('withdrawn','rejected') LIMIT 2").all(eventId, player.name) : []
      if (nameMatches.length) conflicts.push({ type: nameMatches.length > 1 ? 'multiple-name-matches' : 'possible-name-match', importedName: player.name, registrationId: nameMatches.length === 1 ? nameMatches[0].id : null, reference: nameMatches.length === 1 ? nameMatches[0].reference : '' })
      const payload = JSON.stringify(player)
      if (!previous) imported++
      else if (previous.payload_json !== payload) changed++
      upsert.run(source.id,player.externalKey,player.name,player.fideId,player.title,player.rating,player.ratingKind,player.club,player.category,player.rank,player.points,JSON.stringify(player.tieBreaks),now,now,payload,player.sex)
    }
    if (pairings.length || body.pairingsComplete === true) {
      db.prepare('DELETE FROM pairing_results WHERE tournament_id=? AND source_id=?').run(eventId, source.id)
      const addPairing = db.prepare('INSERT INTO pairing_results(tournament_id,source_id,group_name,round_number,board_number,white_name,black_name,result,white_points,black_points,source_key,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)')
      for (const [index, row] of pairings.entries()) {
      const round = Number(row.roundNumber || row.round || 0)
      if (!Number.isInteger(round) || round < 1 || round > 30) continue
      const board = Number(row.board || row.boardNumber || 0) || null
      const white = String(row.white || '').trim().slice(0, 120)
      const black = String(row.black || '').trim().slice(0, 120)
      if (!white && !black) continue
      const sourceKey = `${round}:${board || index + 1}:${registrationIdentity(white, 0, black)}`
      addPairing.run(eventId,source.id,groupName,round,board,white,black,String(row.result || '').slice(0, 30),row.whitePoints ?? null,row.blackPoints ?? null,sourceKey,now)
      }
    }
    if (standings.length || body.standingsComplete === true) {
      db.prepare('DELETE FROM standings WHERE tournament_id=? AND source_id=?').run(eventId, source.id)
      const addStanding = db.prepare('INSERT INTO standings(tournament_id,source_id,group_name,round_number,rank,player_name,fide_id,points,tie_breaks_json,source_key,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)')
      for (const [index, row] of standings.entries()) {
      const round = Number(row.roundNumber || 0) || null
      const rank = Number(row.rank || 0) || null
      addStanding.run(eventId,source.id,groupName,round,rank,String(row.name || row.player || '').slice(0, 120),String(row.fideId || '').replace(/\D/g,'').slice(0,12),row.points ?? null,JSON.stringify(row.tieBreaks || []),String(row.externalKey || `${groupName}:${round || 0}:${index}`),now)
      }
    }
    db.prepare('UPDATE import_sources SET last_imported_count=?,last_changed_count=? WHERE id=?').run(imported, changed, source.id)
    const conflictsJson = JSON.stringify(conflicts)
    db.prepare('INSERT INTO import_history(source_id,tournament_id,group_name,provider,source_url,outcome,imported_rows,changed_rows,conflicts_json,failures_json,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)')
      .run(source.id,eventId,groupName,provider,sourceUrl,conflicts.length ? 'imported-with-conflicts' : 'imported',imported,changed,conflictsJson,'[]',now)
    const sourceRows = db.prepare('SELECT group_name,source_url,provider,last_success_at FROM import_sources WHERE tournament_id=? ORDER BY group_name').all(eventId).map(source => ({ groupName: source.group_name, url: source.source_url, provider: source.provider, last_success_at: source.last_success_at }))
    const existingResults = JSON.parse(event.results_json || '{}')
    db.prepare('UPDATE tournaments SET results_json=?,updated_at=? WHERE id=?').run(JSON.stringify({ ...existingResults, sources: sourceRows, lastUpdated: now, standingsAvailable: standings.length > 0 }), now, eventId)
    audit(db, actor, 'import-merged', 'tournament', eventId, '', {}, { source: provider, groupName, imported, changed, conflicts: conflicts.length })
    db.exec('COMMIT')
    return { sourceId: Number(source.id), imported, changed, conflicts, rosterCount: players.length }
  } catch (error) { db.exec('ROLLBACK'); throw error }
}

export function tournamentApi(root) {
  let db
  const organiserLoginAttempts = new Map()
  function database() { return db ??= openDatabase(root) }
  const handler = (req, res, next) => {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`)
    if (!url.pathname.startsWith('/api/')) return next()
    const method = req.method || 'GET'
    if (method === 'GET' && url.pathname === '/api/health') {
      try {
        database().prepare('SELECT 1 AS ok').get()
        const hasStorageCredentials = Boolean(process.env.SUPABASE_URL && (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY))
        return json(res, 200, { ok: true, database: process.env.DATABASE_URL ? 'postgres' : 'sqlite', uploads: process.env.DATABASE_URL ? hasStorageCredentials ? 'supabase' : 'unconfigured' : 'local' })
      } catch {
        return json(res, 503, { ok: false, database: 'unavailable' })
      }
    }
    const readBody = (limit = 200_000) => new Promise((resolve, reject) => {
      const chunks = []
      let size = 0
      let exceeded = false
      req.on('data', chunk => {
        if (exceeded) return
        size += chunk.length
        if (size > limit) { exceeded = true; chunks.length = 0; return }
        chunks.push(chunk)
      })
      req.on('end', () => {
        if (exceeded) return reject(new Error('Request body exceeds the upload limit.'))
        try { const raw = Buffer.concat(chunks).toString('utf8'); resolve(raw ? JSON.parse(raw) : {}) }
        catch { reject(new Error('Request body must be valid JSON.')) }
      })
      req.on('error', reject)
    })
    const token = /(?:^|; )mathura_session=([^;]+)/.exec(req.headers.cookie || '')?.[1]
    const tokenHash = token ? createHash('sha256').update(token).digest('hex') : ''
    const session = tokenHash ? database().prepare('SELECT expires_at FROM organiser_sessions WHERE token_hash = ?').get(tokenHash) : null
    const authorised = Boolean(session && Date.parse(session.expires_at) > Date.now())
    if (session && !authorised) database().prepare('DELETE FROM organiser_sessions WHERE token_hash = ?').run(tokenHash)
    const requireOrganiser = () => {
      if (!authorised) { json(res, 401, { error: 'Sign in as an organiser to continue.' }); return false }
      return true
    }
    const sameOrigin = () => {
      const origin = req.headers.origin
      return !origin || origin === `http://${req.headers.host}` || origin === `https://${req.headers.host}`
    }
    void (async () => {
      try {
        if (method === 'GET' && url.pathname === '/api/events') return json(res, 200, { events: allEvents(database(), true) })
        const publicEventMatch = method === 'GET' && /^\/api\/events\/([a-z0-9-]+)$/.exec(url.pathname)
        if (publicEventMatch) {
          const record = getEventBySlug(database(), publicEventMatch[1])
          if (!record || ['draft', 'archived'].includes(record.status)) return json(res, 404, { error: 'Event not found.' })
          const roster = publicPlayers(database(), record.id, fromRow(record).categories)
          return json(res, 200, { event: publicEvent(database(), record, roster), players: roster })
        }
        const playerListMatch = method === 'GET' && /^\/api\/events\/([a-z0-9-]+)\/players$/.exec(url.pathname)
        if (playerListMatch) {
          const record = getEventBySlug(database(), playerListMatch[1])
          if (!record || ['draft', 'archived'].includes(record.status)) return json(res, 404, { error: 'Event not found.' })
          const query = url.searchParams
          const roster = publicPlayers(database(), record.id, fromRow(record).categories)
          let players = roster
          const group = query.get('group')
          const search = (query.get('search') || '').trim().toLowerCase().slice(0, 80)
          if (group) players = players.filter(player => player.group === group)
          if (search) players = players.filter(player => player.name.toLowerCase().includes(search) || player.title.toLowerCase().includes(search) || player.club.toLowerCase().includes(search))
          if (query.get('sort') === 'rating') players.sort((left, right) => (right.ratings?.standard ?? right.ratings?.rapid ?? right.ratings?.blitz ?? -1) - (left.ratings?.standard ?? left.ratings?.rapid ?? left.ratings?.blitz ?? -1))
          return json(res, 200, { count: roster.length, players: players.slice(0, 500) })
        }
        const resultsMatch = method === 'GET' && /^\/api\/events\/([a-z0-9-]+)\/results$/.exec(url.pathname)
        if (resultsMatch) {
          const record = getEventBySlug(database(), resultsMatch[1])
          if (!record || ['draft', 'archived'].includes(record.status)) return json(res, 404, { error: 'Event not found.' })
          const group = url.searchParams.get('group') || ''
          const round = Number(url.searchParams.get('round') || 0)
          const sources = database().prepare('SELECT provider,provider_id,group_name,source_url,last_success_at FROM import_sources WHERE tournament_id=? ORDER BY group_name').all(record.id)
          const groups = [...new Set([...sources.map(source => source.group_name), ...database().prepare('SELECT DISTINCT group_name FROM standings WHERE tournament_id=?').all(record.id).map(row => row.group_name), ...database().prepare('SELECT DISTINCT group_name FROM pairing_results WHERE tournament_id=?').all(record.id).map(row => row.group_name)])]
          const selectedGroup = group || groups[0] || ''
          const rounds = database().prepare('SELECT DISTINCT round_number AS value FROM pairing_results WHERE tournament_id=? AND group_name=? ORDER BY round_number').all(record.id, selectedGroup).map(row => row.value)
          const selectedRound = round || rounds.at(-1) || 0
          const standings = database().prepare('SELECT rank,player_name,fide_id,points,tie_breaks_json FROM standings WHERE tournament_id=? AND group_name=? AND (round_number=? OR round_number IS NULL) ORDER BY COALESCE(rank,999999),player_name COLLATE NOCASE LIMIT 1000').all(record.id, selectedGroup, selectedRound).map(row => ({ rank: row.rank, name: row.player_name, fideId: row.fide_id, points: row.points, tieBreaks: JSON.parse(row.tie_breaks_json || '[]') }))
          const pairings = database().prepare('SELECT round_number,board_number,white_name,black_name,result FROM pairing_results WHERE tournament_id=? AND group_name=? AND round_number=? ORDER BY board_number LIMIT 1000').all(record.id, selectedGroup, selectedRound).map(row => ({ round: row.round_number, board: row.board_number, white: row.white_name, black: row.black_name, result: row.result }))
          const lastUpdated = database().prepare('SELECT MAX(updated_at) AS value FROM pairing_results WHERE tournament_id=? AND group_name=?').get(record.id, selectedGroup).value || sources.find(source => source.group_name === selectedGroup)?.last_success_at || ''
          return json(res, 200, { groups, rounds, selectedGroup, selectedRound, standings, pairings, sources: sources.filter(source => !selectedGroup || source.group_name === selectedGroup), lastUpdated })
        }
        const brochureMatch = method === 'GET' && /^\/api\/public\/files\/(up_[A-Za-z0-9_-]+)$/.exec(url.pathname)
        if (brochureMatch) {
          const found = readUpload(root, database(), brochureMatch[1], 'brochure')
          if (!found) return json(res, 404, { error: 'Brochure unavailable.' })
          const banner = optimizedPublicBanner(brochureMatch[1], found.buffer, found.upload.mime_type)
          return sendUpload(res, banner.buffer, banner.mimeType, 'tournament-upload', 'public, max-age=31536000, immutable')
        }
        const qrMatch = method === 'GET' && /^\/api\/events\/([a-z0-9-]+)\/payment-qr$/.exec(url.pathname)
        if (qrMatch) {
          const record = getEventBySlug(database(), qrMatch[1])
          if (!record || ['draft', 'archived'].includes(record.status)) return json(res, 404, { error: 'Event payment details unavailable.' })
          const event = fromRow(record)
          if (!registrationIsOpen(event) || event.registrationMode !== 'native' || !event.payment.qrUploadKey) return json(res, 404, { error: 'Event payment details unavailable.' })
          if (event.payment.qrMode !== 'custom') return res.writeHead(302, { location: defaultPayment.qrUrl, 'cache-control': 'no-cache' }).end()
          const found = readUpload(root, database(), event.payment.qrUploadKey, 'payment-qr')
          if (!found) return json(res, 404, { error: 'Event payment QR unavailable.' })
          return sendUpload(res, found.buffer, found.upload.mime_type, 'event-payment-qr')
        }
        const statusMatch = /^\/api\/registration-status\/([A-Za-z0-9_-]+)(?:\/(payment|proof))?$/.exec(url.pathname)
        if (statusMatch && method === 'GET' && !statusMatch[2]) {
          const registration = tokenRegistration(database(), statusMatch[1])
          if (!registration) return json(res, 404, { error: 'Private entry status link not found.' })
          const event = database().prepare('SELECT name,fee,starts,status FROM tournaments WHERE id=?').get(registration.tournament_id)
          if (!event) return json(res, 404, { error: 'Entry status unavailable.' })
          const paymentRecord = paymentByRegistration(database(), registration.id)
          return json(res, 200, { ...statusForRegistration(registration, paymentRecord?.method), event: { name: event.name, starts: event.starts }, amount: paymentRecord?.amount ?? 0, paymentMethod: paymentRecord?.method ?? '', registration: { playerName: registration.player_name, age: registration.age_at_cutoff, dateOfBirth: registration.date_of_birth, ageGroup: registration.age_group, phone: registration.guardian_phone, fideId: registration.fide_id, aicfId: registration.aicf_id, address: registration.address, sex: registration.sex } })
        }
        if (statusMatch && method === 'POST' && statusMatch[2] === 'payment') {
          const registration = tokenRegistration(database(), statusMatch[1])
          if (!registration) return json(res, 404, { error: 'Private entry status link not found.' })
          if (!['reserved', 'correction-requested'].includes(registration.status)) return json(res, 409, { error: 'This entry is not accepting a payment reference update.' })
          const body = await readBody(20_000)
          const utr = String(body.utr || '').trim().replace(/\s+/g, '').slice(0, 50)
          if (!/^[a-z\d-]{6,50}$/i.test(utr)) return json(res, 400, { error: 'Enter a UPI transaction reference with 6–50 letters or numbers.' })
          const normalized = utr.toUpperCase()
          const paymentRecord = paymentByRegistration(database(), registration.id)
          if (!paymentRecord) return json(res, 409, { error: 'Payment details are not ready. Contact the organiser.' })
          const event = fromRow(getEvent(database(), registration.tournament_id))
          const expired = registration.reserved_until && Date.parse(registration.reserved_until) <= Date.now()
          const cutoffPassed = Boolean((event.registrationDeadline && Date.parse(event.registrationDeadline) <= Date.now()) || Date.parse(event.starts) <= Date.now())
          const late = Boolean(expired || cutoffPassed)
          const capacityException = Boolean(late && event.capacity != null && activeCount(database(), event.id) >= event.capacity)
          const now = isoNow()
          database().exec('BEGIN IMMEDIATE')
          try {
            const duplicate = database().prepare("SELECT id FROM payments WHERE utr_normalized=? AND id!=? AND status NOT IN ('rejected','reversed')").get(normalized, paymentRecord.id)
            database().prepare('UPDATE payments SET utr=?,utr_normalized=?,status=?,duplicate_reference=?,exception_code=?,updated_at=? WHERE id=?')
              .run(utr, normalized, duplicate ? 'conflict' : 'submitted', duplicate ? 1 : 0, capacityException ? 'full-capacity-exception' : late ? 'late-payment' : duplicate ? 'duplicate-utr' : '', now, paymentRecord.id)
            database().prepare("UPDATE registrations SET status='payment-review',reserved_until=?,updated_at=? WHERE id=?")
              .run(late ? registration.reserved_until : new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(), now, registration.id)
            audit(database(), `entrant:${registration.reference}`, 'payment-reference-submitted', 'registration', registration.id, '', { status: registration.status }, { status: 'payment-review', duplicateReference: Boolean(duplicate), late: Boolean(late) })
            var duplicateReference = Boolean(duplicate)
            database().exec('COMMIT')
          } catch (error) { database().exec('ROLLBACK'); throw error }
          const updated = database().prepare('SELECT * FROM registrations WHERE id=?').get(registration.id)
          return json(res, 200, { ...statusForRegistration(updated), warning: duplicateReference ? 'This reference matches another submitted payment and has been sent for manual review.' : capacityException ? 'The reservation expired and capacity is full. The organiser must resolve the exception; do not pay again.' : late ? 'The registration cutoff passed. The organiser will check the actual receipt; do not pay again.' : '' })
        }
        if (statusMatch && method === 'POST' && statusMatch[2] === 'proof') {
          const registration = tokenRegistration(database(), statusMatch[1])
          if (!registration) return json(res, 404, { error: 'Private entry status link not found.' })
          if (!['payment-review', 'correction-requested'].includes(registration.status)) return json(res, 409, { error: 'This entry is not accepting a payment screenshot.' })
          const body = await readBody(9 * 1024 * 1024)
          const file = decodeBase64(body.dataBase64, 6 * 1024 * 1024, 'Payment screenshot')
          const paymentRecord = paymentByRegistration(database(), registration.id)
          if (!paymentRecord || !paymentRecord.utr) return json(res, 409, { error: 'Submit the payment reference first. A screenshot alone cannot verify payment.' })
          const saved = saveUpload(root, database(), 'payment-proof', file, { registrationId: registration.id })
          if (paymentRecord.proof_upload_id) {
            const old = database().prepare('SELECT upload_key FROM uploads WHERE id=?').get(paymentRecord.proof_upload_id)
            if (old) removeUpload(root, database(), old.upload_key)
          }
          database().prepare('UPDATE payments SET proof_upload_id=?,updated_at=? WHERE id=?').run(saved.id, isoNow(), paymentRecord.id)
          audit(database(), `entrant:${registration.reference}`, 'payment-proof-uploaded', 'registration', registration.id, '', {}, { uploadKey: saved.uploadKey })
          return json(res, 201, { ...statusForRegistration(registration), proofUploaded: true, message: 'Screenshot saved privately for organiser review. Do not pay again.' })
        }
        const registerMatch = method === 'POST' && /^\/api\/events\/([a-z0-9-]+)\/registrations$/.exec(url.pathname)
        if (registerMatch) {
          if (!requestRateLimit(req)) return json(res, 429, { error: 'Too many entry attempts. Please wait and try again.' })
          const record = getEventBySlug(database(), registerMatch[1])
          if (!record || ['draft', 'archived'].includes(record.status)) return json(res, 404, { error: 'Event unavailable.' })
          const body = await readBody(30_000)
          const result = registerNative(database(), record, body)
          return json(res, result.idempotent ? 200 : 201, { ...statusForRegistration(result.row, result.event.fee > 0 ? 'upi' : 'free'), statusToken: result.statusToken, event: { name: result.event.name, starts: result.event.starts, fee: result.event.fee }, payment: result.event.fee > 0 ? { payeeName: result.event.payment.payeeName, upiId: result.event.payment.upiId, qrUrl: result.event.payment.qrUrl, amount: result.event.fee } : null, eligibilityReview: Boolean(result.row.eligibility_review) })
        }
        if (url.pathname === '/api/organiser/login' && method === 'POST') {
          const password = process.env.ORGANISER_PASSWORD
          if (!password || password.length < 24) return json(res, 503, { error: 'Organiser sign-in is unavailable until a unique password of at least 24 characters is configured on the server.' })
          const clientKey = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown').split(',')[0].trim()
          const attempt = organiserLoginAttempts.get(clientKey)
          const nowMs = Date.now()
          if (attempt && attempt.resetAt > nowMs && attempt.count >= 5) return json(res, 429, { error: 'Too many sign-in attempts. Try again in 15 minutes.' })
          const body = await readBody()
          if (!secureEqual(body.password || '', password)) {
            const next = !attempt || attempt.resetAt <= nowMs ? { count: 1, resetAt: nowMs + 15 * 60 * 1000 } : { ...attempt, count: attempt.count + 1 }
            organiserLoginAttempts.set(clientKey, next)
            return json(res, next.count >= 5 ? 429 : 401, { error: next.count >= 5 ? 'Too many sign-in attempts. Try again in 15 minutes.' : 'The password was not accepted.' })
          }
          organiserLoginAttempts.delete(clientKey)
          const session = randomBytes(32).toString('base64url')
          const created = new Date()
          const expires = new Date(created.getTime() + 8 * 60 * 60 * 1000)
          // A password rotation takes effect immediately for every previously
          // issued organiser session. The new session is created below.
          database().prepare('DELETE FROM organiser_sessions').run()
          database().prepare('INSERT INTO organiser_sessions(token_hash, created_at, expires_at) VALUES(?,?,?)').run(createHash('sha256').update(session).digest('hex'), created.toISOString(), expires.toISOString())
          const secure = req.socket.encrypted || req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : ''
          res.setHeader('set-cookie', `mathura_session=${session}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800${secure}`)
          return json(res, 200, { ok: true })
        }
        if (url.pathname === '/api/organiser/logout' && method === 'POST') {
          if (tokenHash) database().prepare('DELETE FROM organiser_sessions WHERE token_hash = ?').run(tokenHash)
          res.setHeader('set-cookie', 'mathura_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0')
          return json(res, 200, { ok: true })
        }
        if (method === 'GET' && url.pathname === '/api/organiser/session') return json(res, 200, { authenticated: authorised, configured: String(process.env.ORGANISER_PASSWORD || '').length >= 24 })
        if (!url.pathname.startsWith('/api/organiser/')) return json(res, 404, { error: 'API route not found.' })
        if (!requireOrganiser()) return
        if (!sameOrigin()) return json(res, 403, { error: 'Cross-origin requests are not allowed.' })
        const actor = 'organiser'
        if (method === 'GET' && url.pathname === '/api/organiser/dashboard') {
          const eventId = Number(url.searchParams.get('eventId') || 0) || null
          return json(res, 200, { ...paymentStats(database(), eventId), eventCount: database().prepare("SELECT COUNT(*) AS count FROM tournaments WHERE status != 'archived'").get().count,
            paymentReviewCount: database().prepare("SELECT COUNT(*) AS count FROM payments WHERE status IN ('submitted','conflict','correction-requested')").get().count })
        }
        if (method === 'GET' && url.pathname === '/api/organiser/events') return json(res, 200, { events: allEvents(database()) })
        const exportEvent = method === 'GET' && /^\/api\/organiser\/events\/(\d+)\/export\.json$/.exec(url.pathname)
        if (exportEvent) {
          const eventId = Number(exportEvent[1])
          const event = getEvent(database(), eventId)
          if (!event) return json(res, 404, { error: 'Event not found.' })
          const db = database()
          const exported = {
            format: 'mathura-tournament-export',
            version: 1,
            exportedAt: new Date().toISOString(),
            event: fromRow(event),
            registrations: db.prepare('SELECT * FROM registrations WHERE tournament_id=? ORDER BY created_at,id').all(eventId),
            payments: db.prepare('SELECT p.* FROM payments p JOIN registrations r ON r.id=p.registration_id WHERE r.tournament_id=? ORDER BY p.created_at,p.id').all(eventId),
            importSources: db.prepare('SELECT * FROM import_sources WHERE tournament_id=? ORDER BY id').all(eventId),
            importedPlayers: db.prepare('SELECT ip.* FROM imported_players ip JOIN import_sources s ON s.id=ip.source_id WHERE s.tournament_id=? ORDER BY ip.source_id,ip.id').all(eventId),
            pairings: db.prepare('SELECT * FROM pairing_results WHERE tournament_id=? ORDER BY group_name,round_number,board_number').all(eventId),
            standings: db.prepare('SELECT * FROM standings WHERE tournament_id=? ORDER BY group_name,round_number,rank').all(eventId),
            importHistory: db.prepare('SELECT * FROM import_history WHERE tournament_id=? ORDER BY id').all(eventId),
            registrationRevisions: db.prepare('SELECT rr.* FROM registration_revisions rr JOIN registrations r ON r.id=rr.registration_id WHERE r.tournament_id=? ORDER BY rr.id').all(eventId),
            auditLog: db.prepare(`SELECT * FROM audit_log WHERE
              (subject_type='tournament' AND subject_id=?) OR
              (subject_type='registration' AND subject_id IN (SELECT CAST(id AS TEXT) FROM registrations WHERE tournament_id=?)) OR
              (subject_type='imported-player' AND subject_id IN (SELECT CAST(ip.id AS TEXT) FROM imported_players ip JOIN import_sources s ON s.id=ip.source_id WHERE s.tournament_id=?))
              ORDER BY id`).all(String(eventId),eventId,eventId),
            uploads: db.prepare('SELECT upload_key,kind,storage_name,mime_type,byte_size,sha256,tournament_id,registration_id,created_at,deleted_at FROM uploads WHERE tournament_id=? OR registration_id IN (SELECT id FROM registrations WHERE tournament_id=?) ORDER BY id').all(eventId,eventId),
          }
          const body = JSON.stringify(exported, null, 2)
          res.statusCode = 200
          res.setHeader('content-type', 'application/json; charset=utf-8')
          res.setHeader('content-disposition', `attachment; filename="mathura-${event.slug}-export.json"`)
          res.setHeader('cache-control', 'private, no-store')
          res.setHeader('content-length', Buffer.byteLength(body))
          res.end(body)
          return
        }
        if (method === 'GET' && url.pathname === '/api/organiser/registrations') {
          const eventId = Number(url.searchParams.get('eventId') || 0) || null
          const status = url.searchParams.get('status') || ''
          const group = (url.searchParams.get('group') || '').slice(0, 80)
          const search = (url.searchParams.get('search') || '').trim().slice(0, 100)
          const rows = database().prepare(`SELECT id FROM registrations WHERE (? IS NULL OR tournament_id=?) AND (?='' OR status=?) AND (?='' OR age_group=?)
            AND (?='' OR player_name LIKE '%'||?||'%' OR guardian_phone LIKE '%'||?||'%' OR fide_id LIKE '%'||?||'%' OR reference LIKE '%'||?||'%')
            ORDER BY created_at DESC LIMIT 500`).all(eventId,eventId,status,status,group,group,search,search,search,search,search)
          return json(res, 200, { registrations: rows.map(row => adminRegistration(database(), row.id)) })
        }
        if (method === 'GET' && url.pathname === '/api/organiser/payments') {
          const eventId = Number(url.searchParams.get('eventId') || 0) || null
          const rows = database().prepare(`SELECT p.id FROM payments p JOIN registrations r ON r.id=p.registration_id
            WHERE p.status IN ('submitted','conflict','correction-requested','verified') AND (? IS NULL OR r.tournament_id=?) ORDER BY CASE p.status WHEN 'verified' THEN 1 ELSE 0 END,p.created_at ASC LIMIT 500`).all(eventId,eventId)
          return json(res, 200, { payments: rows.map(row => adminRegistration(database(), database().prepare('SELECT registration_id FROM payments WHERE id=?').get(row.id).registration_id)) })
        }
        const paymentReviewMatch = /^\/api\/organiser\/payments\/(\d+)\/(approve|correction|reject|reverse)$/.exec(url.pathname)
        if (method === 'POST' && paymentReviewMatch) {
          const body = await readBody(30_000)
          const result = paymentReview(database(), Number(paymentReviewMatch[1]), paymentReviewMatch[2], body, actor)
          return json(res, 200, { ...result, dashboard: paymentStats(database(), result.registration.tournamentId) })
        }
        const reviseMatch = /^\/api\/organiser\/registrations\/(\d+)\/revise$/.exec(url.pathname)
        if (method === 'POST' && reviseMatch) {
          const id = Number(reviseMatch[1])
          const current = database().prepare('SELECT * FROM registrations WHERE id=?').get(id)
          if (!current) return json(res, 404, { error: 'Registration not found.' })
          const body = await readBody(30_000)
          const reason = String(body.reason || '').trim()
          if (reason.length < 5) return json(res, 400, { error: 'Add a reason for the correction.' })
          const numberValue = (key, column) => body[key] === undefined ? current[column] == null ? null : Number(current[column]) : body[key] === '' || body[key] == null ? null : Number(body[key])
          const dateOfBirth = String(body.dateOfBirth ?? current.date_of_birth).trim()
          const tournament = fromRow(getEvent(database(), current.tournament_id))
          const next = { playerName: String(body.playerName ?? current.player_name).trim().slice(0, 80), dateOfBirth, age: dateOfBirth && body.age === undefined ? ageAtDateOfBirth(dateOfBirth, tournament.eligibilityCutoff || tournament.starts) : Number(body.age ?? current.age_at_cutoff), ageGroup: String(body.ageGroup ?? current.age_group).trim().slice(0, 80), phone: normalizeIndianPhone(body.phone ?? current.guardian_phone), fideId: String(body.fideId ?? current.fide_id).replace(/\D/g, '').slice(0, 12), aicfId: String(body.aicfId ?? current.aicf_id).trim().slice(0, 60), address: String(body.address ?? current.address).trim().slice(0, 500), sex: ['male','female','prefer not to say'].includes(String(body.sex ?? current.sex).toLowerCase()) ? String(body.sex ?? current.sex).toLowerCase() : '', publicOptIn: body.publicOptIn == null ? Boolean(current.public_opt_in) : body.publicOptIn === true, publicName: String(body.publicName ?? current.public_name).trim().slice(0, 80), standardRating: numberValue('standardRating','standard_rating'), rapidRating: numberValue('rapidRating','rapid_rating'), blitzRating: numberValue('blitzRating','blitz_rating'), ratingSource: String(body.ratingSource ?? current.rating_source).trim().slice(0, 120), ratingAsOf: String(body.ratingAsOf ?? current.rating_as_of).trim().slice(0, 40) }
          if (dateOfBirth && !Number.isInteger(ageAtDateOfBirth(dateOfBirth, tournament.eligibilityCutoff || tournament.starts))) return json(res, 400, { error: 'Corrected date of birth is invalid.' })
          if (next.playerName.length < 2 || !Number.isInteger(next.age) || next.age < 0 || next.age > 120 || (next.phone && !phoneIsValid(next.phone))) return json(res, 400, { error: 'Corrected player details are invalid.' })
          if (![next.standardRating,next.rapidRating,next.blitzRating].every(value=>value==null||(Number.isInteger(value)&&value>=0&&value<=4000)) || (next.ratingAsOf && Number.isNaN(Date.parse(next.ratingAsOf)))) return json(res, 400, { error: 'Rating snapshot values, source and date are invalid.' })
          if (!tournament.categories.some(category=>category.ages.includes(next.ageGroup))) return json(res, 400, { error: 'Choose an age group from this tournament.' })
          const identityKey = registrationIdentity(next.playerName, next.age, next.ageGroup)
          const duplicate = database().prepare("SELECT id FROM registrations WHERE tournament_id=? AND identity_key=? AND id!=? AND status NOT IN ('withdrawn','rejected') LIMIT 1").get(current.tournament_id, identityKey, id)
          if (duplicate) return json(res, 409, { error: 'Another active entry already uses those player details.' })
          const before = { playerName: current.player_name, age: current.age_at_cutoff, dateOfBirth: current.date_of_birth, ageGroup: current.age_group, phone: current.guardian_phone, fideId: current.fide_id, aicfId: current.aicf_id, address: current.address, sex: current.sex, publicOptIn: Boolean(current.public_opt_in), publicName: current.public_name, ratings:{standard:current.standard_rating,rapid:current.rapid_rating,blitz:current.blitz_rating,source:current.rating_source,asOf:current.rating_as_of} }
          const now = isoNow()
          database().exec('BEGIN IMMEDIATE')
          try {
            database().prepare('INSERT INTO registration_revisions(registration_id,actor,reason,previous_json,next_json,created_at) VALUES(?,?,?,?,?,?)').run(id, actor, reason, JSON.stringify(before), JSON.stringify(next), now)
            database().prepare('UPDATE registrations SET player_name=?,age_at_cutoff=?,date_of_birth=?,age_group=?,guardian_phone=?,fide_id=?,aicf_id=?,address=?,sex=?,public_opt_in=?,public_name=?,public_show_fide=?,public_show_aicf=?,public_show_sex=?,standard_rating=?,rapid_rating=?,blitz_rating=?,rating_source=?,rating_as_of=?,identity_key=?,updated_at=? WHERE id=?').run(next.playerName,next.age,next.dateOfBirth,next.ageGroup,next.phone,next.fideId,next.aicfId,next.address,next.sex,next.publicOptIn?1:0,next.publicOptIn?next.publicName:'',next.publicOptIn&&Boolean(next.fideId)?1:0,next.publicOptIn&&Boolean(next.aicfId)?1:0,next.publicOptIn&&Boolean(next.sex)&&next.sex!=='prefer not to say'?1:0,next.standardRating,next.rapidRating,next.blitzRating,next.ratingSource,next.ratingAsOf,identityKey,now,id)
            audit(database(), actor, 'registration-corrected', 'registration', id, reason, before, next)
            database().exec('COMMIT')
          } catch (error) { database().exec('ROLLBACK'); throw error }
          return json(res, 200, { registration: adminRegistration(database(), id), revisions: database().prepare('SELECT actor,reason,previous_json,next_json,created_at FROM registration_revisions WHERE registration_id=? ORDER BY id DESC').all(id) })
        }
        const deleteDataMatch = /^\/api\/organiser\/registrations\/(\d+)\/delete-data$/.exec(url.pathname)
        if (method === 'POST' && deleteDataMatch) {
          const id = Number(deleteDataMatch[1])
          const current = database().prepare('SELECT * FROM registrations WHERE id=?').get(id)
          if (!current) return json(res, 404, { error: 'Registration not found.' })
          const body = await readBody(10_000)
          const reason = String(body.reason || '').trim()
          if (reason.length < 5) return json(res, 400, { error: 'Record why personal data is being deleted.' })
          const payment = paymentByRegistration(database(), id)
          const proof = payment?.proof_upload_id ? database().prepare('SELECT upload_key FROM uploads WHERE id=?').get(payment.proof_upload_id) : null
          database().exec('BEGIN IMMEDIATE')
          try {
            database().prepare("UPDATE imported_players SET status='ignored',linked_registration_id=NULL WHERE linked_registration_id=?").run(id)
            database().prepare("UPDATE registrations SET player_name='[deleted]',age_at_cutoff=0,date_of_birth='',age_group='',guardian_phone='',fide_id='',aicf_id='',address='',sex='',club='',title='',standard_rating=NULL,rapid_rating=NULL,blitz_rating=NULL,rating_source='',rating_as_of='',guardian_approved=0,public_opt_in=0,public_name='',public_show_fide=0,public_show_aicf=0,public_show_sex=0,public_show_club=0,status='withdrawn',status_token_hash=?,updated_at=? WHERE id=?").run(createHash('sha256').update(randomBytes(32)).digest('hex'),isoNow(),id)
            if (payment) database().prepare("UPDATE payments SET utr='',utr_normalized='',reason='Personal data deleted',proof_upload_id=NULL,updated_at=? WHERE id=?").run(isoNow(), payment.id)
            database().prepare('DELETE FROM registration_revisions WHERE registration_id=?').run(id)
            audit(database(), actor, 'registration-personal-data-deleted', 'registration', id, reason, { personalData: 'present' }, { personalData: 'deleted' })
            database().exec('COMMIT')
          } catch (error) { database().exec('ROLLBACK'); throw error }
          if (proof) removeUpload(root, database(), proof.upload_key)
          return json(res, 200, { ok: true })
        }
        const offlineMatch = method === 'POST' && /^\/api\/organiser\/events\/(\d+)\/offline-registration$/.exec(url.pathname)
        if (offlineMatch) {
          const eventRow = getEvent(database(), Number(offlineMatch[1]))
          if (!eventRow || ['draft','archived','cancelled'].includes(eventRow.status)) return json(res, 404, { error: 'Event unavailable.' })
          const body = await readBody(30_000)
          const reason = String(body.reason || '').trim()
          if (reason.length < 5) return json(res, 400, { error: 'Record why this walk-in or offline payment was added.' })
          const event = fromRow(eventRow)
          const playerName = String(body.playerName || '').trim().replace(/\s+/g, ' ')
          const age = Number(body.ageAtCutoff)
          const ageGroup = String(body.ageGroup || '').trim()
          if (playerName.length < 2 || !Number.isInteger(age) || age < 0 || age > 120 || !event.categories.some(category => category.ages.includes(ageGroup))) return json(res, 400, { error: 'Enter a valid name, age and age group.' })
          const phone = body.phone ? normalizeIndianPhone(body.phone) : ''
          if (phone && !phoneIsValid(phone)) return json(res, 400, { error: 'Enter a valid Indian phone number or leave it blank.' })
          if (body.amount != null && body.amount !== '' && Number(body.amount) !== event.fee) return json(res, 400, { error: `The offline receipt must match the event fee of ₹${event.fee}.` })
          const now = isoNow()
          const reference = entryReference()
          const sourceKey = `offline:${randomBytes(16).toString('hex')}`
          database().exec('BEGIN IMMEDIATE')
          try {
            if (event.capacity != null && activeCount(database(), event.id) >= event.capacity && !body.capacityOverride) throw Object.assign(new Error('Event capacity is full. Confirm the capacity exception explicitly.'), { statusCode: 409 })
            const duplicate = database().prepare("SELECT reference FROM registrations WHERE tournament_id=? AND identity_key=? AND status NOT IN ('withdrawn','rejected') LIMIT 1").get(event.id, registrationIdentity(playerName,age,ageGroup))
            if (duplicate) throw Object.assign(new Error('This player already has an active entry in this event.'), { statusCode: 409 })
          const dateOfBirth = String(body.dateOfBirth || '').trim()
          const computedAge = dateOfBirth ? ageAtDateOfBirth(dateOfBirth, event.eligibilityCutoff || event.starts) : age
          if (!Number.isInteger(computedAge)) return json(res, 400, { error: 'Enter a valid date of birth on or before the eligibility date.' })
          const sex = ['male','female','prefer not to say'].includes(String(body.sex || '').toLowerCase()) ? String(body.sex).toLowerCase() : ''
          const fideId = String(body.fideId || '').replace(/\D/g,'').slice(0,12)
          const aicfId = String(body.aicfId || '').trim().slice(0,60)
          const publicOptIn = body.publicOptIn === true
          const result = database().prepare(`INSERT INTO registrations(tournament_id,reference,status,status_token_hash,submission_key,identity_key,player_name,age_at_cutoff,age_group,guardian_phone,fide_id,date_of_birth,aicf_id,address,sex,guardian_approved,public_opt_in,public_name,public_show_fide,public_show_club,public_show_aicf,public_show_sex,eligibility_review,source_type,source_player_key,club,reserved_until,created_at,updated_at)
              VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'offline',?,?,?,?,?)`).run(event.id,reference,'confirmed',createHash('sha256').update(randomBytes(32)).digest('hex'),randomBytes(18).toString('hex'),registrationIdentity(playerName,computedAge,ageGroup),playerName,computedAge,ageGroup,phone,fideId,dateOfBirth,aicfId,String(body.address||'').trim().slice(0,500),sex,1,publicOptIn?1:0,publicOptIn?publicName(body.publicName||playerName):'',publicOptIn&&Boolean(fideId)?1:0,body.publicShowClub?1:0,publicOptIn&&Boolean(aicfId)?1:0,publicOptIn&&Boolean(sex)&&sex!=='prefer not to say'?1:0,0,sourceKey,String(body.club||'').trim().slice(0,120),'',now,now)
            database().prepare('INSERT INTO payments(registration_id,amount,method,utr,utr_normalized,status,verified_amount,reason,reviewed_by,reviewed_at,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)')
              .run(Number(result.lastInsertRowid),event.fee,'offline',String(body.utr||'').trim(),String(body.utr||'').trim().toUpperCase(),'verified',event.fee,reason,actor,now,now,now)
            audit(database(), actor, 'offline-registration-added', 'registration', result.lastInsertRowid, reason, {}, { status: 'confirmed', amount: event.fee, capacityOverride: Boolean(body.capacityOverride) })
            database().exec('COMMIT')
          } catch (error) { database().exec('ROLLBACK'); throw error }
          return json(res, 201, { registration: adminRegistration(database(), Number(database().prepare('SELECT id FROM registrations WHERE reference=?').get(reference).id)) })
        }
        if (method === 'GET' && url.pathname === '/api/organiser/registrations.csv') {
          const eventId = Number(url.searchParams.get('eventId') || 0) || null
          const rows = database().prepare('SELECT reference,player_name,age_group,age_at_cutoff,date_of_birth,guardian_phone,fide_id,aicf_id,sex,club,address,status,created_at FROM registrations WHERE (? IS NULL OR tournament_id=?) ORDER BY created_at DESC LIMIT 5000').all(eventId,eventId)
          const escape = value => `"${String(value ?? '').replace(/"/g, '""')}"`
          const csv = ['Entry reference,Player,Age group,Age at cutoff,DOB,Mobile,FIDE ID,AICF ID,Sex,School or Club,Address,Status,Registered at', ...rows.map(row => [row.reference,row.player_name,row.age_group,row.age_at_cutoff,row.date_of_birth,row.guardian_phone,row.fide_id,row.aicf_id,row.sex,row.club,row.address,row.status,row.created_at].map(escape).join(','))].join('\r\n')
          res.statusCode = 200; res.setHeader('content-type','text/csv; charset=utf-8'); res.setHeader('content-disposition','attachment; filename="organiser-registrations.csv"'); res.setHeader('cache-control','private, no-store'); res.end(csv); return
        }
        if (method === 'GET' && url.pathname === '/api/organiser/audit') {
          const type = (url.searchParams.get('type') || '').slice(0, 80)
          const id = (url.searchParams.get('id') || '').slice(0, 100)
          const rows = database().prepare('SELECT actor,action,subject_type,subject_id,reason,before_json,after_json,created_at FROM audit_log WHERE (?=\'\' OR subject_type=?) AND (?=\'\' OR subject_id=?) ORDER BY id DESC LIMIT 500').all(type,type,id,id)
          return json(res, 200, { audit: rows.map(row => ({ ...row, before: JSON.parse(row.before_json), after: JSON.parse(row.after_json), before_json: undefined, after_json: undefined })) })
        }
        if (method === 'GET' && url.pathname === '/api/organiser/import-history') {
          const eventId = Number(url.searchParams.get('eventId') || 0) || null
          const rows = database().prepare(`SELECT h.*,s.last_success_at,s.last_error FROM import_history h LEFT JOIN import_sources s ON s.id=h.source_id WHERE (? IS NULL OR h.tournament_id=?) ORDER BY h.id DESC LIMIT 500`).all(eventId,eventId)
          return json(res, 200, { history: rows.map(row => ({ id: row.id,eventId: row.tournament_id,groupName: row.group_name,provider: row.provider,sourceUrl: row.source_url,outcome: row.outcome,imported: row.imported_rows,changed: row.changed_rows,conflicts: JSON.parse(row.conflicts_json||'[]'),failures: JSON.parse(row.failures_json||'[]'),createdAt: row.created_at,lastSuccessAt: row.last_success_at,lastError: row.last_error })) })
        }
        if (method === 'POST' && url.pathname === '/api/organiser/import/preview') {
          const body = await readBody(20_000)
          if (body.authorisedForImport !== true) return json(res, 400, { error: 'Confirm that the organiser is entitled to import and republish this tournament data.' })
          const preview = await fetchTournamentImport(body.sourceUrl, String(body.groupName || '').trim())
          if (body.eventId) {
            const target = getEvent(database(), Number(body.eventId))
            if (!target) return json(res, 404, { error: 'Target event not found.' })
            const current = fromRow(target)
            const conflicts = []
            if (preview.found.name && normalizeHeading(preview.found.name) !== normalizeHeading(current.name)) conflicts.push({ field: 'name', current: current.name, imported: preview.found.name })
            if (preview.found.timeControl && current.details.timeControl && preview.found.timeControl !== current.details.timeControl) conflicts.push({ field: 'timeControl', current: current.details.timeControl, imported: preview.found.timeControl })
            preview.conflicts = conflicts
          }
          return json(res, 200, preview)
        }
        if (method === 'POST' && url.pathname === '/api/organiser/import/file-preview') {
          const body = await readBody(17 * 1024 * 1024)
          if (body.authorisedForImport !== true) return json(res, 400, { error: 'Confirm that the organiser is entitled to republish this roster.' })
          const file = decodeBase64(body.dataBase64, 12 * 1024 * 1024, 'Import file')
          const preview = previewTabularImport(file, String(body.fileName || ''), body.mapping || {})
          return json(res, 200, { provider: 'file', providerId: createHash('sha256').update(file).digest('hex'), sourceUrl: '', found: { name: '', rows: preview.count }, missing: ['Tournament details and source metadata'], conflicts: [], groupName: String(body.groupName || ''), roster: preview.players, errors: preview.errors, columns: preview.columns, preview: preview.preview, count: preview.count })
        }
        if (method === 'POST' && url.pathname === '/api/organiser/import/commit') {
          const body = await readBody(17 * 1024 * 1024)
          if (body.authorisedForImport !== true) return json(res, 400, { error: 'Confirm that the organiser is entitled to import and republish this data.' })
          const result = persistImport(database(), Number(body.eventId), body, actor)
          return json(res, 200, result)
        }
        const refreshMatch = method === 'POST' && /^\/api\/organiser\/import-sources\/(\d+)\/refresh$/.exec(url.pathname)
        if (refreshMatch) {
          const source = database().prepare('SELECT * FROM import_sources WHERE id=?').get(Number(refreshMatch[1]))
          if (!source) return json(res, 404, { error: 'Import source not found.' })
          if (source.provider === 'file') return json(res, 400, { error: 'A file source has no live URL. Upload a new official export to refresh it.' })
          try {
            const preview = await fetchTournamentImport(source.source_url, source.group_name)
            const result = persistImport(database(), source.tournament_id, { ...preview, authorisedForImport: true }, actor)
            return json(res, 200, result)
          } catch (error) {
            const now = isoNow()
            const failure = String(error?.message || 'Import failed.').slice(0, 1000)
            database().prepare("UPDATE import_sources SET last_attempt_at=?,last_error=? WHERE id=?").run(now,failure,source.id)
            database().prepare("INSERT INTO import_history(source_id,tournament_id,group_name,provider,source_url,outcome,failures_json,created_at) VALUES(?,?,?,?,?,'failed',?,?)").run(source.id,source.tournament_id,source.group_name,source.provider,source.source_url,JSON.stringify([failure]),now)
            return json(res, 502, { error: `${failure} Existing imported rows and results were kept.` })
          }
        }
        const importedAction = /^\/api\/organiser\/imported-players\/(\d+)\/(confirm|ignore|link|override)$/.exec(url.pathname)
        if (importedAction && method === 'POST') {
          const id = Number(importedAction[1])
          const row = database().prepare('SELECT ip.*,s.tournament_id FROM imported_players ip JOIN import_sources s ON s.id=ip.source_id WHERE ip.id=?').get(id)
          if (!row) return json(res, 404, { error: 'Imported player not found.' })
          const body = await readBody(20_000)
          const now = isoNow()
          if (importedAction[2] === 'confirm') {
            database().prepare("UPDATE imported_players SET status='confirmed',public_show_fide=?,public_show_club=?,public_show_sex=? WHERE id=?").run(body.showFideId?1:0,body.showClub?1:0,body.showSex?1:0,id)
            audit(database(),actor,'imported-player-confirmed','imported-player',id,'Roster approval',{status:row.status},{status:'confirmed'})
          } else if (importedAction[2] === 'ignore') {
            database().prepare("UPDATE imported_players SET status='ignored' WHERE id=?").run(id)
            audit(database(),actor,'imported-player-ignored','imported-player',id,String(body.reason||''),{status:row.status},{status:'ignored'})
          } else if (importedAction[2] === 'link') {
            const registrationId = Number(body.registrationId)
            const local = database().prepare('SELECT id,tournament_id FROM registrations WHERE id=?').get(registrationId)
            if (!local || local.tournament_id !== row.tournament_id) return json(res, 400, { error: 'Choose a local entry from this event.' })
            database().prepare('UPDATE imported_players SET linked_registration_id=?,status=\'confirmed\' WHERE id=?').run(registrationId,id)
            audit(database(),actor,'imported-player-linked','imported-player',id,'Linked to local registration',{linkedRegistrationId:row.linked_registration_id},{linkedRegistrationId:registrationId})
          } else {
            const overrides = { name: String(body.name||'').trim().slice(0,120), rating: body.rating===''||body.rating==null?null:Number(body.rating), ratingKind: String(body.ratingKind||row.rating_kind).slice(0,40), title: String(body.title||'').trim().slice(0,20), club: String(body.club||'').trim().slice(0,120), category: String(body.category||'').trim().slice(0,80), rank: body.rank===''||body.rank==null?null:Number(body.rank), points: body.points===''||body.points==null?null:Number(body.points) }
            if (overrides.name.length < 2 || (overrides.rating != null && (!Number.isInteger(overrides.rating)||overrides.rating<0||overrides.rating>4000))) return json(res, 400, { error: 'Imported player override is invalid.' })
            database().prepare('UPDATE imported_players SET overrides_json=? WHERE id=?').run(JSON.stringify(overrides),id)
            audit(database(),actor,'imported-player-overridden','imported-player',id,String(body.reason||'Manual source override'),{sourceFields:JSON.parse(row.payload_json||'{}')},overrides)
          }
          const updated = database().prepare('SELECT id,status,name,fide_id,title,rating,rating_kind,club,category,rank,points,overrides_json,linked_registration_id FROM imported_players WHERE id=?').get(id)
          return json(res, 200, { importedPlayer: updated })
        }
        if (method === 'GET' && url.pathname === '/api/organiser/imported-players') {
          const eventId = Number(url.searchParams.get('eventId') || 0) || null
          const status = url.searchParams.get('status') || ''
          const rows = database().prepare(`SELECT ip.*,s.provider,s.group_name,s.source_url,s.tournament_id FROM imported_players ip JOIN import_sources s ON s.id=ip.source_id WHERE (? IS NULL OR s.tournament_id=?) AND (?='' OR ip.status=?) ORDER BY s.group_name,ip.name COLLATE NOCASE LIMIT 2000`).all(eventId,eventId,status,status)
          return json(res, 200, { importedPlayers: rows.map(row => ({ id:row.id,eventId:row.tournament_id,sourceId:row.source_id,source:row.provider,sourceUrl:row.source_url,groupName:row.group_name,externalKey:row.external_key,name:row.name,fideId:row.fide_id,title:row.title,rating:row.rating,ratingKind:row.rating_kind,club:row.club,category:row.category,rank:row.rank,points:row.points,status:row.status,linkedRegistrationId:row.linked_registration_id,overrides:JSON.parse(row.overrides_json||'{}') })) })
        }
        const duplicateEvent = method === 'POST' && /^\/api\/organiser\/events\/(\d+)\/duplicate$/.exec(url.pathname)
        if (duplicateEvent) {
          const original = getEvent(database(), Number(duplicateEvent[1]))
          if (!original || original.status === 'archived') return json(res, 404, { error: 'Event unavailable.' })
          const body = await readBody(20_000)
          const event = fromRow(original)
          let baseSlug = String(body.slug || `${event.slug}-copy`).toLowerCase().replace(/[^a-z0-9-]+/g,'-').replace(/^-|-$/g,'').slice(0,70)
          if (!baseSlug) baseSlug = `${event.slug}-copy`
          let slug = baseSlug, suffix = 2
          while (database().prepare('SELECT 1 FROM tournaments WHERE slug=?').get(slug)) slug = `${baseSlug}-${suffix++}`
          const now = isoNow()
          const inserted = database().prepare(`INSERT INTO tournaments(slug,name,occasion,starts,venue,directions_url,registration_deadline,categories_json,fee,status,registration_url,contact,brochure_url,banner_url,results_a_url,results_b_url,registration_mode,details_json,payment_json,results_json,eligibility_cutoff,capacity,created_at,updated_at)
            VALUES(?,?,?,?,?,?,?,?,?,'draft','','',?,?,?,?,'native',?,'{}','{}','',?,?,?)`).run(slug,`${event.name} · draft copy`.slice(0,140),event.occasion,event.starts,event.venue||'',event.directionsUrl||'',event.registrationDeadline||'',JSON.stringify(event.categories),event.fee,event.brochureUrl||'',event.bannerUrl||'',event.resultsAUrl||'',event.resultsBUrl||'',JSON.stringify(event.details),event.capacity,now,now)
          audit(database(),actor,'tournament-duplicated','tournament',inserted.lastInsertRowid,'Created as a draft with no registrations, payments, results sources or active payment details',{sourceEventId:event.id},{slug})
          return json(res,201,{event:fromRow(getEvent(database(),Number(inserted.lastInsertRowid)))})
        }
        const eventUpload = /^\/api\/organiser\/events\/(\d+)\/uploads\/(brochure|banner|payment-qr)$/.exec(url.pathname)
        if (eventUpload && method === 'POST') {
          const eventId = Number(eventUpload[1])
          const row = getEvent(database(),eventId)
          if (!row) return json(res,404,{error:'Event not found.'})
          const kind = eventUpload[2]
          const body = await readBody(21*1024*1024)
          const banner = kind === 'banner'
          const file = decodeBase64(body.dataBase64,kind==='brochure'?15*1024*1024:6*1024*1024,banner?'Tournament banner':kind==='brochure'?'Brochure PDF':'Payment QR')
          const saved = saveUpload(root,database(),banner?'brochure':kind,file,{tournamentId:eventId,image:banner})
          const event = fromRow(row)
          if (kind === 'brochure' || banner) {
            const column = banner ? 'banner_url' : 'brochure_url'
            const previousUrl = banner ? event.bannerUrl : event.brochureUrl
            const oldKey = /\/api\/public\/files\/(up_[A-Za-z0-9_-]+)/.exec(previousUrl||'')?.[1]
            const fileUrl = `/api/public/files/${saved.uploadKey}`
            database().prepare(`UPDATE tournaments SET ${column}=?,updated_at=? WHERE id=?`).run(fileUrl,isoNow(),eventId)
            if (oldKey) removeUpload(root,database(),oldKey)
            audit(database(),actor,`${kind}-uploaded`,'tournament',eventId,'',{url:previousUrl},{url:fileUrl})
            return json(res,201,{uploadKey:saved.uploadKey,[banner?'bannerUrl':'brochureUrl']:fileUrl,mimeType:saved.detected.mimeType,byteSize:file.length})
          }
          const payment = {...event.payment,qrMode:'custom',qrUploadKey:saved.uploadKey,qrPayload:saved.detected.payload,payeeName:String(body.payeeName||saved.detected.payeeName).trim(),upiId:String(body.upiId||saved.detected.upiId).trim()}
          const oldQr = event.payment.qrUploadKey
          database().prepare('UPDATE tournaments SET payment_json=?,updated_at=? WHERE id=?').run(JSON.stringify(payment),isoNow(),eventId)
          if (oldQr && oldQr !== saved.uploadKey) removeUpload(root,database(),oldQr)
          audit(database(),actor,'payment-qr-uploaded','tournament',eventId,'',{qrUploadKey:oldQr||''},{qrUploadKey:saved.uploadKey,payeeName:payment.payeeName,upiId:payment.upiId,fixedAmount:saved.detected.amount})
          return json(res,201,{uploadKey:saved.uploadKey,mimeType:saved.detected.mimeType,byteSize:file.length,decoded:{payeeName:saved.detected.payeeName,upiId:saved.detected.upiId,amount:saved.detected.amount,currency:saved.detected.currency},matchesConfiguredPayee:payment.payeeName.toLowerCase()===saved.detected.payeeName.toLowerCase(),matchesConfiguredUpi:payment.upiId.toLowerCase()===saved.detected.upiId.toLowerCase()})
        }
        const deleteUploadRoute = /^\/api\/organiser\/events\/(\d+)\/uploads\/(brochure|banner|payment-qr)$/.exec(url.pathname)
        if (deleteUploadRoute && method === 'DELETE') {
          const eventId = Number(deleteUploadRoute[1])
          const row = getEvent(database(),eventId)
          if (!row) return json(res,404,{error:'Event not found.'})
          const event = fromRow(row)
          if (deleteUploadRoute[2] === 'brochure' || deleteUploadRoute[2] === 'banner') {
            const banner = deleteUploadRoute[2] === 'banner'
            const column = banner ? 'banner_url' : 'brochure_url'
            const oldKey = /\/api\/public\/files\/(up_[A-Za-z0-9_-]+)/.exec((banner ? event.bannerUrl : event.brochureUrl)||'')?.[1]
            database().prepare(`UPDATE tournaments SET ${column}='',updated_at=? WHERE id=?`).run(isoNow(),eventId)
            if (oldKey) removeUpload(root,database(),oldKey)
          } else {
            const oldKey = event.payment.qrUploadKey
            database().prepare('UPDATE tournaments SET payment_json=?,updated_at=? WHERE id=?').run(JSON.stringify(defaultPayment),isoNow(),eventId)
            if (oldKey) removeUpload(root,database(),oldKey)
          }
          audit(database(),actor,`${deleteUploadRoute[2]}-removed`,'tournament',eventId,'Organizer removed upload')
          return json(res,200,{ok:true})
        }
        const paymentSettings = method === 'PUT' && /^\/api\/organiser\/events\/(\d+)\/payment-settings$/.exec(url.pathname)
        if (paymentSettings) {
          const eventId = Number(paymentSettings[1])
          const row = getEvent(database(),eventId)
          if (!row) return json(res,404,{error:'Event not found.'})
          const body = await readBody(20_000)
          const event = fromRow(row)
          if (body.useDefault) {
            const oldQr = event.payment.qrMode === 'custom' ? event.payment.qrUploadKey : ''
            database().prepare('UPDATE tournaments SET payment_json=?,updated_at=? WHERE id=?').run(JSON.stringify(defaultPayment),isoNow(),eventId)
            if (oldQr) removeUpload(root,database(),oldQr)
            audit(database(),actor,'payment-qr-reset-to-default','tournament',eventId,'',{qrMode:event.payment.qrMode,qrUploadKey:oldQr},{...defaultPayment})
            return json(res,200,{payment:defaultPayment})
          }
          const payment = {...event.payment,payeeName:String(body.payeeName||'').trim().slice(0,120),upiId:String(body.upiId||'').trim().slice(0,150)}
          if (payment.upiId && !/^[\w.-]{2,256}@[\w.-]{2,64}$/.test(payment.upiId)) return json(res,400,{error:'Enter a valid UPI ID.'})
          database().prepare('UPDATE tournaments SET payment_json=?,updated_at=? WHERE id=?').run(JSON.stringify(payment),isoNow(),eventId)
          audit(database(),actor,'payment-settings-updated','tournament',eventId,'',{payeeName:event.payment.payeeName,upiId:event.payment.upiId},{payeeName:payment.payeeName,upiId:payment.upiId})
          return json(res,200,{payment:{payeeName:payment.payeeName,upiId:payment.upiId,qrReady:Boolean(payment.qrUploadKey)}})
        }
        const privateProofRoute = method === 'GET' && /^\/api\/organiser\/uploads\/(up_[A-Za-z0-9_-]+)$/.exec(url.pathname)
        if (privateProofRoute) {
          const found = readUpload(root,database(),privateProofRoute[1],'payment-proof')
          if (!found) return json(res,404,{error:'Private proof unavailable.'})
          return sendUpload(res,found.buffer,found.upload.mime_type,'payment-proof')
        }
        if (method === 'POST' && url.pathname === '/api/organiser/events') {
          const input = normalize(await readBody())
          const now = new Date().toISOString()
        const result = database().prepare(`INSERT INTO tournaments(slug,name,occasion,starts,venue,directions_url,registration_deadline,categories_json,fee,status,registration_url,contact,brochure_url,banner_url,results_a_url,results_b_url,registration_mode,details_json,payment_json,results_json,eligibility_cutoff,capacity,created_at,updated_at)
            VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(input.slug,input.name,input.occasion,input.starts,input.venue,input.directionsUrl,input.registrationDeadline,JSON.stringify(input.categories),input.fee,input.status,input.registrationUrl,input.contact,input.brochureUrl,input.bannerUrl,input.resultsAUrl,input.resultsBUrl,input.registrationMode,JSON.stringify(input.details),JSON.stringify(input.payment),JSON.stringify(input.results),input.eligibilityCutoff,input.capacity,now,now)
          return json(res, 201, { event: fromRow(getEvent(database(), Number(result.lastInsertRowid))) })
        }
        const match = /^\/api\/organiser\/events\/(\d+)(?:\/(publish|open|close|cancel|archive))?$/.exec(url.pathname)
        if (!match) return json(res, 404, { error: 'API route not found.' })
        const id = Number(match[1])
        const current = getEvent(database(), id)
        if (!current) return json(res, 404, { error: 'Event not found.' })
        if (method === 'DELETE' && !match[2]) {
          const event = fromRow(current)
          const uploads = database().prepare('SELECT upload_key FROM uploads WHERE tournament_id=? OR registration_id IN (SELECT id FROM registrations WHERE tournament_id=?)').all(id,id)
          for (const upload of uploads) removeUpload(root,database(),upload.upload_key)
          const counts = { registrations: database().prepare('SELECT COUNT(*) AS count FROM registrations WHERE tournament_id=?').get(id).count, sources: database().prepare('SELECT COUNT(*) AS count FROM import_sources WHERE tournament_id=?').get(id).count }
          database().prepare('DELETE FROM tournaments WHERE id=?').run(id)
          audit(database(),actor,'tournament-deleted','tournament',id,'Organiser permanently deleted tournament',{name:event.name,slug:event.slug,...counts},{})
          return json(res,200,{ok:true,deleted:{id,name:event.name,slug:event.slug}})
        }
        if (method === 'POST' && match[2] && match[2] !== 'open') {
          const nextStatus = { publish: 'published', close: current.status === 'cancelled' ? 'cancelled' : 'published', cancel: 'cancelled', archive: 'archived' }[match[2]]
          const nextMode = match[2] === 'close' || match[2] === 'cancel' || match[2] === 'archive' ? 'closed' : current.registration_mode
          database().prepare('UPDATE tournaments SET status = ?, registration_mode = ?, updated_at = ? WHERE id = ?').run(nextStatus, nextMode, new Date().toISOString(), id)
          return json(res, 200, { event: fromRow(getEvent(database(), id)) })
        }
        if (method === 'POST' && url.pathname === `/api/organiser/events/${id}/open`) {
          if (current.status === 'cancelled' || current.status === 'archived') return json(res, 409, { error: 'Cancelled or archived events cannot be opened.' })
          const body = await readBody()
          if (!['native', 'external', 'enquiry'].includes(body.method)) return json(res, 400, { error: 'Choose a valid registration method.' })
          const candidate = { ...fromRow(current), registrationMode: body.method }
          if (body.method === 'external' && !candidate.registrationUrl) return json(res, 400, { error: 'Add the organiser-approved registration URL before opening entries.' })
          if (body.method === 'native' && !registrationIsOpen({ ...candidate, status: 'published' })) return json(res, 400, { error: candidate.fee > 0 ? 'Paid native entries require a verified payee, matching UPI ID and QR code.' : 'Native registration details are incomplete.' })
          database().prepare("UPDATE tournaments SET status = 'published', registration_mode = ?, updated_at = ? WHERE id = ?").run(body.method, new Date().toISOString(), id)
          audit(database(), 'organiser', 'registration-opened', 'tournament', id, `Registration method: ${body.method}`, { registrationMode: current.registration_mode }, { registrationMode: body.method })
          return json(res, 200, { event: fromRow(getEvent(database(), id)) })
        }
        if (method === 'PUT' && !match[2]) {
          const input = normalize(await readBody())
          const before = fromRow(current)
          database().prepare(`UPDATE tournaments SET name=?,occasion=?,starts=?,venue=?,directions_url=?,registration_deadline=?,categories_json=?,fee=?,status=?,registration_url=?,contact=?,brochure_url=?,banner_url=?,results_a_url=?,results_b_url=?,registration_mode=?,details_json=?,payment_json=?,results_json=?,eligibility_cutoff=?,capacity=?,updated_at=? WHERE id=?`)
            .run(input.name,input.occasion,input.starts,input.venue,input.directionsUrl,input.registrationDeadline,JSON.stringify(input.categories),input.fee,input.status,input.registrationUrl,input.contact,input.brochureUrl,input.bannerUrl,input.resultsAUrl,input.resultsBUrl,input.registrationMode,JSON.stringify(input.details),JSON.stringify(input.payment),JSON.stringify(input.results),input.eligibilityCutoff,input.capacity,new Date().toISOString(),id)
          audit(database(), 'organiser', 'tournament-updated', 'tournament', id, '', { name: before.name, fee: before.fee, status: before.status, registrationMode: before.registrationMode }, { name: input.name, fee: input.fee, status: input.status, registrationMode: input.registrationMode })
          return json(res, 200, { event: fromRow(getEvent(database(), id)) })
        }
        return json(res, 405, { error: 'Method not allowed.' })
      } catch (error) {
        if (error?.code === 'SQLITE_CONSTRAINT_UNIQUE' || error?.code === '23505') return json(res, 409, { error: 'That event link or registration is already in use.' })
        return json(res, Number.isInteger(error?.statusCode) ? error.statusCode : error instanceof Error ? 400 : 500, { error: error instanceof Error ? error.message : 'Unexpected server error.' })
      }
    })()
  }
  if (process.env.DATABASE_URL) database()
  handler.close = () => { db?.close(); db = undefined }
  return handler
}
