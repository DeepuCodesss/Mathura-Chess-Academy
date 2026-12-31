import test from 'node:test'
import assert from 'node:assert/strict'
import { postgresSql } from '../server/postgres.mjs'

test('Postgres query adapter converts SQLite placeholders and case-insensitive clauses', () => {
  assert.equal(
    postgresSql('SELECT * FROM registrations WHERE tournament_id=? AND player_name COLLATE NOCASE=?'),
    'SELECT * FROM registrations WHERE tournament_id=$1 AND player_name=$2',
  )
})

test('Postgres query adapter translates nullable filters with an explicit type', () => {
  assert.equal(postgresSql('SELECT id FROM registrations WHERE (? IS NULL OR tournament_id=?)'),
    'SELECT id FROM registrations WHERE ($1::text IS NULL OR tournament_id=$2)')
})

test('Postgres inserts return identifiers and preserve conflict handling order', () => {
  assert.equal(postgresSql('INSERT OR IGNORE INTO tournaments(slug) VALUES(?)'),
    'INSERT INTO tournaments(slug) VALUES($1) ON CONFLICT DO NOTHING RETURNING id')
  assert.equal(postgresSql('INSERT INTO registrations(player_name) VALUES(?)'),
    'INSERT INTO registrations(player_name) VALUES($1) RETURNING id')
  assert.equal(postgresSql('INSERT INTO organiser_sessions(token_hash, created_at, expires_at) VALUES(?,?,?)'),
    'INSERT INTO organiser_sessions(token_hash, created_at, expires_at) VALUES($1,$2,$3)')
})
