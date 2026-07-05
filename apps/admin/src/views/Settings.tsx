export function Settings() {
  return (
    <div className="page">
      <header className="page-header">
        <h1>Settings</h1>
      </header>

      <div className="settings-grid">
        <div className="card">
          <h3>AI model</h3>
          <p className="muted">
            The conversation model moved to its own section: <strong>AI Model → LLM Settings</strong>{' '}
            in the sidebar. Connect Claude, GPT, Gemini, or any self-hosted OpenAI-compatible
            endpoint there.
          </p>
        </div>

        <div className="card">
          <h3>Plugins</h3>
          <p className="muted">
            Drop <code>.mjs</code> files into the <code>plugins/</code> folder at the repo root
            and restart the server. Plugins hook into actions and filters — see{' '}
            <code>plugins/example-logger.mjs</code> for a working example. Available filters
            include <code>llm.providers</code> and <code>speech.providers</code> for adding new
            vendor cards to the marketplaces.
          </p>
        </div>
      </div>
    </div>
  );
}
