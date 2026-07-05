import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import type { ChatMessage, Submission, Theme, VoiceForm } from '@voiceform/core';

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

  constructor(dataDir: string) {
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
