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

test('Chess-Results repeated headers and duplicate identifiers are skipped, with age type kept separate from section', () => {
  const html = `<!doctype html><html><head><title>Fixture Rapid</title></head><body><p>Swiss-System Number of rounds5 Time control 15+5</p><table>
    <tr><th>Rank</th><th>Name</th><th>FideID</th><th>Rtg</th><th>Typ</th><th>Sex</th><th>Club</th><th>Points</th></tr>
    <tr><td>1</td><td>Unicode Player</td><td>12345678</td><td>1450</td><td>U11</td><td>F</td><td>Mathura Club</td><td>4.5</td></tr>
    <tr><td>Rank</td><td>Name</td><td>FideID</td><td>Rtg</td><td>Typ</td><td>Sex</td><td>Club</td><td>Points</td></tr>
    <tr><td>2</td><td>Unicode Player</td><td>12345678</td><td>1450</td><td>U11</td><td>F</td><td>Mathura Club</td><td>4.5</td></tr>
  </table></body></html>`
  const result = extractChessResults(html, 'https://s1.chess-results.com/tnr1234567.aspx?lan=1', 'Category B')
  assert.equal(result.found.rounds, 5)
  assert.equal(result.found.timeControl, '15+5')
  assert.equal(result.roster.length, 1)
  assert.equal(result.roster[0].name, 'Unicode Player')
  assert.equal(result.roster[0].category, 'U11')
  assert.equal(result.roster[0].groupName, 'Category B')
  assert.equal(result.roster[0].sex, 'female')
})

test('a starting list with rank but no played-score data is not treated as final standings', () => {
  const html = '<html><body><table><tr><th>Starting rank</th><th>Name</th><th>FideID</th><th>Rtg</th><th>Typ</th></tr><tr><td>1</td><td>Starting List Player</td><td>12345678</td><td>1400</td><td>U8</td></tr></table></body></html>'
  const result = extractChessResults(html, 'https://s1.chess-results.com/tnr1234567.aspx?lan=1', 'Category A')
  assert.equal(result.standingsAvailable, false)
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
