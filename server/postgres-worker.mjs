import { parentPort, workerData } from 'node:worker_threads'
import pg from 'pg'

const { Client } = pg
pg.types.setTypeParser(20, value => Number(value))
// Supabase documents `sslmode=require` for encrypted pooler connections. When
// a root certificate is supplied, also verify the server certificate.
const databaseCa = workerData.databaseCa.replace(/\\n/g, '\n')
const ssl = databaseCa ? { ca: databaseCa, rejectUnauthorized: true } : { rejectUnauthorized: false }
const client = new Client({ connectionString: workerData.connectionString, ssl, connectionTimeoutMillis: 15000, statement_timeout: 30000 })
let connectionError
try { await client.connect() } catch (error) { connectionError = error }

function respond(shared, payload) {
  const view = new Int32Array(shared, 0, 1)
  const bytes = new Uint8Array(shared, 4)
  const encoded = Buffer.from(JSON.stringify(payload))
  if (encoded.length > bytes.length) payload = { error: 'Database response exceeded the configured response buffer.' }
  const finalBytes = Buffer.from(JSON.stringify(payload))
  bytes.set(finalBytes.subarray(0, bytes.length))
  Atomics.store(view, 0, Math.min(finalBytes.length, bytes.length))
  Atomics.notify(view, 0)
}

parentPort.on('message', async message => {
  try {
    if (connectionError) throw connectionError
    if (message.kind === 'query') {
      const result = message.params?.length ? await client.query(message.sql, message.params) : await client.query(message.sql)
      respond(message.shared, { rows: result.rows || [], rowCount: result.rowCount || 0 })
    } else if (message.kind === 'storage-upload' || message.kind === 'storage-download' || message.kind === 'storage-delete') {
      const base = `${workerData.supabaseUrl.replace(/\/$/, '')}/storage/v1/object/${encodeURIComponent(workerData.bucket)}/${message.name.split('/').map(encodeURIComponent).join('/')}`
      const headers = { apikey: workerData.serviceKey, authorization: `Bearer ${workerData.serviceKey}` }
      let response
      if (message.kind === 'storage-upload') {
        headers['content-type'] = message.contentType
        headers['x-upsert'] = 'false'
        response = await fetch(base, { method: 'POST', headers, body: Buffer.from(message.data) })
      } else if (message.kind === 'storage-download') {
        response = await fetch(base, { method: 'GET', headers })
      } else response = await fetch(base, { method: 'DELETE', headers })
      if (!response.ok && !(message.kind === 'storage-delete' && response.status === 404)) {
        throw new Error(`Supabase Storage returned ${response.status}: ${(await response.text()).slice(0, 500)}`)
      }
      if (message.kind === 'storage-download') respond(message.shared, { data: Buffer.from(await response.arrayBuffer()).toString('base64') })
      else respond(message.shared, { ok: true })
    }
  } catch (error) {
    respond(message.shared, { error: error instanceof Error ? error.message : 'Remote database operation failed.', code: error?.code })
  }
})
