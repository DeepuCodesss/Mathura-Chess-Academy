import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { randomBytes, randomUUID } from 'node:crypto'
import os from 'node:os'
import path from 'node:path'
import QRCode from 'qrcode'
import { PNG } from 'pngjs'
import { ageAtDateOfBirth, tournamentApi } from '../server/tournament-api.mjs'
import { inspectUpiQr } from '../server/uploads.mjs'

let server
let baseUrl
let tempDir
let organiserCookie
let api
const testPassword = randomBytes(24).toString('base64url')

before(async () => {
  tempDir = mkdtempSync(path.join(os.tmpdir(), 'mathura-api-'))
  process.env.MATHURA_DB_PATH = path.join(tempDir, 'events.sqlite')
  process.env.MATHURA_UPLOAD_DIR = path.join(tempDir, 'uploads')
  process.env.ORGANISER_PASSWORD = testPassword
  api = tournamentApi(process.cwd())
  server = createServer((req, res) => api(req, res, () => { res.statusCode = 404; res.end() }))
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  baseUrl = `http://127.0.0.1:${server.address().port}`
})

after(async () => {
  await new Promise(resolve => server.close(resolve))
  api.close()
  delete process.env.MATHURA_DB_PATH
  delete process.env.MATHURA_UPLOAD_DIR
  delete process.env.ORGANISER_PASSWORD
  rmSync(tempDir, { recursive: true, force: true })
})

async function call(url, { method = 'GET', body, cookie } = {}) {
  const response = await fetch(`${baseUrl}${url}`, { method, headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}) }, body: body ? JSON.stringify(body) : undefined })
  return { status: response.status, body: await response.json(), cookie: response.headers.get('set-cookie') }
}

test('age-at-cutoff uses the event timezone and exact birthday boundary', () => {
  const cutoff = '2027-01-03T09:30:00+05:30'
  assert.equal(ageAtDateOfBirth('2009-01-03', cutoff), 18)
  assert.equal(ageAtDateOfBirth('2009-01-04', cutoff), 17)
  assert.equal(ageAtDateOfBirth('2008-01-04', cutoff), 18)
  assert.equal(ageAtDateOfBirth('2027-01-04', cutoff), null)
  assert.equal(ageAtDateOfBirth('not-a-date', cutoff), null)
})

