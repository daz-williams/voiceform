import { useState } from 'react';
import { FormsList } from './views/FormsList.js';
import { FormEditor } from './views/FormEditor.js';
import { Submissions } from './views/Submissions.js';
import { Settings } from './views/Settings.js';
import { SpeechMarketplace } from './views/SpeechMarketplace.js';
import { LlmSettings } from './views/LlmSettings.js';

export type View =
  | { name: 'forms' }
  | { name: 'editor'; formId: string }
  | { name: 'submissions'; formId: string }
  | { name: 'llm' }
  | { name: 'stt' }
  | { name: 'tts' }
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
            className={['forms', 'editor', 'submissions'].includes(view.name) ? 'active' : ''}
            onClick={() => setView({ name: 'forms' })}
          >
            ▤ Forms
          </button>
          <div className="nav-section">AI Model</div>
          <button
            className={view.name === 'llm' ? 'active' : ''}
            onClick={() => setView({ name: 'llm' })}
          >
            ✦ LLM Settings
          </button>
          <div className="nav-section">Voice</div>
          <button
            className={view.name === 'stt' ? 'active' : ''}
            onClick={() => setView({ name: 'stt' })}
          >
            ◉ Speech to text
          </button>
          <button
            className={view.name === 'tts' ? 'active' : ''}
            onClick={() => setView({ name: 'tts' })}
          >
            ♪ Text to speech
          </button>
          <div className="nav-section">System</div>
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
        {view.name === 'llm' && <LlmSettings />}
        {view.name === 'stt' && <SpeechMarketplace kind="stt" />}
        {view.name === 'tts' && <SpeechMarketplace kind="tts" />}
        {view.name === 'settings' && <Settings />}
      </main>
    </div>
  );
}
