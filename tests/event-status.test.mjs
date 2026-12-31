import test from 'node:test'
import assert from 'node:assert/strict'
import { eventStatus } from '../src/event-status.mjs'

const now = Date.parse('2026-12-31T12:00:00+05:30')
const base = { slug: 'sample-event', name: 'Sample event', starts: '2027-01-03T09:30:00+05:30', fee: 100, categories: [], status: 'published' }

test('published events without a confirmed form offer an enquiry', () => {
  assert.deepEqual(eventStatus(base, now), { action: 'enquiry', status: 'Registration not confirmed' })
})

test('an open event uses only its approved HTTPS registration URL', () => {
  assert.equal(eventStatus({ ...base, status: 'open', registrationUrl: 'https://example.com/entry' }, now).action, 'form')
  assert.equal(eventStatus({ ...base, status: 'open', registrationUrl: 'http://example.com/entry' }, now).action, 'enquiry')
  assert.equal(eventStatus({ ...base, status: 'open' }, now).action, 'enquiry')
})

test('a supplied deadline closes registration at the exact IST cutoff', () => {
  const event = { ...base, status: 'open', registrationUrl: 'https://example.com/entry', registrationDeadline: '2027-01-01T18:00:00+05:30' }
  assert.equal(eventStatus(event, Date.parse('2027-01-01T17:59:59+05:30')).action, 'form')
  assert.deepEqual(eventStatus(event, Date.parse('2027-01-01T18:00:00+05:30')), { action: 'none', status: 'Registration closed' })
})

test('closed, cancelled, past, and draft events have no registration action', () => {
  assert.equal(eventStatus({ ...base, status: 'closed' }, now).action, 'none')
  assert.equal(eventStatus({ ...base, status: 'cancelled' }, now).status, 'Event cancelled')
  assert.equal(eventStatus({ ...base, starts: '2026-12-31T11:59:59+05:30' }, now).status, 'Event ended')
  assert.equal(eventStatus({ ...base, status: 'draft' }, now).status, 'Not published')
})

test('the event status API does not expose a preview action', () => {
  assert.equal(eventStatus(base, now).action, 'enquiry')
})
