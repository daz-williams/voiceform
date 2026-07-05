import * as ui from '../ui.js';

/**
 * Instance settings. Everything that used to live here has moved to its own
 * section (AI Model, Plugins) — intentionally empty until the next
 * instance-wide setting arrives.
 */
export function Settings() {
  return (
    <div className={ui.page}>
      <header className={ui.pageHeader}>
        <h1 className={ui.pageTitle}>Settings</h1>
      </header>
      <p className={ui.muted}>Nothing to configure here yet.</p>
    </div>
  );
}
