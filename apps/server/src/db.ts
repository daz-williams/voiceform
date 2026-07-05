import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import type {
  ChatMessage,
  DeliveryRecord,
  DestinationSelection,
  Submission,
  Theme,
  VoiceForm,
} from '@voiceform/core';

export interface UserRow {
  id: string;
  email: string;
  role: string;
  salt: string;
  hash: string;
  createdAt: string;
}

interface RawUser {
  id: string;
  email: string;
  role: string;
  salt: string;
  hash: string;
  created_at: string;
}

/**
 * Storage layer backed by Node's built-in SQLite — no native modules, no
 * external database, nothing to configure. The database file lives in
 * ./data/voiceform.sqlite next to wherever the server is started.
 *
 * Forms and submissions are stored as JSON documents, which keeps the schema
 * stable while the data model evolves.
 */
export class Store {
  private db: DatabaseSync;
  readonly dataDir: string;

  constructor(dataDir: string) {
    this.dataDir = dataDir;
    mkdirSync(dataDir, { recursive: true });
    this.db = new DatabaseSync(path.join(dataDir, 'voiceform.sqlite'));
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS forms (
        id TEXT PRIMARY KEY,
        data TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS submissions (
        id TEXT PRIMARY KEY,
        form_id TEXT NOT NULL,
        data TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_submissions_form ON submissions(form_id);
      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS themes (
        id TEXT PRIMARY KEY,
        data TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL UNIQUE,
        role TEXT NOT NULL,
        salt TEXT NOT NULL,
        hash TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        form_id TEXT NOT NULL,
        kind TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_events_form ON events(form_id);
      CREATE TABLE IF NOT EXISTS deliveries (
        id TEXT PRIMARY KEY,
        form_id TEXT NOT NULL,
        data TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_deliveries_form ON deliveries(form_id);
    `);
  }

  // ---- Forms ----

  listForms(): VoiceForm[] {
    const rows = this.db
      .prepare('SELECT data FROM forms ORDER BY updated_at DESC')
      .all() as Array<{ data: string }>;
    return rows.map((r) => JSON.parse(r.data));
  }

  getForm(id: string): VoiceForm | undefined {
    const row = this.db.prepare('SELECT data FROM forms WHERE id = ?').get(id) as
      | { data: string }
      | undefined;
    return row ? JSON.parse(row.data) : undefined;
  }

  saveForm(form: VoiceForm): VoiceForm {
    const now = new Date().toISOString();
    const existing = this.getForm(form.id);
    const record: VoiceForm = {
      ...form,
      createdAt: existing?.createdAt ?? form.createdAt ?? now,
      updatedAt: now,
    };
    this.db
      .prepare(
        `INSERT INTO forms (id, data, created_at, updated_at) VALUES (?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`
      )
      .run(record.id, JSON.stringify(record), record.createdAt, record.updatedAt);
    return record;
  }

  deleteForm(id: string): void {
    this.db.prepare('DELETE FROM forms WHERE id = ?').run(id);
    this.db.prepare('DELETE FROM submissions WHERE form_id = ?').run(id);
  }

  // ---- Submissions ----

  createSubmission(
    formId: string,
    values: Record<string, unknown>,
    transcript: ChatMessage[]
  ): Submission {
    const submission: Submission = {
      id: randomUUID(),
      formId,
      values,
      transcript,
      createdAt: new Date().toISOString(),
    };
    this.db
      .prepare('INSERT INTO submissions (id, form_id, data, created_at) VALUES (?, ?, ?, ?)')
      .run(submission.id, formId, JSON.stringify(submission), submission.createdAt);
    return submission;
  }

  listSubmissions(formId: string): Submission[] {
    const rows = this.db
      .prepare('SELECT data FROM submissions WHERE form_id = ? ORDER BY created_at DESC')
      .all(formId) as Array<{ data: string }>;
    return rows.map((r) => JSON.parse(r.data));
  }

  countSubmissions(formId: string): number {
    const row = this.db
      .prepare('SELECT COUNT(*) AS n FROM submissions WHERE form_id = ?')
      .get(formId) as { n: number };
    return row.n;
  }

  // ---- Themes ----

  listThemes(): Theme[] {
    const rows = this.db
      .prepare('SELECT data FROM themes ORDER BY updated_at DESC')
      .all() as Array<{ data: string }>;
    return rows.map((r) => JSON.parse(r.data));
  }

  getTheme(id: string): Theme | undefined {
    const row = this.db.prepare('SELECT data FROM themes WHERE id = ?').get(id) as
      | { data: string }
      | undefined;
    return row ? JSON.parse(row.data) : undefined;
  }

  saveTheme(theme: Theme): Theme {
    const now = new Date().toISOString();
    const existing = this.getTheme(theme.id);
    const record: Theme = {
      ...theme,
      createdAt: existing?.createdAt ?? theme.createdAt ?? now,
      updatedAt: now,
    };
    this.db
      .prepare(
        `INSERT INTO themes (id, data, created_at, updated_at) VALUES (?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`
      )
      .run(record.id, JSON.stringify(record), record.createdAt, record.updatedAt);
    return record;
  }

  deleteTheme(id: string): void {
    this.db.prepare('DELETE FROM themes WHERE id = ?').run(id);
  }

  countThemes(): number {
    const row = this.db.prepare('SELECT COUNT(*) AS n FROM themes').get() as { n: number };
    return row.n;
  }

  /** Forms currently linked to a theme — guards deletion in the API. */
  formsUsingTheme(themeId: string): VoiceForm[] {
    return this.listForms().filter((f) => f.themeId === themeId);
  }

  // ---- Users ----

  createUser(user: { email: string; role: string; salt: string; hash: string }): UserRow {
    const row: UserRow = {
      id: randomUUID(),
      ...user,
      createdAt: new Date().toISOString(),
    };
    this.db
      .prepare('INSERT INTO users (id, email, role, salt, hash, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(row.id, row.email, row.role, row.salt, row.hash, row.createdAt);
    return row;
  }

  getUserByEmail(email: string): UserRow | undefined {
    return this.rowToUser(
      this.db.prepare('SELECT * FROM users WHERE email = ?').get(email) as unknown as RawUser | undefined
    );
  }

  getUser(id: string): UserRow | undefined {
    return this.rowToUser(
      this.db.prepare('SELECT * FROM users WHERE id = ?').get(id) as unknown as RawUser | undefined
    );
  }

  listUsers(): UserRow[] {
    const rows = this.db.prepare('SELECT * FROM users ORDER BY created_at').all() as unknown as RawUser[];
    return rows.map((r) => this.rowToUser(r)!);
  }

  updateUser(id: string, patch: Partial<Pick<UserRow, 'role' | 'salt' | 'hash'>>): void {
    const existing = this.getUser(id);
    if (!existing) return;
    this.db
      .prepare('UPDATE users SET role = ?, salt = ?, hash = ? WHERE id = ?')
      .run(patch.role ?? existing.role, patch.salt ?? existing.salt, patch.hash ?? existing.hash, id);
  }

  deleteUser(id: string): void {
    this.db.prepare('DELETE FROM users WHERE id = ?').run(id);
  }

  countUsers(): number {
    return (this.db.prepare('SELECT COUNT(*) AS n FROM users').get() as { n: number }).n;
  }

  private rowToUser(r: RawUser | undefined): UserRow | undefined {
    if (!r) return undefined;
    return { id: r.id, email: r.email, role: r.role, salt: r.salt, hash: r.hash, createdAt: r.created_at };
  }

  // ---- Analytics events ----

  recordEvent(formId: string, kind: 'start' | 'submit'): void {
    this.db
      .prepare('INSERT INTO events (form_id, kind, created_at) VALUES (?, ?, ?)')
      .run(formId, kind, new Date().toISOString());
  }

  /** Aggregate counts per form per kind, plus daily counts for the last N days. */
  eventStats(days = 14): {
    totals: Array<{ formId: string; kind: string; n: number }>;
    daily: Array<{ day: string; formId: string; kind: string; n: number }>;
  } {
    const since = new Date(Date.now() - days * 86_400_000).toISOString();
    const totals = this.db
      .prepare('SELECT form_id AS formId, kind, COUNT(*) AS n FROM events GROUP BY form_id, kind')
      .all() as Array<{ formId: string; kind: string; n: number }>;
    const daily = this.db
      .prepare(
        `SELECT substr(created_at, 1, 10) AS day, form_id AS formId, kind, COUNT(*) AS n
         FROM events WHERE created_at >= ? GROUP BY day, form_id, kind ORDER BY day`
      )
      .all(since) as Array<{ day: string; formId: string; kind: string; n: number }>;
    return { totals, daily };
  }

  // ---- Destinations ----

  /**
   * Per-form destination configs live in the settings store — never inside
   * the form JSON, which is served to every visitor's browser.
   */
  getFormDestinations(formId: string): DestinationSelection[] {
    const raw = this.getSetting(`destinations.${formId}`);
    if (!raw) return [];
    try {
      return JSON.parse(raw) as DestinationSelection[];
    } catch {
      return [];
    }
  }

  setFormDestinations(formId: string, selections: DestinationSelection[]): void {
    this.setSetting(`destinations.${formId}`, JSON.stringify(selections));
  }

  recordDelivery(record: DeliveryRecord): void {
    this.db
      .prepare('INSERT INTO deliveries (id, form_id, data, created_at) VALUES (?, ?, ?, ?)')
      .run(record.id, record.formId, JSON.stringify(record), record.createdAt);
  }

  listDeliveries(formId: string, limit = 50): DeliveryRecord[] {
    const rows = this.db
      .prepare('SELECT data FROM deliveries WHERE form_id = ? ORDER BY created_at DESC LIMIT ?')
      .all(formId, limit) as Array<{ data: string }>;
    return rows.map((r) => JSON.parse(r.data));
  }

  // ---- Settings ----

  getSetting(key: string): string | undefined {
    const row = this.db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as
      | { value: string }
      | undefined;
    return row?.value;
  }

  setSetting(key: string, value: string): void {
    this.db
      .prepare(
        `INSERT INTO settings (key, value) VALUES (?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`
      )
      .run(key, value);
  }

  allSettings(): Record<string, string> {
    const rows = this.db.prepare('SELECT key, value FROM settings').all() as Array<{
      key: string;
      value: string;
    }>;
    return Object.fromEntries(rows.map((r) => [r.key, r.value]));
  }
}