test('public reads, organiser access, stable links, and event lifecycle', async () => {
  const health = await call('/api/health')
  assert.equal(health.status, 200)
  assert.equal(health.body.ok, true)
  assert.equal(health.body.database, 'sqlite')
  const publicStart = await call('/api/events')
  assert.equal(publicStart.status, 200)
  assert.equal(publicStart.body.events[0].slug, 'january-practice')
  assert.equal(publicStart.body.events[0].fee, 100)
  assert.equal(publicStart.body.events[0].details.timeControl, '15+5')
  assert.equal(publicStart.body.events[0].venue, 'Radha Rani Guest House, C-91, Mahavidhya Colony, Mathura, near Workout Zone 2.0 Gym')
  assert.equal(publicStart.body.events[0].resultsBUrl, 'https://s2.chess-results.com/tnr1572523.aspx?lan=10&SNode=S0')
  assert.equal(publicStart.body.events[0].registrationMode, 'native')
  assert.equal(publicStart.body.events[0].registrationOpen, true)
  assert.deepEqual(publicStart.body.events[0].categories[0].ageRules, [
    { label: 'U8', minAge: 0, maxAge: 7 },
    { label: 'U11', minAge: 8, maxAge: 10 },
    { label: 'U14', minAge: 11, maxAge: 13 },
  ])
  assert.equal(publicStart.body.events[0].resultsAUrl, 'https://s2.chess-results.com/tnr1572533.aspx?lan=1&SNode=S0')
  assert.equal((await call('/api/organiser/events')).status, 401)

  const login = await call('/api/organiser/login', { method: 'POST', body: { password: testPassword } })
  assert.equal(login.status, 200)
  organiserCookie = login.cookie.split(';')[0]
  assert.equal((await call('/api/organiser/events/1/export.json')).status, 401)
  const fullExport = await call('/api/organiser/events/1/export.json', { cookie: organiserCookie })
  assert.equal(fullExport.status, 200)
  assert.equal(fullExport.body.format, 'mathura-tournament-export')
  assert.equal(fullExport.body.event.slug, 'january-practice')
  const copy = await call('/api/organiser/events/1/duplicate', { method: 'POST', cookie: organiserCookie, body: { slug: 'january-practice-copy' } })
  assert.equal(copy.status, 201)
  assert.equal(copy.body.event.registrationMode, 'native')
  assert.equal(copy.body.event.bannerUrl, undefined)
  assert.ok(Array.isArray(fullExport.body.standings))
  assert.ok(Array.isArray(fullExport.body.pairings))

  const draft = await call('/api/organiser/events', { method: 'POST', cookie: organiserCookie, body: {
    slug: 'winter-open', name: 'Winter Open Tournament', starts: '2027-02-03T09:30:00+05:30', categories: [{ name: 'Open', ages: ['U19'] }], fee: 200, status: 'draft', registrationMode: 'external', registrationUrl: 'https://example.com/form',
  } })
  assert.equal(draft.status, 201)
  const hidden = await call('/api/events')
  assert.equal(hidden.body.events.some(event => event.slug === 'winter-open'), false)
  assert.equal((await call('/api/events/winter-open')).status, 404)

  const id = draft.body.event.id
  const updated = await call(`/api/organiser/events/${id}`, { method: 'PUT', cookie: organiserCookie, body: {
    slug: 'renamed-slug-should-be-ignored', name: 'Winter Open Chess Tournament', starts: '2027-02-03T09:30:00+05:30', categories: [{ name: 'Open', ages: ['U19'] }], fee: 200, status: 'draft', registrationMode: 'external', registrationUrl: 'https://example.com/form',
  } })
  assert.equal(updated.body.event.slug, 'winter-open')
  await call(`/api/organiser/events/${id}/publish`, { method: 'POST', cookie: organiserCookie })
  const published = await call('/api/events')
  const publicEvent = published.body.events.find(event => event.slug === 'winter-open')
  assert.equal(publicEvent.name, 'Winter Open Chess Tournament')
  assert.equal(publicEvent.registrationUrl, 'https://example.com/form')
  assert.equal((await call('/api/events/winter-open')).body.event.slug, 'winter-open')

  const multiSection = await call('/api/organiser/events', { method: 'POST', cookie: organiserCookie, body: {
    slug: 'multi-section-delete-test', name: 'Multi Section Delete Test', starts: '2027-02-04T09:30:00+05:30',
    categories: [{ name: 'Open', ages: ['Open'] }], fee: 0, status: 'published', registrationMode: 'native',
    results: { sources: [
      { groupName: 'Under 10', url: 'https://example.com/under-10' },
      { groupName: 'Under 14', url: 'https://example.com/under-14' },
      { groupName: 'Open', url: 'https://example.com/open' },
    ] },
  } })
  assert.equal(multiSection.status, 201, JSON.stringify(multiSection.body))
  const multiSectionId = multiSection.body.event.id
  assert.equal(multiSection.body.event.results.sources.length, 3)
  await call(`/api/organiser/events/${multiSectionId}/publish`, { method: 'POST', cookie: organiserCookie })
  const visibleSections = await call('/api/events/multi-section-delete-test')
  assert.deepEqual(visibleSections.body.event.results.sources.map(source => source.groupName), ['Under 10', 'Under 14', 'Open'])
  const deleted = await call(`/api/organiser/events/${multiSectionId}`, { method: 'DELETE', cookie: organiserCookie })
  assert.equal(deleted.status, 200, JSON.stringify(deleted.body))
  assert.equal(deleted.body.deleted.name, 'Multi Section Delete Test')
  assert.equal((await call('/api/events/multi-section-delete-test')).status, 404)

  await call(`/api/organiser/events/${id}/close`, { method: 'POST', cookie: organiserCookie })
  const closed = (await call('/api/events')).body.events.find(event => event.slug === 'winter-open')
  assert.equal(closed.registrationMode, 'closed')
  assert.equal(closed.registrationOpen, false)
  await call(`/api/organiser/events/${id}/archive`, { method: 'POST', cookie: organiserCookie })
  assert.equal((await call('/api/events')).body.events.some(event => event.slug === 'winter-open'), false)
  assert.equal((await call('/api/events/winter-open')).status, 404)
})

