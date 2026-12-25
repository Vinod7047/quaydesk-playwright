// The database layer. One SQLite file (or in-memory database) holds everything.
import { DatabaseSync } from 'node:sqlite';
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS organisations (
    id    TEXT PRIMARY KEY,
    name  TEXT NOT NULL,
    kind  TEXT NOT NULL CHECK (kind IN ('company', 'individual'))
  );
  CREATE TABLE IF NOT EXISTS users (
    id        TEXT PRIMARY KEY,
    username  TEXT NOT NULL UNIQUE,
    password  TEXT NOT NULL,
    name      TEXT NOT NULL,
    role      TEXT NOT NULL CHECK (role IN ('company', 'agent', 'individual', 'officer'))
  );
  -- Which organisations a user may act for. Agents have several, others have one.
  CREATE TABLE IF NOT EXISTS memberships (
    user_id TEXT NOT NULL REFERENCES users(id),
    org_id  TEXT NOT NULL REFERENCES organisations(id),
    PRIMARY KEY (user_id, org_id)
  );
  CREATE TABLE IF NOT EXISTS passes (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    number       TEXT UNIQUE,
    org_id       TEXT NOT NULL REFERENCES organisations(id),
    holder_name  TEXT NOT NULL,
    document_no  TEXT NOT NULL,
    birth_date   TEXT NOT NULL,
    zone         TEXT NOT NULL CHECK (zone IN ('general', 'restricted')),
    status       TEXT NOT NULL CHECK (status IN ('active', 'on_hold', 'cancelled')),
    issued_on    TEXT NOT NULL,
    expires_on   TEXT NOT NULL,
    hold_reason  TEXT
  );
  CREATE TABLE IF NOT EXISTS applications (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    reference    TEXT UNIQUE,
    org_id       TEXT NOT NULL REFERENCES organisations(id),
    created_by   TEXT NOT NULL REFERENCES users(id),
    service      TEXT NOT NULL CHECK (service IN ('new', 'renew', 'cancel')),
    pass_id      INTEGER REFERENCES passes(id),
    status       TEXT NOT NULL CHECK (status IN
                   ('awaiting_payment', 'in_review', 'returned', 'approved', 'rejected', 'withdrawn')),
    details      TEXT NOT NULL,
    fee_total    INTEGER NOT NULL,
    created_at   TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS payments (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    application_id INTEGER NOT NULL REFERENCES applications(id),
    kind           TEXT NOT NULL CHECK (kind IN ('charge', 'refund')),
    amount         INTEGER NOT NULL,
    card_last4     TEXT NOT NULL,
    created_at     TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS events (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    application_id INTEGER NOT NULL REFERENCES applications(id),
    actor          TEXT NOT NULL,
    action         TEXT NOT NULL,
    note           TEXT,
    created_at     TEXT NOT NULL
  );
`;

export function openDatabase(file) {
  const sqlite = new DatabaseSync(file);
  sqlite.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  sqlite.exec(SCHEMA);

  return {
    one: (sql, ...params) => sqlite.prepare(sql).get(...params),
    all: (sql, ...params) => sqlite.prepare(sql).all(...params),
    run: (sql, ...params) => sqlite.prepare(sql).run(...params),
    // Runs several writes as one unit: all of them are saved, or none.
    transaction(work) {
      sqlite.exec('BEGIN IMMEDIATE');
      try {
        const result = work();
        sqlite.exec('COMMIT');
        return result;
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    },
  };
}

export function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  return `${salt}:${scryptSync(password, salt, 32).toString('hex')}`;
}

export function passwordMatches(password, stored) {
  const [salt, hash] = stored.split(':');
  return timingSafeEqual(Buffer.from(hash, 'hex'), scryptSync(password, salt, 32));
}
