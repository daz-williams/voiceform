import { useEffect, useRef, useState } from 'react';
import type { FieldCondition, FormField, VoiceForm } from '@voiceform/core';
import { api, type FieldTypeInfo } from '../api.js';
import type { View } from '../App.js';
import { ConversationTab, DestinationsTab, ShareTab, ThemeTab } from './EditorTabs.js';
import * as ui from '../ui.js';

type Tab = 'fields' | 'appearance' | 'conversation' | 'destinations' | 'share' | 'test';

const TABS: Array<{ id: Tab; label: string }> = [
  { id: 'fields', label: 'Fields' },
  { id: 'appearance', label: 'Appearance' },
  { id: 'conversation', label: 'Conversation' },
  { id: 'destinations', label: 'Destinations' },
  { id: 'share', label: 'Share & Embed' },
  { id: 'test', label: '▶ Test' },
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
        <>
          {form.fields.some((f) => f.type === 'section') && (
            <label className={ui.cx(ui.check, 'mb-4')}>
              <input
                className={ui.accent}
                type="checkbox"
                checked={Boolean(form.settings.multiPage)}
                onChange={(e) =>
                  patch({ settings: { ...form.settings, multiPage: e.target.checked } })
                }
              />
              One section per page — visitors step through with Next/Back instead of one long form
            </label>
          )}
          <FieldsTab fields={form.fields} onChange={(fields) => patch({ fields })} />
        </>
      )}
      {tab === 'appearance' && (
        <ThemeTab form={form} onChange={patch} onNavigate={onNavigate} />
      )}
      {tab === 'conversation' && (
        <ConversationTab settings={form.settings} onChange={(settings) => patch({ settings })} />
      )}
      {tab === 'destinations' && <DestinationsTab formId={form.id} />}
      {tab === 'share' && <ShareTab form={form} />}
      {tab === 'test' && <TestTab form={form} savedAt={savedAt} />}
    </div>
  );
}

/** Talk to the form without leaving the builder. Renders the saved version. */
function TestTab({ form, savedAt }: { form: VoiceForm; savedAt: number }) {
  return (
    <div>
      <p className={ui.cx(ui.muted, 'mb-3 text-[13px]')}>
        This is the live widget, exactly as visitors get it — voice and all. It runs the
        last <strong>saved</strong> version, so hit Save first. Test submissions land in
        Submissions like real ones.
      </p>
      <iframe
        key={savedAt /* reload after every save */}
        title="Form test"
        src={`/f/${encodeURIComponent(form.id)}`}
        allow="microphone"
        className="h-[640px] w-full rounded-xl border border-line"
      />
    </div>
  );
}

const FALLBACK_TYPES: FieldTypeInfo[] = [
  { id: 'text', label: 'Text', group: 'Inputs' },
  { id: 'email', label: 'Email', group: 'Inputs' },
  { id: 'textarea', label: 'Long text', group: 'Inputs' },
  { id: 'select', label: 'Dropdown', group: 'Choices', hasOptions: true },
];

const CONDITION_OPS: Array<[FieldCondition['op'], string]> = [
  ['equals', 'equals'],
  ['not-equals', 'is not'],
  ['contains', 'contains'],
  ['filled', 'is answered'],
  ['empty', 'is empty'],
];