test('native free registration reserves capacity, keeps private fields private, and publishes after organiser approval', async () => {
  const draft = await call('/api/organiser/events', { method: 'POST', cookie: organiserCookie, body: {
    slug: 'native-e2e', name: 'Native Registration Test', starts: '2027-02-20T09:00:00+05:30',
    registrationDeadline: '2027-02-19T18:00:00+05:30', eligibilityCutoff: '2027-02-20T00:00:00+05:30',
    categories: [{ name: 'Junior', ages: ['U19'], ageRules: [{ label: 'U19', minAge: 4, maxAge: 19 }] }],
    fee: 0, capacity: 1, status: 'published', registrationMode: 'native',
  } })
  assert.equal(draft.status, 201)
  const slug = draft.body.event.slug
  const registration = {
    playerName: 'Synthetic Junior', dateOfBirth: '2014-04-03', ageAtCutoff: 99, ageGroup: 'U19', categoryName: 'Junior',
    phone: '9634191983', club: 'Mathura Junior Club', publicShowClub: true, guardianApproved: true, publicOptIn: false,
    submissionKey: randomBytes(16).toString('hex').replace(/^(.{8})(.{4})(.{4})(.{4})(.*)$/, '$1-$2-$3-$4-$5'),
    statusToken: randomBytes(32).toString('base64url'),
  }
  const missingDob = await call(`/api/events/${slug}/registrations`, { method: 'POST', body: { ...registration, dateOfBirth: '', submissionKey: randomUUID(), statusToken: randomBytes(32).toString('base64url') } })
  assert.equal(missingDob.status, 400)
  const invalidDob = await call(`/api/events/${slug}/registrations`, { method: 'POST', body: { ...registration, dateOfBirth: '2027-02-21', submissionKey: randomUUID(), statusToken: randomBytes(32).toString('base64url') } })
  assert.equal(invalidDob.status, 400)
  const first = await call(`/api/events/${slug}/registrations`, { method: 'POST', body: registration })
  assert.equal(first.status, 201)
  assert.equal(first.body.status, 'payment-review')
  assert.equal((await call(`/api/registration-status/${registration.statusToken}`)).body.reference, first.body.reference)
  const sibling = await call(`/api/events/${slug}/registrations`, { method: 'POST', body: { ...registration, playerName: 'Synthetic Sibling', submissionKey: randomBytes(16).toString('hex').replace(/^(.{8})(.{4})(.{4})(.{4})(.*)$/, '$1-$2-$3-$4-$5'), statusToken: randomBytes(32).toString('base64url') } })
  assert.equal(sibling.status, 409, JSON.stringify(sibling.body))
  const privateList = await call(`/api/events/${slug}/players`)
  assert.equal(privateList.body.count, 0)
  assert.equal(JSON.stringify(privateList.body).includes('9634191983'), false)
  const admin = await call('/api/organiser/registrations', { cookie: organiserCookie })
  const row = admin.body.registrations.find(entry => entry.reference === first.body.reference)
  assert.ok(row?.payment?.id)
  assert.equal(row.dateOfBirth, '2014-04-03')
  assert.equal(row.age, 12)
  assert.equal(row.club, 'Mathura Junior Club')
  const approved = await call(`/api/organiser/payments/${row.payment.id}/approve`, { method: 'POST', cookie: organiserCookie, body: { verifiedAmount: 0, reason: 'Synthetic free-entry approval' } })
  assert.equal(approved.status, 200)
  assert.equal((await call(`/api/registration-status/${registration.statusToken}`)).body.status, 'confirmed')
  const stillPrivate = await call(`/api/events/${slug}/players`)
  assert.equal(stillPrivate.body.count, 0)
  assert.equal(JSON.stringify(stillPrivate.body).includes('Synthetic Junior'), false)
  const rating = await call(`/api/organiser/registrations/${row.id}/revise`, { method: 'POST', cookie: organiserCookie, body: { reason: 'Synthetic dated rating snapshot', publicOptIn: true, publicName: 'Synthetic Public Junior', fideId: '12345678', standardRating: 1450, ratingSource: 'Synthetic official list', ratingAsOf: '2026-12-01' } })
  assert.equal(rating.status, 200, JSON.stringify(rating.body))
  const publicList = await call(`/api/events/${slug}/players`)
  assert.equal(publicList.body.count, 1)
  assert.equal(publicList.body.players[0].name, 'Synthetic Public Junior')
  assert.equal(publicList.body.players[0].ratings.standard, 1450)
  assert.equal(publicList.body.players[0].fideId, '12345678')
  assert.equal(publicList.body.players[0].club, '')
  assert.equal(JSON.stringify(publicList.body).includes('Mathura Junior Club'), false)
  assert.equal(JSON.stringify(publicList.body).includes('9634191983'), false)
  const csvResponse = await fetch(`${baseUrl}/api/organiser/registrations.csv?eventId=${draft.body.event.id}`, { headers: { cookie: organiserCookie } })
  assert.equal(csvResponse.status, 200)
  assert.match(await csvResponse.text(), /Synthetic Junior.*Mathura Junior Club/s)
  const exportData = await call(`/api/organiser/events/${draft.body.event.id}/export.json`, { cookie: organiserCookie })
  assert.equal(exportData.body.registrations.find(item => item.reference === first.body.reference).club, 'Mathura Junior Club')
})

