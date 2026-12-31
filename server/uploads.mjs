import { createHash, randomBytes } from 'node:crypto'
import { mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { PNG } from 'pngjs'
import jpeg from 'jpeg-js'
import jsQR from 'jsqr'

const MAX_IMAGE_BYTES = 6 * 1024 * 1024
const MAX_PDF_BYTES = 15 * 1024 * 1024
const MAX_QR_PIXELS = 16_000_000

function parseUpiPayload(value) {
  let parsed
  try { parsed = new URL(value) } catch { throw new Error('The uploaded QR does not contain a valid UPI payment destination.') }
  if (parsed.protocol !== 'upi:' || parsed.hostname !== 'pay') throw new Error('The uploaded QR must be a UPI pay QR.')
  const upiId = (parsed.searchParams.get('pa') || '').trim()
  const payeeName = (parsed.searchParams.get('pn') || '').trim()
  const amountValue = (parsed.searchParams.get('am') || '').trim()
  const currency = (parsed.searchParams.get('cu') || 'INR').toUpperCase()
  if (!/^[\w.-]{2,256}@[\w.-]{2,64}$/.test(upiId) || !payeeName || currency !== 'INR') throw new Error('The UPI QR must include a valid payee ID, payee name and INR currency.')
  const amount = amountValue ? Number(amountValue) : null
  if (amountValue && (!Number.isFinite(amount) || amount <= 0 || amount > 10000000)) throw new Error('The UPI QR contains an invalid fixed amount.')
  return { upiId, payeeName, amount, currency, transactionNote: parsed.searchParams.get('tn') || '' }
}

function decodeImage(buffer) {
  let decoded
  if (buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
    try { decoded = PNG.sync.read(buffer, { skipRescale: true }) } catch { throw new Error('The PNG file is damaged or invalid.') }
  } else if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer.at(-2) === 0xff && buffer.at(-1) === 0xd9) {
    try { decoded = jpeg.decode(buffer, { useTArray: true, formatAsRGBA: true, maxResolutionInMP: 16 }) } catch { throw new Error('The JPEG file is damaged or invalid.') }
  } else throw new Error('Choose a real PNG or JPEG image. The extension alone is not accepted.')
  if (!decoded.width || !decoded.height || decoded.width * decoded.height > MAX_QR_PIXELS) throw new Error('Image dimensions exceed the 16 megapixel limit.')
  return { data: new Uint8ClampedArray(decoded.data), width: decoded.width, height: decoded.height, mimeType: Buffer.isBuffer(buffer) && buffer[0] === 0x89 ? 'image/png' : 'image/jpeg' }
}

export function inspectUpiQr(buffer) {
  if (buffer.length > MAX_IMAGE_BYTES) throw new Error('Images are limited to 6 MB.')
  const image = decodeImage(buffer)
  const decoded = jsQR(image.data, image.width, image.height, { inversionAttempts: 'attemptBoth' })
  if (!decoded?.data) throw new Error('No scannable QR code was found in that image.')
  const payload = parseUpiPayload(decoded.data)
  return { ...payload, payload: decoded.data, mimeType: image.mimeType }
}

export function inspectImage(buffer) {
  if (buffer.length > MAX_IMAGE_BYTES) throw new Error('Images are limited to 6 MB.')
  const image = decodeImage(buffer)
  return { mimeType: image.mimeType, width: image.width, height: image.height }
}

export function inspectPdf(buffer) {
  if (!buffer.length || buffer.length > MAX_PDF_BYTES) throw new Error('PDF brochures are limited to 15 MB.')
  if (buffer.subarray(0, 5).toString('ascii') !== '%PDF-') throw new Error('The uploaded brochure is not a valid PDF file.')
  if (!buffer.subarray(Math.max(0, buffer.length - 2048)).toString('latin1').includes('%%EOF')) throw new Error('The PDF file is incomplete or damaged.')
  return { mimeType: 'application/pdf' }
}

function storageDirectory(root) {
  const dir = path.resolve(process.env.MATHURA_UPLOAD_DIR || path.join(root, '.local', 'uploads'))
  mkdirSync(dir, { recursive: true })
  return dir
}

export function saveUpload(root, db, kind, buffer, options = {}) {
  let detected
  if (kind === 'brochure') detected = options.image ? inspectImage(buffer) : inspectPdf(buffer)
  else if (kind === 'payment-qr') detected = inspectUpiQr(buffer)
  else if (kind === 'payment-proof') detected = inspectImage(buffer)
  else throw new Error('This upload type is not supported.')
  if ((kind === 'brochure' && !options.tournamentId) || (kind === 'payment-proof' && !options.registrationId)) throw new Error('This upload needs a valid event or entry.')
  const uploadKey = `up_${randomBytes(24).toString('base64url')}`
  const storageName = `${randomBytes(24).toString('hex')}.bin`
  const storagePath = db.storageUpload ? storageName : path.join(storageDirectory(root), storageName)
  if (db.storageUpload) db.storageUpload(storageName, buffer, detected.mimeType)
  else writeFileSync(storagePath, buffer, { flag: 'wx' })
  try {
    const result = db.prepare('INSERT INTO uploads(upload_key,kind,storage_name,mime_type,byte_size,sha256,tournament_id,registration_id,created_at) VALUES(?,?,?,?,?,?,?,?,?)')
      .run(uploadKey, kind, storageName, detected.mimeType, buffer.length, createHash('sha256').update(buffer).digest('hex'), options.tournamentId || null, options.registrationId || null, new Date().toISOString())
    return { id: Number(result.lastInsertRowid), uploadKey, storagePath, detected }
  } catch (error) {
    if (db.storageDelete) db.storageDelete(storageName)
    else unlinkSync(storagePath)
    throw error
  }
}

export function readUpload(root, db, uploadKey, expectedKind) {
  const upload = db.prepare('SELECT * FROM uploads WHERE upload_key = ? AND kind = ? AND deleted_at = \'\'').get(uploadKey, expectedKind)
  if (!upload) return null
  const storagePath = db.storageDownload ? upload.storage_name : path.join(storageDirectory(root), upload.storage_name)
  return { upload, buffer: db.storageDownload ? db.storageDownload(upload.storage_name) : readFileSync(storagePath), storagePath }
}

export function removeUpload(root, db, uploadKey) {
  const item = db.prepare("SELECT * FROM uploads WHERE upload_key = ? AND deleted_at = ''").get(uploadKey)
  if (!item) return false
  try {
    if (db.storageDelete) db.storageDelete(item.storage_name)
    else unlinkSync(path.join(storageDirectory(root), item.storage_name))
  } catch { /* A missing file still gets tombstoned. */ }
  db.prepare('UPDATE uploads SET deleted_at = ? WHERE id = ?').run(new Date().toISOString(), item.id)
  return true
}
