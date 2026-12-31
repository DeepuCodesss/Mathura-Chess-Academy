import { Worker } from 'node:worker_threads'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const workerPath = path.join(path.dirname(fileURLToPath(import.meta.url)), 'postgres-worker.mjs')
const RESPONSE_BYTES = 24 * 1024 * 1024

export function postgresSql(sql) {
  let index = 0
  const ignoreConflicts = /\bINSERT\s+OR\s+IGNORE\s+INTO\b/i.test(sql)
  let translated = sql.replace(/\?/g, () => `$${++index}`)
  translated = translated.replace(/\bINSERT\s+OR\s+IGNORE\s+INTO\b/ig, 'INSERT INTO')
  translated = translated.replace(/\s+COLLATE\s+NOCASE\b/ig, '')
  translated = translated.replace(/\((\$\d+)\s+IS\s+NULL/ig, '($1::text IS NULL')
  if (ignoreConflicts) translated += ' ON CONFLICT DO NOTHING'
  if (/^\s*INSERT\s+INTO\s+\w+/i.test(translated) && !/\bRETURNING\b/i.test(translated)) {
    const table = /^\s*INSERT\s+INTO\s+(\w+)/i.exec(translated)?.[1]
    if (table && !new Set(['schema_migrations', 'organiser_sessions']).has(table.toLowerCase())) translated += ' RETURNING id'
  }
  return translated
}

function postgresMigration(sql) {
  return sql
    .replace(/\bINTEGER\s+PRIMARY\s+KEY\s+AUTOINCREMENT\b/gi, 'BIGSERIAL PRIMARY KEY')
    .replace(/\bINTEGER\b/gi, 'BIGINT')
}

export function createPostgresDatabase(root) {
  const connectionString = process.env.DATABASE_URL
  const supabaseUrl = process.env.SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY
  const bucket = process.env.SUPABASE_STORAGE_BUCKET || 'mathura-uploads'
  if (!connectionString) throw new Error('DATABASE_URL is required when using Supabase Postgres.')

  const shared = new SharedArrayBuffer(RESPONSE_BYTES + 4)
  const signal = new Int32Array(shared, 0, 1)
  const bytes = new Uint8Array(shared, 4)
  const worker = new Worker(workerPath, { workerData: { connectionString, supabaseUrl, serviceKey, bucket, databaseCa: process.env.SUPABASE_DB_CA || '' } })
  worker.on('error', error => process.stderr.write(`Postgres worker error: ${error.message}\n`))

  function request(kind, details = {}) {
    Atomics.store(signal, 0, 0)
    bytes.fill(0)
    worker.postMessage({ kind, shared, ...details })
    const waitResult = Atomics.wait(signal, 0, 0, 35000)
    if (waitResult === 'timed-out') throw new Error('Supabase operation timed out after 35 seconds.')
    const length = Atomics.load(signal, 0)
    let result
    try { result = JSON.parse(Buffer.from(bytes.subarray(0, length)).toString()) }
    catch { throw new Error('Supabase returned an unreadable database response.') }
    if (result?.error) {
      const error = new Error(result.error)
      if (result.code) error.code = result.code
      throw error
    }
    return result
  }

  return {
    exec(sql) {
      const translated = postgresMigration(sql).replace(/\bBEGIN\s+IMMEDIATE\b/gi, 'BEGIN')
      if (translated.trim()) request('query', { sql: translated, params: [] })
    },
    prepare(sql) {
      const query = postgresSql(sql)
      return {
        get(...params) { return request('query', { sql: query, params }).rows[0] },
        all(...params) { return request('query', { sql: query, params }).rows },
        run(...params) {
          const result = request('query', { sql: query, params })
          return { changes: result.rowCount, lastInsertRowid: result.rows[0]?.id ?? 0 }
        },
      }
    },
    isRemote: true,
    storageUpload(name, buffer, contentType) {
      if (!supabaseUrl || !serviceKey) throw new Error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in Render to enable persistent uploads.')
      return request('storage-upload', { name, data: buffer, contentType })
    },
    storageDownload(name) {
      if (!supabaseUrl || !serviceKey) throw new Error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in Render to enable persistent uploads.')
      const result = request('storage-download', { name }); return Buffer.from(result.data, 'base64')
    },
    storageDelete(name) {
      if (!supabaseUrl || !serviceKey) throw new Error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in Render to enable persistent uploads.')
      return request('storage-delete', { name })
    },
    close() { void worker.terminate() },
  }
}