test('organiser-provided spreadsheet preview imports repeatably without duplicating roster rows', async () => {
  const event = (await call('/api/organiser/events', { method: 'POST', cookie: organiserCookie, body: {
    slug: 'import-e2e', name: 'Synthetic Import Tournament', starts: '2027-03-15T09:00:00+05:30',
    categories: [{ name: 'Category A', ages: ['Open'] }], fee: 100, status: 'draft',
  } })).body.event
  const csv = 'Name,FIDE ID,Rating,Title,Club,Rank,Points,Category\nSynthetic Test Player,99000123,1700,,Mathura Academy,1,5,Category A\n'
  const dataBase64 = Buffer.from(csv).toString('base64')
  const preview = await call('/api/organiser/import/file-preview', { method: 'POST', cookie: organiserCookie, body: { fileName: 'synthetic.csv', dataBase64, groupName: 'Category A', authorisedForImport: true } })
  assert.equal(preview.status, 200)
  assert.equal(preview.body.roster.length, 1)
  for (let i = 0; i < 2; i++) {
    const commit = await call('/api/organiser/import/commit', { method: 'POST', cookie: organiserCookie, body: { ...preview.body, eventId: event.id, authorisedForImport: true } })
    assert.equal(commit.status, 200)
  }
  const rows = await call(`/api/organiser/imported-players?eventId=${event.id}`, { cookie: organiserCookie })
  assert.equal(rows.body.importedPlayers.length, 1)
  assert.equal(rows.body.importedPlayers[0].name, 'Synthetic Test Player')
  assert.equal(rows.body.importedPlayers[0].status, 'review')
  await call(`/api/organiser/events/${event.id}/publish`, { method: 'POST', cookie: organiserCookie })
  const publicEvent = (await call('/api/events/import-e2e')).body.event
  assert.equal(publicEvent.results.sources[0].groupName, 'Category A')
  assert.equal(publicEvent.listedCount, 0)
  const results = await call('/api/events/import-e2e/results')
  assert.equal(results.body.standings[0].name, 'Synthetic Test Player')
  const publicPlayers = await call('/api/events/import-e2e/players')
  assert.equal(publicPlayers.body.count, 0)
  const approveImported = await call(`/api/organiser/imported-players/${rows.body.importedPlayers[0].id}/confirm`, { method: 'POST', cookie: organiserCookie, body: { showFideId: true, showClub: true, showSex: true } })
  assert.equal(approveImported.status, 200)
  const approvedPublic = await call('/api/events/import-e2e/players')
  assert.equal(approvedPublic.body.count, 1)
  assert.equal(approvedPublic.body.players[0].group, 'Category A')
  assert.equal(approvedPublic.body.players[0].category, 'Category A')
  assert.equal(approvedPublic.body.players[0].fideId, '99000123')
  assert.equal((await call('/api/events/import-e2e')).body.event.listedCount, 1)
})


