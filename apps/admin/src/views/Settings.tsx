import * as ui from '../ui.js';

export function Settings() {
  return (
    <div className={ui.page}>
      <header className={ui.pageHeader}>
        <h1 className={ui.pageTitle}>Settings</h1>
      </header>

      <div className={ui.settingsGrid}>
        <div className={ui.card}>
          <h3 className={ui.cardTitle}>AI model</h3>
          <p className={ui.muted}>
            The conversation model moved to its own section: <strong>AI Model → LLM Settings</strong>{' '}
            in the sidebar. Connect Claude, GPT, Gemini, or any self-hosted OpenAI-compatible
            endpoint there.
          </p>
        </div>

        <div className={ui.card}>
          <h3 className={ui.cardTitle}>Plugins</h3>
          <p className={ui.muted}>
            Drop <code className={ui.codeInline}>.mjs</code> files into the <code className={ui.codeInline}>plugins/</code> folder at the repo root
            and restart the server. Plugins hook into actions and filters — see{' '}
            <code className={ui.codeInline}>plugins/example-logger.mjs</code> for a working example. Available filters
            include <code className={ui.codeInline}>llm.providers</code> and <code className={ui.codeInline}>speech.providers</code> for adding new
            vendor cards to the marketplaces.
          </p>
        </div>
      </div>
    </div>
  );
}