function FieldsTab({ fields, onChange }: { fields: FormField[]; onChange: (f: FormField[]) => void }) {
  const [types, setTypes] = useState<FieldTypeInfo[]>(FALLBACK_TYPES);
  const [openLogic, setOpenLogic] = useState<number | null>(null);
  const dragFrom = useRef<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);

  useEffect(() => {
    api.listFieldTypes().then(setTypes).catch(() => {});
  }, []);

  const groups = [...new Set(types.map((t) => t.group))];
  const typeInfo = (id: string) => types.find((t) => t.id === id);

  function update(i: number, patch: Partial<FormField>) {
    const next = fields.slice();
    next[i] = { ...next[i], ...patch };
    onChange(next);
  }

  function drop(target: number) {
    const from = dragFrom.current;
    dragFrom.current = null;
    setDragOver(null);
    if (from === null || from === target) return;
    const next = fields.slice();
    const [moved] = next.splice(from, 1);
    next.splice(target, 0, moved);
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
      <p className={ui.cx(ui.muted, '-mt-1 mb-1 text-xs')}>Drag the ⠿ handle to reorder.</p>
      {fields.map((field, i) => {
        const structural = ['section', 'statement', 'hidden'].includes(field.type);
        return (
        <div
          key={i}
          className={ui.cx(ui.fieldCard, dragOver === i && 'border-accent ring-1 ring-accent')}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(i);
          }}
          onDragLeave={() => setDragOver((d) => (d === i ? null : d))}
          onDrop={() => drop(i)}
        >
          <div className={ui.fieldRow}>
            <span
              draggable
              onDragStart={() => (dragFrom.current = i)}
              className="cursor-grab select-none px-1 text-muted active:cursor-grabbing"
              title="Drag to reorder"
            >
              ⠿
            </span>
            <input
              className={ui.cx(ui.field, ui.fieldOnRaised, ui.grow)}
              value={field.label}
              placeholder={field.type === 'statement' ? 'What the assistant says' : 'Question / label'}
              onChange={(e) => update(i, { label: e.target.value })}
            />
            <select
              className={ui.cx(ui.field, ui.fieldOnRaised)}
              value={field.type}
              onChange={(e) => update(i, { type: e.target.value as FormField['type'] })}
            >
              {groups.map((g) => (
                <optgroup key={g} label={g}>
                  {types.filter((t) => t.group === g).map((t) => (
                    <option key={t.id} value={t.id}>{t.label}</option>
                  ))}
                </optgroup>
              ))}
            </select>
            {!structural && (
              <label className={ui.check}>
                <input
                  className={ui.accent}
                  type="checkbox"
                  checked={field.required}
                  onChange={(e) => update(i, { required: e.target.checked })}
                />
                required
              </label>
            )}
          </div>
          {!structural && (
            <div className={ui.fieldRow}>
              <input
                className={ui.cx(ui.field, ui.fieldOnRaised)}
                value={field.id}
                title="Field key used in submissions"
                onChange={(e) => update(i, { id: e.target.value.replace(/[^a-z0-9_]/gi, '_').toLowerCase() })}
              />
              {typeInfo(field.type)?.hasOptions && (
                <input
                  className={ui.cx(ui.field, ui.fieldOnRaised, ui.grow)}
                  placeholder="Options, comma separated"
                  value={(field.options ?? []).join(', ')}
                  onChange={(e) =>
                    update(i, { options: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) })
                  }
                />
              )}
              <input
                className={ui.cx(ui.field, ui.fieldOnRaised, ui.grow)}
                placeholder="Hint for the AI (optional)"
                value={field.aiHint ?? ''}
                onChange={(e) => update(i, { aiHint: e.target.value })}
              />
              <button
                className={ui.cx(ui.btn, ui.btnSmall, (field.showIf || field.validation) && 'border-accent text-accent')}
                title="Conditional logic & validation"
                onClick={() => setOpenLogic(openLogic === i ? null : i)}
              >
                ⚙ Logic
              </button>
              <button className={ui.cx(ui.btn, ui.btnSmall, ui.btnDanger)} onClick={() => onChange(fields.filter((_, j) => j !== i))}>✕</button>
            </div>
          )}
          {structural && (
            <div className={ui.fieldRow}>
              <button className={ui.cx(ui.btn, ui.btnSmall, ui.btnDanger)} onClick={() => onChange(fields.filter((_, j) => j !== i))}>✕</button>
            </div>
          )}
          {openLogic === i && !structural && (
            <LogicEditor
              field={field}
              others={fields.filter((_, j) => j !== i)}
              onChange={(patch) => update(i, patch)}
            />
          )}
        </div>
        );
      })}
      <button className={ui.btn} onClick={addField}>+ Add field</button>
    </div>
  );
}

/** Per-field conditional logic + validation rules. */
function LogicEditor({
  field,
  others,
  onChange,
}: {
  field: FormField;
  others: FormField[];
  onChange: (patch: Partial<FormField>) => void;
}) {
  const cond = field.showIf;
  const v = field.validation ?? {};
  const askable = others.filter((f) => !['section', 'statement'].includes(f.type));
  const needsValue = cond && !['filled', 'empty'].includes(cond.op);

  function setValidation(patch: Partial<NonNullable<FormField['validation']>>) {
    const next = { ...v, ...patch };
    const empty = Object.values(next).every((x) => x === undefined || x === '' || Number.isNaN(x));
    onChange({ validation: empty ? undefined : next });
  }

  return (
    <div className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-3">
      <div className={ui.fieldRow}>
        <span className="text-xs font-semibold text-muted">Show this field</span>
        <select
          className={ui.field}
          value={cond ? 'when' : 'always'}
          onChange={(e) =>
            onChange({
              showIf: e.target.value === 'always' ? undefined : { field: askable[0]?.id ?? '', op: 'equals', value: '' },
            })
          }
        >
          <option value="always">always</option>
          <option value="when">only when…</option>
        </select>
        {cond && (
          <>
            <select className={ui.field} value={cond.field} onChange={(e) => onChange({ showIf: { ...cond, field: e.target.value } })}>
              {askable.map((f) => <option key={f.id} value={f.id}>{f.label || f.id}</option>)}
            </select>
            <select className={ui.field} value={cond.op} onChange={(e) => onChange({ showIf: { ...cond, op: e.target.value as FieldCondition['op'] } })}>
              {CONDITION_OPS.map(([op, label]) => <option key={op} value={op}>{label}</option>)}
            </select>
            {needsValue && (
              <input className={ui.field} placeholder="value" value={cond.value ?? ''} onChange={(e) => onChange({ showIf: { ...cond, value: e.target.value } })} />
            )}
          </>
        )}
      </div>
      <div className={ui.fieldRow}>
        <span className="text-xs font-semibold text-muted">Validation</span>
        <input
          className={ui.field} type="number" placeholder={field.type === 'rating' ? 'min (1)' : 'min'}
          title="Minimum value / length"
          value={v.min ?? ''}
          onChange={(e) => setValidation({ min: e.target.value === '' ? undefined : Number(e.target.value) })}
        />
        <input
          className={ui.field} type="number" placeholder={field.type === 'rating' ? 'stars (5)' : 'max'}
          title="Maximum value / length"
          value={v.max ?? ''}
          onChange={(e) => setValidation({ max: e.target.value === '' ? undefined : Number(e.target.value) })}
        />
        <input
          className={ui.cx(ui.field, ui.grow)} placeholder="regex pattern (optional)"
          value={v.pattern ?? ''}
          onChange={(e) => setValidation({ pattern: e.target.value || undefined })}
        />
        <input
          className={ui.cx(ui.field, ui.grow)} placeholder="custom error message (optional)"
          value={v.message ?? ''}
          onChange={(e) => setValidation({ message: e.target.value || undefined })}
        />
      </div>
    </div>
  );
}