test('published roster maps imported age groups to configured sections without exposing the wrong section', async () => {
  const event = (await call('/api/organiser/events', { method: 'POST', cookie: organiserCookie, body: {
    slug: 'age-section-map-test', name: 'Age Section Mapping Test', starts: '2027-03-17T09:00:00+05:30',
    categories: [{ name: 'Category A', ages: ['U8'] }, { name: 'Category B', ages: ['U19'] }], fee: 100, status: 'draft',
  } })).body.event
  const csv = 'Name,FIDE ID,Rating,Club,Rank,Category\nSection Mapping Player,99000999,1400,Private Club,4,U19\n'
  const dataBase64 = Buffer.from(csv).toString('base64')
  const preview = await call('/api/organiser/import/file-preview', { method: 'POST', cookie: organiserCookie, body: { fileName: 'age-section.csv', dataBase64, groupName: 'U19', authorisedForImport: true } })
  assert.equal(preview.status, 200)
  const commit = await call('/api/organiser/import/commit', { method: 'POST', cookie: organiserCookie, body: { ...preview.body, eventId: event.id, authorisedForImport: true } })
  assert.equal(commit.status, 200)
  await call(`/api/organiser/events/${event.id}/publish`, { method: 'POST', cookie: organiserCookie })
  const imported = (await call(`/api/organiser/imported-players?eventId=${event.id}`, { cookie: organiserCookie })).body.importedPlayers[0]
  await call(`/api/organiser/imported-players/${imported.id}/confirm`, { method: 'POST', cookie: organiserCookie, body: { showFideId: true, showClub: false } })
  const publicPlayer = (await call(`/api/events/${event.slug}/players`)).body.players[0]
  assert.equal(publicPlayer.group, 'Category B')
  assert.equal(publicPlayer.category, 'U19')
  assert.equal(publicPlayer.club, '')
})

test('offline registration is stored as a verified organiser-entered receipt', async () => {
  const event = (await call('/api/organiser/events', { method: 'POST', cookie: organiserCookie, body: {
    slug: 'offline-e2e', name: 'Offline Entry Test', starts: '2027-03-16T09:00:00+05:30',
    categories: [{ name: 'Open', ages: ['U19'] }], fee: 100, status: 'published', registrationMode: 'closed',
  } })).body.event
  const result = await call(`/api/organiser/events/${event.id}/offline-registration`, { method: 'POST', cookie: organiserCookie, body: {
    playerName: 'Synthetic Walk In', ageAtCutoff: 15, ageGroup: 'U19', phone: '9634191983', fideId: '87654321', aicfId: 'AICF-WALKIN-01', sex: 'male', amount: 100, reason: 'Synthetic local offline payment test', publicOptIn: true, publicName: 'Synthetic Walk In',
  } })
  assert.equal(result.status, 201, JSON.stringify(result.body))
  assert.equal(result.body.registration.status, 'confirmed')
  assert.equal(result.body.registration.payment.status, 'verified')
  assert.equal(result.body.registration.dateOfBirth, '')
  assert.equal(result.body.registration.aicfId, 'AICF-WALKIN-01')
  const publicList = await call('/api/events/offline-e2e/players')
  assert.equal(publicList.body.players[0].name, 'Synthetic Walk In')
  assert.equal(publicList.body.players[0].fideId, '87654321')
  assert.equal(publicList.body.players[0].aicfId, 'AICF-WALKIN-01')
  assert.equal(publicList.body.players[0].sex, 'male')
  assert.equal(JSON.stringify(publicList.body).includes('9634191983'), false)
})

