import { useEffect, useState } from 'react';
import type { FormField, VoiceForm } from '@voiceform/core';
import { api } from '../api.js';
import type { View } from '../App.js';
import { AppearanceTab, ConversationTab, DestinationsTab, ShareTab } from './EditorTabs.js';
import * as ui from '../ui.js';

type Tab = 'fields' | 'appearance' | 'conversation' | 'destinations' | 'share';

const TABS: Array<{ id: Tab; label: string }> = [
  { id: 'fields', label: 'Fields' },
  { id: 'appearance', label: 'Appearance' },
  { id: 'conversation', label: 'Conversation' },
  { id: 'destinations', label: 'Destinations' },
  { id: 'share', label: 'Share & Embed' },
];

export function FormEditor({ formId, onNavigate }: { formId: string; onNavigate: (v: View) => void }) {
  const [form, setForm] = useState<VoiceForm | null>(null);
  const [tab, setTab] = useState<Tab>('fields');
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState(0);
  const [error, setError] = useState('');

  useEffect(() => {
    api.getForm(formId).then(setForm).catch((e) => setError(e.message));
  }, [formId]);

  function patch(update: Partial<VoiceForm>) {
    setForm((f) => (f ? { ...f, ...update } : f));
  }

  async function save() {
    if (!form) return;
    setSaving(true);
    setError('');
    try {
      const saved = await api.updateForm(form.id, form);
      setForm(saved);
      setSavedAt(Date.now());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  if (error && !form) return <div className={ui.page}><p className={ui.errorText}>{error}</p></div>;
  if (!form) return <div className={ui.page}><p className={ui.muted}>Loading…</p></div>;

  return (
    <div className={ui.page}>
      <header className={ui.pageHeader}>
        <div className={ui.headerGroup}>
          <button className={ui.cx(ui.btn, ui.btnSmall)} onClick={() => onNavigate({ name: 'forms' })}>← Forms</button>
          <input
            className={ui.titleInput}
            value={form.name}
            onChange={(e) => patch({ name: e.target.value })}
          />
        </div>
        <div className={ui.headerActions}>
          {savedAt > 0 && Date.now() - savedAt < 4000 && <span className={ui.savedNote}>Saved ✓</span>}
          {error && <span className={ui.errorText}>{error}</span>}
          <a className={ui.btn} href={`/f/${form.id}`} target="_blank" rel="noreferrer">Preview ↗</a>
          <button className={ui.cx(ui.btn, ui.btnPrimary)} onClick={save} disabled={saving}>
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </header>

      <input
        className={ui.descInput}
        placeholder="Description shown at the top of the form (optional)"
        value={form.description ?? ''}
        onChange={(e) => patch({ description: e.target.value })}
      />

      <div className={ui.tabs}>
        {TABS.map((t) => (
          <button key={t.id} className={ui.tabBtn(tab === t.id)} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'fields' && (
        <FieldsTab fields={form.fields} onChange={(fields) => patch({ fields })} />
      )}
      {tab === 'appearance' && (
        <AppearanceTab theme={form.theme} onChange={(theme) => patch({ theme })} />
      )}
      {tab === 'conversation' && (
        <ConversationTab settings={form.settings} onChange={(settings) => patch({ settings })} />
      )}
      {tab === 'destinations' && (
        <DestinationsTab settings={form.settings} onChange={(settings) => patch({ settings })} />
      )}
      {tab === 'share' && <ShareTab form={form} />}
    </div>
  );
}

const FIELD_TYPES = [
  'text', 'email', 'phone', 'number', 'date', 'textarea', 'select', 'radio', 'checkbox',
] as const;

function FieldsTab({ fields, onChange }: { fields: FormField[]; onChange: (f: FormField[]) => void }) {
  function update(i: number, patch: Partial<FormField>) {
    const next = fields.slice();
    next[i] = { ...next[i], ...patch };
    onChange(next);
  }

  function move(i: number, dir: -1 | 1) {
    const j = i + dir;
    if (j < 0 || j >= fields.length) return;
    const next = fields.slice();
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  }

  function addField() {
    onChange([
      ...fields,
      { id: `field_${fields.length + 1}`, label: 'New question', type: 'text', required: false },
    ]);
  }

  return (
    <div className={ui.fieldsEditor}>
      {fields.map((field, i) => (
        <div key={i} className={ui.fieldCard}>
          <div className={ui.fieldRow}>
            <input
              className={ui.cx(ui.field, ui.grow)}
              value={field.label}
              placeholder="Question / label"
              onChange={(e) => update(i, { label: e.target.value })}
            />
            <select
              className={ui.field}
              value={field.type}
              onChange={(e) => update(i, { type: e.target.value as FormField['type'] })}
            >
              {FIELD_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
            <label className={ui.check}>
              <input
                className={ui.accent}
                type="checkbox"
                checked={field.required}
                onChange={(e) => update(i, { required: e.target.checked })}
              />
              required
            </label>
          </div>
          <div className={ui.fieldRow}>
            <input
              className={ui.field}
              value={field.id}
              title="Field key used in submissions"
              onChange={(e) => update(i, { id: e.target.value.replace(/[^a-z0-9_]/gi, '_').toLowerCase() })}
            />
            {['select', 'radio', 'checkbox'].includes(field.type) && (
              <input
                className={ui.cx(ui.field, ui.grow)}
                placeholder="Options, comma separated"
                value={(field.options ?? []).join(', ')}
                onChange={(e) =>
                  update(i, { options: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) })
                }
              />
            )}
            <input
              className={ui.cx(ui.field, ui.grow)}
              placeholder="Hint for the AI (optional)"
              value={field.aiHint ?? ''}
              onChange={(e) => update(i, { aiHint: e.target.value })}
            />
            <button className={ui.cx(ui.btn, ui.btnSmall)} onClick={() => move(i, -1)} disabled={i === 0}>↑</button>
            <button className={ui.cx(ui.btn, ui.btnSmall)} onClick={() => move(i, 1)} disabled={i === fields.length - 1}>↓</button>
            <button className={ui.cx(ui.btn, ui.btnSmall, ui.btnDanger)} onClick={() => onChange(fields.filter((_, j) => j !== i))}>✕</button>
          </div>
        </div>
      ))}
      <button className={ui.btn} onClick={addField}>+ Add field</button>
    </div>
  );
}
