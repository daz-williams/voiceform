import { useEffect, useState } from 'react';
import { api, type FormWithCount } from '../api.js';
import type { View } from '../App.js';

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

  if (error) return <div className="page"><p className="error">{error}</p></div>;
  if (!forms) return <div className="page"><p className="muted">Loading…</p></div>;

  return (
    <div className="page">
      <header className="page-header">
        <h1>Forms</h1>
        <button className="btn primary" onClick={createForm}>+ New form</button>
      </header>

      <div className="cards">
        {forms.map((form) => (
          <div key={form.id} className="card form-card">
            <div className="form-card-main" onClick={() => onNavigate({ name: 'editor', formId: form.id })}>
              <h3>{form.name}</h3>
              <p className="muted">
                {form.fields.length} fields · {form.submissionCount ?? 0} submissions ·{' '}
                {form.settings.inputMode} mode
              </p>
            </div>
            <div className="form-card-actions">
              <a className="btn small" href={`/f/${form.id}`} target="_blank" rel="noreferrer">
                View ↗
              </a>
              <button className="btn small" onClick={() => onNavigate({ name: 'submissions', formId: form.id })}>
                Submissions
              </button>
              <button className="btn small" onClick={() => onNavigate({ name: 'editor', formId: form.id })}>
                Edit
              </button>
              <button className="btn small danger" onClick={() => remove(form.id, form.name)}>
                Delete
              </button>
            </div>
          </div>
        ))}
        {forms.length === 0 && (
          <p className="muted">No forms yet — create your first one.</p>
        )}
      </div>
    </div>
  );
}