test('paid native registration checks a decoded UPI QR, keeps proof private, and requires organiser review', async () => {
  const created = await call('/api/organiser/events', { method: 'POST', cookie: organiserCookie, body: {
    slug: 'paid-native-e2e', name: 'Paid Native Test Event', starts: '2027-05-20T09:00:00+05:30',
    registrationDeadline: '2027-05-19T18:00:00+05:30', eligibilityCutoff: '2027-05-20T00:00:00+05:30',
    categories: [{ name: 'Junior', ages: ['U19'], ageRules: [{ label: 'U19', minAge: 4, maxAge: 19 }] }],
    fee: 100, capacity: 4, status: 'published', registrationMode: 'native',
    payment: { payeeName: 'Mathura Chess Academy', upiId: 'mathura@icici' },
  } })
  const event = created.body.event
  assert.equal(created.status, 201)
  const invalidQr = await call(`/api/organiser/events/${event.id}/uploads/payment-qr`, { method: 'POST', cookie: organiserCookie, body: { dataBase64: Buffer.from('not-an-image').toString('base64') } })
  assert.equal(invalidQr.status, 400)
  const brochureFile = Buffer.from('%PDF-1.4\n% Synthetic local brochure test\n%%EOF')
  const brochure = await call(`/api/organiser/events/${event.id}/uploads/brochure`, { method: 'POST', cookie: organiserCookie, body: { dataBase64: brochureFile.toString('base64'), fileName: 'synthetic.pdf' } })
  assert.equal(brochure.status, 201)
  assert.equal((await fetch(`${baseUrl}${brochure.body.brochureUrl}`)).status, 200)
  const payload = 'upi://pay?pa=mathura%40icici&pn=Mathura%20Chess%20Academy&am=100&cu=INR'
  const qr = await QRCode.toBuffer(payload, { type: 'png', errorCorrectionLevel: 'M' })
  const bannerImage = new PNG({ width: 1200, height: 700 })
  let randomState = 17
  for (let i = 0; i < bannerImage.data.length; i += 4) { randomState = (randomState * 48271) % 2147483647; bannerImage.data[i] = randomState % 256; randomState = (randomState * 48271) % 2147483647; bannerImage.data[i + 1] = randomState % 256; randomState = (randomState * 48271) % 2147483647; bannerImage.data[i + 2] = randomState % 256; bannerImage.data[i + 3] = 255 }
  const bannerPng = PNG.sync.write(bannerImage)
  const banner = await call(`/api/organiser/events/${event.id}/uploads/banner`, { method: 'POST', cookie: organiserCookie, body: { dataBase64: bannerPng.toString('base64'), fileName: 'synthetic-banner.png', mimeType: 'image/png' } })
  assert.equal(banner.status, 201, JSON.stringify(banner.body))
  const publicImage = await fetch(`${baseUrl}${banner.body.bannerUrl}`)
  assert.equal(publicImage.status, 200)
  assert.equal(publicImage.headers.get('content-type'), 'image/jpeg')
  assert.ok(Number(publicImage.headers.get('content-length')) < bannerPng.length)
  assert.match(publicImage.headers.get('cache-control'), /immutable/)
  assert.equal((await call(`/api/events/${event.slug}`)).body.event.bannerUrl, banner.body.bannerUrl)
  const uploaded = await call(`/api/organiser/events/${event.id}/uploads/payment-qr`, { method: 'POST', cookie: organiserCookie, body: { dataBase64: qr.toString('base64') } })
  assert.equal(uploaded.status, 201, JSON.stringify(uploaded.body))
  assert.equal(uploaded.body.matchesConfiguredUpi, true)
  assert.equal(uploaded.body.decoded.amount, 100)
  await call(`/api/organiser/events/${event.id}/open`, { method: 'POST', cookie: organiserCookie, body: { method: 'native' } })
  assert.equal((await call('/api/events')).body.events.find(row => row.slug === event.slug).registrationOpen, true)

  function entry(name, phone) { return { playerName: name, dateOfBirth: '2014-04-03', ageAtCutoff: 12, ageGroup: 'U19', categoryName: 'Junior', phone, fideId: '12345678', aicfId: 'AICF-TEST-01', address: 'Private synthetic address', sex: 'female', guardianApproved: true, publicOptIn: true, publicName: 'Synthetic Public Junior', submissionKey: randomUUID(), statusToken: randomBytes(32).toString('base64url') } }
  const firstBody = entry('Synthetic Paid Player One', '9634191983')
  const first = await call(`/api/events/${event.slug}/registrations`, { method: 'POST', body: firstBody })
  assert.equal(first.status, 201)
  assert.equal(first.body.status, 'reserved')
  assert.equal(first.body.payment.amount, 100)
  await call(`/api/registration-status/${firstBody.statusToken}/payment`, { method: 'POST', body: { utr: 'SYNTHETICUTR1001' } })
  const screenshot = await call(`/api/registration-status/${firstBody.statusToken}/proof`, { method: 'POST', body: { dataBase64: qr.toString('base64') } })
  assert.equal(screenshot.status, 201)
  const firstAdmin = await call(`/api/organiser/registrations?eventId=${event.id}`, { cookie: organiserCookie })
  const firstAdminEntry = firstAdmin.body.registrations.find(row => row.reference === first.body.reference)
  const protectedProof = firstAdminEntry.payment.proofUrl
  assert.equal(firstAdminEntry.dateOfBirth, '2014-04-03')
  assert.equal(firstAdminEntry.age, 13)
  assert.equal(firstAdminEntry.aicfId, 'AICF-TEST-01')
  assert.equal(firstAdminEntry.address, 'Private synthetic address')
  assert.ok(protectedProof)
  assert.equal((await fetch(`${baseUrl}${protectedProof}`)).status, 401)
  const privateProof = await fetch(`${baseUrl}${protectedProof}`, { headers: { cookie: organiserCookie } })
  assert.equal(privateProof.status, 200)

  const secondBody = entry('Synthetic Paid Player Two', '9634191983')
  const second = await call(`/api/events/${event.slug}/registrations`, { method: 'POST', body: secondBody })
  assert.equal(second.status, 201)
  await call(`/api/registration-status/${secondBody.statusToken}/payment`, { method: 'POST', body: { utr: 'SYNTHETICUTR1001' } })
  const pending = await call(`/api/organiser/payments?eventId=${event.id}`, { cookie: organiserCookie })
  const firstReview = pending.body.payments.find(row => row.reference === first.body.reference)
  const secondReview = pending.body.payments.find(row => row.reference === second.body.reference)
  assert.equal(secondReview.payment.duplicateReference, true)
  const approved = await call(`/api/organiser/payments/${firstReview.payment.id}/approve`, { method: 'POST', cookie: organiserCookie, body: { verifiedAmount: 100, reason: 'Synthetic payment verified in test account' } })
  assert.equal(approved.body.registration.status, 'confirmed')
  const rejected = await call(`/api/organiser/payments/${secondReview.payment.id}/reject`, { method: 'POST', cookie: organiserCookie, body: { reason: 'Synthetic duplicate UTR rejection' } })
  assert.equal(rejected.body.registration.status, 'rejected')
  const players = await call(`/api/events/${event.slug}/players`)
  assert.equal(players.body.count, 1)
  assert.equal(players.body.players[0].name, 'Synthetic Public Junior')
  assert.equal(players.body.players[0].fideId, '12345678')
  assert.equal(players.body.players[0].aicfId, 'AICF-TEST-01')
  assert.equal(players.body.players[0].sex, 'female')
  const detailWithPlayers = await call(`/api/events/${event.slug}`)
  assert.equal(detailWithPlayers.body.players.length, 1)
  assert.equal(detailWithPlayers.body.players[0].name, 'Synthetic Public Junior')
  assert.equal(JSON.stringify(players.body).includes('9634191983'), false)
  assert.equal(JSON.stringify(players.body).includes('2014-04-03'), false)
  assert.equal(JSON.stringify(players.body).includes('Private synthetic address'), false)
  api.close()
  const afterRestart = await call(`/api/registration-status/${firstBody.statusToken}`)
  assert.equal(afterRestart.body.status, 'confirmed')
})

