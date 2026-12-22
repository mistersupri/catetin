import type { DatabaseSync as DatabaseSyncType } from 'node:sqlite';

// Loaded via getBuiltinModule: bundlers strip the `node:` prefix from `sqlite`, which breaks the import.
const { DatabaseSync } = process.getBuiltinModule('node:sqlite');
type DatabaseSync = DatabaseSyncType;

const MIGRATIONS: string[] = [
  `
  CREATE TABLE users (
    id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
    password_hash TEXT NOT NULL, created_at TEXT NOT NULL
  );
  CREATE TABLE spaces (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL,
    invite_code TEXT NOT NULL UNIQUE, owner_id TEXT NOT NULL REFERENCES users(id), created_at TEXT NOT NULL
  );
  CREATE TABLE members (
    space_id TEXT NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id), role TEXT NOT NULL, joined_at TEXT NOT NULL,
    PRIMARY KEY (space_id, user_id)
  );
  CREATE TABLE wallets (
    id TEXT PRIMARY KEY, space_id TEXT NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
    name TEXT NOT NULL, type TEXT NOT NULL, initial_balance INTEGER NOT NULL, created_at TEXT NOT NULL
  );
  CREATE TABLE categories (
    id TEXT PRIMARY KEY, space_id TEXT NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
    name TEXT NOT NULL, type TEXT NOT NULL, icon TEXT NOT NULL
  );
  CREATE TABLE transactions (
    id TEXT PRIMARY KEY, space_id TEXT NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
    type TEXT NOT NULL, amount INTEGER NOT NULL, wallet_id TEXT NOT NULL REFERENCES wallets(id),
    to_wallet_id TEXT REFERENCES wallets(id), category_id TEXT REFERENCES categories(id),
    note TEXT NOT NULL, date TEXT NOT NULL, created_by TEXT NOT NULL, created_at TEXT NOT NULL
  );
  CREATE INDEX idx_tx_space_date ON transactions(space_id, date);
  CREATE TABLE budgets (
    id TEXT PRIMARY KEY, space_id TEXT NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
    category_id TEXT NOT NULL REFERENCES categories(id), amount INTEGER NOT NULL,
    UNIQUE (space_id, category_id)
  );
  CREATE TABLE goals (
    id TEXT PRIMARY KEY, space_id TEXT NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
    name TEXT NOT NULL, icon TEXT NOT NULL, target_amount INTEGER NOT NULL,
    saved_amount INTEGER NOT NULL, target_date TEXT, created_at TEXT NOT NULL
  );
  CREATE TABLE holdings (
    id TEXT PRIMARY KEY, space_id TEXT NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
    kind TEXT NOT NULL, symbol TEXT NOT NULL, name TEXT NOT NULL, quantity REAL NOT NULL,
    avg_cost REAL NOT NULL, manual_price INTEGER, manual_price_at TEXT, created_at TEXT NOT NULL,
    UNIQUE (space_id, kind, symbol)
  );
  CREATE TABLE holding_trades (
    id TEXT PRIMARY KEY, holding_id TEXT NOT NULL REFERENCES holdings(id) ON DELETE CASCADE,
    side TEXT NOT NULL, quantity REAL NOT NULL, price INTEGER NOT NULL, date TEXT NOT NULL, created_by TEXT NOT NULL
  );
  `,
  `
  CREATE TABLE debts (
    id TEXT PRIMARY KEY, space_id TEXT NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
    kind TEXT NOT NULL, person TEXT NOT NULL, amount INTEGER NOT NULL, paid_amount INTEGER NOT NULL,
    due_date TEXT, note TEXT NOT NULL, created_by TEXT NOT NULL, created_at TEXT NOT NULL
  );
  `,
  `
  CREATE TABLE captures (
    id TEXT PRIMARY KEY, space_id TEXT NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id), source TEXT NOT NULL, external_id TEXT NOT NULL,
    type TEXT NOT NULL, amount INTEGER NOT NULL, merchant TEXT NOT NULL, note TEXT NOT NULL,
    category_id TEXT REFERENCES categories(id), occurred_at TEXT NOT NULL, reference TEXT,
    status TEXT NOT NULL, duplicate_of TEXT, transaction_id TEXT, created_at TEXT NOT NULL,
    UNIQUE (space_id, source, external_id)
  );
  CREATE INDEX idx_captures_space_status ON captures(space_id, status, occurred_at);
  CREATE TABLE gmail_connections (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    space_id TEXT NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
    email TEXT NOT NULL, refresh_token_enc TEXT NOT NULL, connected_at TEXT NOT NULL, last_sync_at TEXT
  );
  `,
  `
  CREATE TABLE reminders (
    id TEXT PRIMARY KEY, space_id TEXT NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
    kind TEXT NOT NULL, title TEXT NOT NULL, amount INTEGER, due_date TEXT NOT NULL,
    repeat TEXT NOT NULL, remind_days_before INTEGER NOT NULL, done_at TEXT,
    created_by TEXT NOT NULL, created_at TEXT NOT NULL
  );
  CREATE INDEX idx_reminders_space_open ON reminders(space_id, done_at, due_date);
  `,
  `
  ALTER TABLE budgets ADD COLUMN rollover TEXT NOT NULL DEFAULT 'none';
  ALTER TABLE budgets ADD COLUMN start_month TEXT;
  ALTER TABLE budgets ADD COLUMN end_month TEXT;
  `,
  `
  CREATE TABLE telegram_links (
    chat_id TEXT PRIMARY KEY, user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    space_id TEXT NOT NULL REFERENCES spaces(id) ON DELETE CASCADE, linked_at TEXT NOT NULL
  );
  CREATE TABLE telegram_codes (
    code TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    space_id TEXT NOT NULL REFERENCES spaces(id) ON DELETE CASCADE, expires_at TEXT NOT NULL
  );
  `,
  `
  ALTER TABLE debts ADD COLUMN remind_days_before INTEGER NOT NULL DEFAULT 3;
  `,
];

/** Opens the database and applies pending migrations (tracked in `PRAGMA user_version`). */
export function openDatabase(file: string): DatabaseSync {
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  const current = (db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version;
  for (let v = current; v < MIGRATIONS.length; v++) {
    db.exec('BEGIN');
    try {
      db.exec(MIGRATIONS[v]!);
      db.exec(`PRAGMA user_version = ${v + 1}`);
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }
  return db;
}

export function inTransaction<T>(db: DatabaseSync, fn: () => T): T {
  db.exec('BEGIN');
  try {
    const r = fn();
    db.exec('COMMIT');
    return r;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}
