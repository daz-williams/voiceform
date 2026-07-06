import { useEffect, useState } from 'react';
import { api, type FormTemplate, type FormWithCount } from '../api.js';
import type { View } from '../App.js';
import { useModal } from '../components/Modal.js';
import * as ui from '../ui.js';

export function FormsList({ onNavigate }: { onNavigate: (v: View) => void }) {
  const { confirmModal } = useModal();
  const [forms, setForms] = useState<FormWithCount[] | null>(null);
  const [error, setError] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [picker, setPicker] = useState(false);

  function load() {
    api.listForms().then(setForms).catch((e) => setError(e.message));
  }

  useEffect(load, []);

  async function remove(id: string, formName: string) {
    const ok = await confirmModal({
      title: 'Delete form',
      message: `Delete "${formName}" and all of its submissions? This cannot be undone.`,
      confirmLabel: 'Delete',
      danger: true,
    });
    if (!ok) return;
    await api.deleteForm(id);
    setForms((fs) => (fs ?? []).filter((f) => f.id !== id));
  }

  async function duplicate(id: string) {
    const copy = await api.createForm({ from: id });
    onNavigate({ name: 'editor', formId: copy.id });
  }

  async function setArchived(form: FormWithCount, archived: boolean) {
    const ok = await confirmModal(
      archived
        ? {
            title: 'Archive form',
            message: `Archive "${form.name}"? It stops accepting responses and moves out of this list. You can restore it any time.`,
            confirmLabel: 'Archive',
          }
        : {
            title: 'Restore form',
            message: `Restore "${form.name}"? It becomes live and starts accepting responses again.`,
            confirmLabel: 'Restore',
          }
    );
    if (!ok) return;
    await api.updateForm(form.id, { archived } as any);
    const fresh = await api.listForms();
    setForms(fresh);
    // Restored the last archived form? Don't strand the user on an empty page.
    if (!archived && !fresh.some((f) => f.archived)) setShowArchived(false);
  }

  if (error) return <div className={ui.page}><p className={ui.errorText}>{error}</p></div>;
  if (!forms) return <div className={ui.page}><p className={ui.muted}>Loading…</p></div>;

  const active = forms.filter((f) => !f.archived);
  const archived = forms.filter((f) => f.archived);
  const visible = showArchived ? archived : active;

  return (
    <div className={ui.page}>
      <header className={ui.pageHeader}>
        <div className={ui.headerGroup}>
          {showArchived && (
            <button className={ui.cx(ui.btn, ui.btnSmall)} onClick={() => setShowArchived(false)}>
              ← Forms
            </button>
          )}
          <h1 className={ui.pageTitle}>{showArchived ? 'Archived forms' : 'Forms'}</h1>
        </div>
        <div className={ui.headerActions}>
          {!showArchived && archived.length > 0 && (
            <button className={ui.btn} onClick={() => setShowArchived(true)}>
              Archived ({archived.length})
            </button>
          )}
          {!showArchived && (
            <button className={ui.cx(ui.btn, ui.btnPrimary)} onClick={() => setPicker(true)}>+ New form</button>
          )}
        </div>
      </header>

      <div className={ui.cards}>
        {visible.map((form) => (
          <div key={form.id} className={ui.formCard}>
            <div className={ui.formCardMain} onClick={() => onNavigate({ name: 'editor', formId: form.id })}>
              <h3 className="mb-0.5 text-[15px] font-bold">
                {form.name}
                {form.archived && <span className="ml-2 rounded bg-surface-2 px-1.5 py-0.5 text-[10px] font-bold uppercase text-muted">archived</span>}
              </h3>
              <p className="text-xs text-muted">
                {form.fields.length} fields · {form.submissionCount ?? 0} submissions ·{' '}
                {form.settings.inputMode} mode
              </p>
            </div>
            <div className={ui.formCardActions}>
              {!form.archived && (
                <a className={ui.cx(ui.btn, ui.btnSmall)} href={`/f/${form.id}`} target="_blank" rel="noreferrer">
                  View ↗
                </a>
              )}
              <button className={ui.cx(ui.btn, ui.btnSmall)} onClick={() => onNavigate({ name: 'submissions', formId: form.id })}>
                Submissions
              </button>
              <button className={ui.cx(ui.btn, ui.btnSmall)} onClick={() => duplicate(form.id)}>
                Duplicate
              </button>
              <button className={ui.cx(ui.btn, ui.btnSmall)} onClick={() => setArchived(form, !form.archived)}>
                {form.archived ? 'Restore' : 'Archive'}
              </button>
              {form.archived && (
                <button className={ui.cx(ui.btn, ui.btnSmall, ui.btnDanger)} onClick={() => remove(form.id, form.name)}>
                  Delete
                </button>
              )}
            </div>
          </div>
        ))}
        {visible.length === 0 && (
          <p className={ui.muted}>
            {showArchived ? 'Nothing in the archive.' : 'No forms yet — create your first one.'}
          </p>
        )}
      </div>

      {picker && (
        <TemplatePicker
          onClose={() => setPicker(false)}
          onCreate={async (templateId, name) => {
            const form = await api.createForm({ template: templateId, name });
            onNavigate({ name: 'editor', formId: form.id });
          }}
        />
      )}
    </div>
  );
}

/** "New form" gallery — pick a template, name it, go. */
function TemplatePicker({
  onClose,
  onCreate,
}: {
  onClose: () => void;
  onCreate: (templateId: string, name: string) => Promise<void>;
}) {
  const [templates, setTemplates] = useState<FormTemplate[]>([]);
  const [selected, setSelected] = useState('blank');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api.listTemplates().then(setTemplates).catch((e) => setError((e as Error).message));
  }, []);

  const chosen = templates.find((t) => t.id === selected);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div
        className="max-h-[85vh] w-full max-w-[640px] overflow-y-auto rounded-xl border border-line bg-surface p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="mb-1 text-[17px] font-bold">New form</h2>
        <p className={ui.cx(ui.muted, 'mb-4 text-[13px]')}>
          Start from a template — every field stays editable. Plugins can add templates via
          the <code className={ui.codeInline}>forms.templates</code> filter.
        </p>
        <div className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {templates.map((t) => (
            <button
              key={t.id}
              className={ui.cx(
                'cursor-pointer rounded-lg border p-3 text-left transition-colors',
                selected === t.id ? 'border-accent ring-1 ring-accent' : 'border-line hover:border-muted',
              )}
              onClick={() => setSelected(t.id)}
            >
              <span className="text-[14px] font-bold">{t.name}</span>
              <p className="m-0 mt-0.5 text-xs text-muted">{t.description}</p>
              <p className="m-0 mt-1 text-[11px] text-muted">{t.fields.length ? `${t.fields.length} fields` : 'empty'}</p>
            </button>
          ))}
        </div>
        <div className={ui.fieldRow}>
          <input
            className={ui.cx(ui.field, ui.grow)}
            placeholder={chosen && chosen.id !== 'blank' ? chosen.name : 'Form name'}
            value={name}
            autoFocus
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && !busy && submit()}
          />
          <button className={ui.btn} onClick={onClose}>Cancel</button>
          <button className={ui.cx(ui.btn, ui.btnPrimary)} disabled={busy} onClick={submit}>
            {busy ? 'Creating…' : 'Create form'}
          </button>
        </div>
        {error && <p className={ui.errorText}>{error}</p>}
      </div>
    </div>
  );

  function submit() {
    setBusy(true);
    setError('');
    onCreate(selected, name.trim() || chosen?.name || 'Untitled form').catch((e) => {
      setError((e as Error).message);
      setBusy(false);
    });
  }
}
