import { Fragment, useEffect, useState } from 'react';
import type { Submission, VoiceForm } from '@voiceform/core';
import { api } from '../api.js';
import type { View } from '../App.js';

export function Submissions({ formId, onNavigate }: { formId: string; onNavigate: (v: View) => void }) {
  const [form, setForm] = useState<VoiceForm | null>(null);
  const [submissions, setSubmissions] = useState<Submission[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    api.getForm(formId).then(setForm);
    api.listSubmissions(formId).then(setSubmissions);
  }, [formId]);

  if (!form || !submissions) return <div className="page"><p className="muted">Loading…</p></div>;

  const columns = form.fields.map((f) => f.id);

  function exportCsv() {
    const header = ['submitted_at', ...columns];
    const rows = (submissions ?? []).map((s) => [
      s.createdAt,
      ...columns.map((c) => {
        const v = s.values[c];
        const text = Array.isArray(v) ? v.join('; ') : String(v ?? '');
        return `"${text.replace(/"/g, '""')}"`;
      }),
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `${form!.id}-submissions.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <button className="btn small" onClick={() => onNavigate({ name: 'forms' })}>← Forms</button>
          <h1>{form.name} — submissions</h1>
        </div>
        <button className="btn" onClick={exportCsv} disabled={!submissions.length}>Export CSV</button>
      </header>

      {submissions.length === 0 ? (
        <p className="muted">
          No submissions yet. <a href={`/f/${form.id}`} target="_blank" rel="noreferrer">Open the form ↗</a> and try it.
        </p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>When</th>
                {form.fields.map((f) => <th key={f.id}>{f.id}</th>)}
                <th></th>
              </tr>
            </thead>
            <tbody>
              {submissions.map((s) => (
                <Fragment key={s.id}>
                  <tr>
                    <td className="muted nowrap">{new Date(s.createdAt).toLocaleString()}</td>
                    {columns.map((c) => (
                      <td key={c}>{Array.isArray(s.values[c]) ? (s.values[c] as string[]).join(', ') : String(s.values[c] ?? '—')}</td>
                    ))}
                    <td>
                      <button className="btn small" onClick={() => setOpen(open === s.id ? null : s.id)}>
                        {open === s.id ? 'Hide' : 'Transcript'}
                      </button>
                    </td>
                  </tr>
                  {open === s.id && (
                    <tr>
                      <td colSpan={columns.length + 2}>
                        <div className="transcript">
                          {s.transcript.map((m, i) => (
                            <p key={i} className={m.role}>
                              <strong>{m.role === 'user' ? 'Visitor' : 'AI'}:</strong> {m.content}
                            </p>
                          ))}
                          {s.transcript.length === 0 && <p className="muted">No transcript recorded.</p>}
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
