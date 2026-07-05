import { useEffect, useState } from 'react';
import { api, type FormWithCount } from '../api.js';
import type { View } from '../App.js';
import * as ui from '../ui.js';

export function FormsList({ onNavigate }: { onNavigate: (v: View) => void }) {
  const [forms, setForms] = useState<FormWithCount[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.listForms().then(setForms).catch((e) => setError(e.message));
  }, []);

  async function createForm() {
    const name = prompt('Name your new form:', 'My new form');
    if (!name) return;
    const form = await api.createForm({
      name,
      fields: [
        { id: 'full_name', label: 'What is your name', type: 'text', required: true },
        { id: 'email', label: 'Email address', type: 'email', required: true },
      ],
    });
    onNavigate({ name: 'editor', formId: form.id });
  }

  async function remove(id: string, formName: string) {
    if (!confirm(`Delete "${formName}" and all of its submissions?`)) return;
    await api.deleteForm(id);
    setForms((fs) => (fs ?? []).filter((f) => f.id !== id));
  }

  if (error) return <div className={ui.page}><p className={ui.errorText}>{error}</p></div>;
  if (!forms) return <div className={ui.page}><p className={ui.muted}>Loading…</p></div>;

  return (
    <div className={ui.page}>
      <header className={ui.pageHeader}>
        <h1 className={ui.pageTitle}>Forms</h1>
        <button className={ui.cx(ui.btn, ui.btnPrimary)} onClick={createForm}>+ New form</button>
      </header>

      <div className={ui.cards}>
        {forms.map((form) => (
          <div key={form.id} className={ui.formCard}>
            <div className={ui.formCardMain} onClick={() => onNavigate({ name: 'editor', formId: form.id })}>
              <h3 className="mb-0.5 text-[15px] font-bold">{form.name}</h3>
              <p className="text-xs text-muted">
                {form.fields.length} fields · {form.submissionCount ?? 0} submissions ·{' '}
                {form.settings.inputMode} mode
              </p>
            </div>
            <div className={ui.formCardActions}>
              <a className={ui.cx(ui.btn, ui.btnSmall)} href={`/f/${form.id}`} target="_blank" rel="noreferrer">
                View ↗
              </a>
              <button className={ui.cx(ui.btn, ui.btnSmall)} onClick={() => onNavigate({ name: 'submissions', formId: form.id })}>
                Submissions
              </button>
              <button className={ui.cx(ui.btn, ui.btnSmall)} onClick={() => onNavigate({ name: 'editor', formId: form.id })}>
                Edit
              </button>
              <button className={ui.cx(ui.btn, ui.btnSmall, ui.btnDanger)} onClick={() => remove(form.id, form.name)}>
                Delete
              </button>
            </div>
          </div>
        ))}
        {forms.length === 0 && (
          <p className={ui.muted}>No forms yet — create your first one.</p>
        )}
      </div>
    </div>
  );
}
