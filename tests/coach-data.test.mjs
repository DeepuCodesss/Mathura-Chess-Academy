import test from 'node:test'
import assert from 'node:assert/strict'
import { coachProfiles } from '../src/coach-data.ts'

test('coach profiles have stable links, dated ratings, complete result records and valid evidence links', () => {
  assert.deepEqual(coachProfiles.map(coach => coach.slug), ['shiva-gautam', 'arjun-arora'])
  for (const coach of coachProfiles) {
    assert.match(coach.fideUrl, new RegExp(`/profile/${coach.fideId}$`))
    assert.equal(coach.ratings.month, 'December 2026')
    assert.ok(coach.highlights.length >= 4)
    assert.ok(coach.highlights.some(result => result.id === coach.featuredResult))
    assert.equal(new Set(coach.highlights.map(result => result.id)).size, coach.highlights.length)
    for (const result of coach.highlights) {
      for (const evidence of result.evidence || []) assert.match(evidence.url, /^https:\/\//)
    }
    for (const responsibility of coach.responsibilities) assert.ok(responsibility.event && responsibility.role && responsibility.date)
  }
  const shiva = coachProfiles[0]
  const arjun = coachProfiles[1]
  assert.equal(shiva.highlights.find(result => result.id === shiva.featuredResult).category, 'All India Below 1700 Rapid')
  assert.equal(shiva.highlights.find(result => result.id === shiva.featuredResult).score, '7½/8')
  assert.equal(arjun.highlights.find(result => result.id === arjun.featuredResult).score, '5½/7')
  assert.match(arjun.highlights.find(result => result.id === arjun.featuredResult).note, /four wins, three draws/i)
})