test('paid native registrations inherit the academy default QR and can restore it after an event override', async () => {
  const defaultQr = inspectUpiQr(readFileSync(path.join(process.cwd(), 'public/default-payment-qr.png')))
  assert.equal(defaultQr.upiId, 'mathurachess@ptyes')
  assert.equal(defaultQr.payeeName, 'ARJUN ARORA')
  assert.equal(defaultQr.amount, null)
  const created = await call('/api/organiser/events', { method: 'POST', cookie: organiserCookie, body: {
    slug: 'academy-default-qr', name: 'Academy Default QR Test', starts: '2027-07-20T09:00:00+05:30',
    categories: [{ name: 'Open', ages: ['Open'] }], fee: 125, status: 'published', registrationMode: 'native',
  } })
  assert.equal(created.status, 201)
  assert.equal(created.body.event.payment.payeeName, 'Arjun Arora')
  assert.equal(created.body.event.payment.upiId, 'mathurachess@ptyes')
  assert.equal(created.body.event.payment.qrMode, 'default')
  const publicEvent = (await call('/api/events/academy-default-qr')).body.event
  assert.equal(publicEvent.registrationOpen, true)
  assert.equal(publicEvent.payment.qrUrl, '/default-payment-qr.png')
  const registration = await call('/api/events/academy-default-qr/registrations', { method: 'POST', body: {
    playerName: 'Synthetic QR Player', dateOfBirth: '2014-04-03', ageAtCutoff: 12, ageGroup: 'Open', categoryName: 'Open', phone: '9634191983',
    guardianApproved: true, submissionKey: randomUUID(), statusToken: randomBytes(32).toString('base64url'),
  } })
  assert.equal(registration.status, 201)
  assert.equal(registration.body.payment.qrUrl, '/default-payment-qr.png')
  assert.equal(registration.body.status, 'reserved')
  assert.equal(registration.body.eligibilityReview, true)

  const bannerPng = await QRCode.toBuffer('synthetic tournament banner', { type: 'png' })
  const banner = await call(`/api/organiser/events/${created.body.event.id}/uploads/banner`, { method: 'POST', cookie: organiserCookie, body: { dataBase64: bannerPng.toString('base64'), fileName: 'banner.png' } })
  assert.equal(banner.status, 201, JSON.stringify(banner.body))
  const bannerEvent = (await call('/api/events/academy-default-qr')).body.event
  assert.equal(bannerEvent.bannerUrl, banner.body.bannerUrl)
  const publicBanner = await fetch(`${baseUrl}${banner.body.bannerUrl}`)
  assert.equal(publicBanner.status, 200)
  assert.equal(publicBanner.headers.get('content-type'), 'image/png')

  const customPayload = 'upi://pay?pa=mathura@icici&pn=Mathura%20Chess%20Academy'
  const customQr = await QRCode.toBuffer(customPayload, { type: 'png' })
  const override = await call(`/api/organiser/events/${created.body.event.id}/uploads/payment-qr`, { method: 'POST', cookie: organiserCookie, body: { dataBase64: customQr.toString('base64') } })
  assert.equal(override.status, 201)
  const customEvent = (await call('/api/events/academy-default-qr')).body.event
  assert.equal(customEvent.payment.qrUrl, '/api/events/academy-default-qr/payment-qr')

  const restored = await call(`/api/organiser/events/${created.body.event.id}/payment-settings`, { method: 'PUT', cookie: organiserCookie, body: { useDefault: true } })
  assert.equal(restored.status, 200)
  assert.equal(restored.body.payment.upiId, 'mathurachess@ptyes')
  const restoredEvent = (await call('/api/organiser/events', { cookie: organiserCookie })).body.events.find(event => event.slug === 'academy-default-qr')
  assert.equal(restoredEvent.payment.qrMode, 'default')
  assert.equal(restoredEvent.payment.qrUrl, '/default-payment-qr.png')
})

