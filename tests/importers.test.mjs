import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as XLSX from '@stackline/xlsx'
import { extractChessResults, normalizeHeading, parseTournamentUrl, previewTabularImport } from '../server/importers.mjs'

test('import heading normalization is available to the event conflict checker', () => {
  assert.equal(normalizeHeading('Category–A / Rapid'), 'category a rapid')
})

test('provider URL recogniser accepts Chess-Results subdomains and query strings', () => {
  assert.deepEqual(parseTournamentUrl('https://s2.chess-results.com/tnr1572533.aspx?lan=1&art=1'), {
    provider: 'chess-results', providerId: '1572533', sourceUrl: 'https://s2.chess-results.com/tnr1572533.aspx?lan=1&art=1', host: 's2.chess-results.com',
  })
  assert.equal(parseTournamentUrl('https://chess-results.com/tnr1572523.aspx?lan=1').providerId, '1572523')
  assert.equal(parseTournamentUrl('https://www.chess.com/tournament/sample-event-2027').providerId, 'sample-event-2027')
  assert.throws(() => parseTournamentUrl('https://evilchess-results.com/tnr1572533.aspx'), /Supported links/)
  assert.throws(() => parseTournamentUrl('http://chess-results.com/tnr1572533.aspx'), /HTTPS/)
  assert.throws(() => parseTournamentUrl('https://www.chess.com/live'), /unsupported/)
})

test('Chess-Results parser handles reordered headings, missing ratings, groups, results and tie-breaks', () => {
  const html = readFileSync('tests/fixtures/chess-results-category-a.html', 'utf8')
  const result = extractChessResults(html, 'https://s2.chess-results.com/tnr1572533.aspx?lan=1', 'Category A')
  assert.equal(result.found.name, 'Fixture Open 2027')
  assert.equal(result.found.format, 'Swiss-System')
  assert.equal(result.found.rounds, 5)
  assert.equal(result.found.timeControl, '10+5')
  assert.equal(result.roster.length, 2)
  assert.equal(result.roster[0].points, 4.5)
  assert.deepEqual(result.roster[0].tieBreaks, [{ name: 'Buchholz', value: '18' }])
  assert.equal(result.roster[1].rating, null)
  assert.equal(result.pairings[0].result, '1-0')
  assert.match(result.brochureSuggestion, /fixture-brochure\.pdf$/)
})

test('CSV and XLSX imports use the same editable column-mapping parser', () => {
  const csv = readFileSync('tests/fixtures/starting-list.csv')
  const csvResult = previewTabularImport(csv, 'starting-list.csv')
  assert.equal(csvResult.count, 2)
  assert.equal(csvResult.players[0].fideId, '12345678')
  assert.equal(csvResult.players[1].title, 'WCM')

  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([
    ['Player Name', 'FIDE Number', 'Rapid Rating'],
    ['Synthetic Player', '22223333', 1320],
  ]), 'Starting list')
  const file = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' })
  const xlsxResult = previewTabularImport(file, 'synthetic.xlsx', { name: 'Player Name', fideId: 'FIDE Number', rating: 'Rapid Rating' })
  assert.equal(xlsxResult.players[0].name, 'Synthetic Player')
  assert.equal(xlsxResult.players[0].fideId, '22223333')
  assert.equal(xlsxResult.players[0].rating, 1320)
  assert.throws(() => previewTabularImport(Buffer.from('not a workbook'), 'bad.xlsx'), /valid \.xlsx/)
})
