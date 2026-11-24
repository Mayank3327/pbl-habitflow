import Database from 'better-sqlite3'
import path from 'path'
import { fileURLToPath } from 'url'
import fs from 'fs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

// Store DB file in server/data/ regardless of whether running from src/ or dist/
const serverRoot = path.resolve(__dirname, '..', '..')
const DATA_DIR = path.join(serverRoot, 'data')
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true })

const DB_PATH = process.env.DB_PATH ?? path.join(DATA_DIR, 'habitflow.db')

let _db: Database.Database | null = null

export function getDb(): Database.Database {
  if (!_db) {
    _db = new Database(DB_PATH)
    _db.pragma('journal_mode = WAL')
    _db.pragma('foreign_keys = ON')
    _db.pragma('synchronous = NORMAL')
  }
  return _db
}

export function closeDb() {
  _db?.close()
  _db = null
}

export { DB_PATH }