test('one-seat capacity is atomic and retrying the same submission key is idempotent', async () => {
  const event = (await call('/api/organiser/events', { method: 'POST', cookie: organiserCookie, body: {
    slug: 'capacity-race-e2e', name: 'Capacity Race Test', starts: '2027-06-20T09:00:00+05:30',
    eligibilityCutoff: '2027-06-20T00:00:00+05:30', categories: [{ name: 'Open', ages: ['U19'], ageRules: [{ label: 'U19', minAge: 4, maxAge: 19 }] }],
    fee: 0, capacity: 1, status: 'published', registrationMode: 'native',
  } })).body.event
  const makeEntry = (name, phone) => ({ playerName: name, dateOfBirth: '2011-04-03', ageAtCutoff: 15, ageGroup: 'U19', categoryName: 'Open', phone, guardianApproved: true, submissionKey: randomUUID(), statusToken: randomBytes(32).toString('base64url') })
  const same = makeEntry('Synthetic Idempotent Player', '9634191983')
  const [first, retry] = await Promise.all([
    call(`/api/events/${event.slug}/registrations`, { method: 'POST', body: same }),
    call(`/api/events/${event.slug}/registrations`, { method: 'POST', body: same }),
  ])
  assert.deepEqual([first.status, retry.status].sort(), [200, 201])
  assert.equal(first.body.reference, retry.body.reference)
  const next = await call(`/api/events/${event.slug}/registrations`, { method: 'POST', body: makeEntry('Synthetic Sibling', '9634191983') })
  assert.equal(next.status, 409)
})
