import { mkdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const databasePath = path.resolve(process.env.MATHURA_DB_PATH || path.join(root,'.local','tournaments.sqlite'))
const backupDir = path.resolve(process.env.MATHURA_BACKUP_DIR || path.join(root,'.local','backups'))
mkdirSync(backupDir,{recursive:true})
const name = `tournaments-${new Date().toISOString().replace(/[:.]/g,'-')}.sqlite`
const output = path.join(backupDir,name).replace(/'/g,"''")
const db = new DatabaseSync(databasePath)
try { db.exec(`VACUUM INTO '${output}'`); process.stdout.write(`Backup created: ${path.join(backupDir,name)}\n`) }
finally { db.close() }
