import { useState } from 'react';
import { FormsList } from './views/FormsList.js';
import { FormEditor } from './views/FormEditor.js';
import { Submissions } from './views/Submissions.js';
import { Settings } from './views/Settings.js';

export type View =
  | { name: 'forms' }
  | { name: 'editor'; formId: string }
  | { name: 'submissions'; formId: string }
  | { name: 'settings' };

export function App() {
  const [view, setView] = useState<View>({ name: 'forms' });

  return (
    <div className="admin">
      <aside className="sidebar">
        <div className="brand" onClick={() => setView({ name: 'forms' })}>
          <span className="brand-orb" />
          Voiceform
        </div>
        <nav>
          <button
            className={view.name !== 'settings' ? 'active' : ''}
            onClick={() => setView({ name: 'forms' })}
          >
            ▤ Forms
          </button>
          <button
            className={view.name === 'settings' ? 'active' : ''}
            onClick={() => setView({ name: 'settings' })}
          >
            ⚙ Settings
          </button>
        </nav>
        <footer>
          v0.1.0 · <a href="https://github.com" target="_blank" rel="noreferrer">open source</a>
        </footer>
      </aside>

      <main className="content">
        {view.name === 'forms' && <FormsList onNavigate={setView} />}
        {view.name === 'editor' && (
          <FormEditor formId={view.formId} onNavigate={setView} />
        )}
        {view.name === 'submissions' && (
          <Submissions formId={view.formId} onNavigate={setView} />
        )}
        {view.name === 'settings' && <Settings />}
      </main>
    </div>
  );
}
