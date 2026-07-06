import { useEffect, useState } from 'react';
import { FormsList } from './views/FormsList.js';
import { FormEditor } from './views/FormEditor.js';
import { Submissions } from './views/Submissions.js';
import { Settings } from './views/Settings.js';
import { SpeechMarketplace } from './views/SpeechMarketplace.js';
import { LlmSettings } from './views/LlmSettings.js';
import { Themes } from './views/Themes.js';
import { Customizer } from './views/Customizer.js';
import { Plugins } from './views/Plugins.js';
import { Analytics } from './views/Analytics.js';
import { useAuth } from './views/AuthGate.js';
import { Users } from './views/Users.js';
import { api } from './api.js';
import logo from './assets/images/logo-3.svg';
import * as ui from './ui.js';

export type View =
  | { name: 'forms' }
  | { name: 'editor'; formId: string }
  | { name: 'submissions'; formId: string }
  | { name: 'themes' }
  | { name: 'customizer'; themeId: string }
  | { name: 'llm' }
  | { name: 'stt' }
  | { name: 'tts' }
  | { name: 'plugins' }
  | { name: 'analytics' }
  | { name: 'users' }
  | { name: 'settings' };

type Theme = 'light' | 'dark';

/** View <-> URL hash, so a refresh (or a shared link) lands on the same page. */
function viewToHash(v: View): string {
  switch (v.name) {
    case 'editor':
      return `editor/${v.formId}`;
    case 'submissions':
      return `submissions/${v.formId}`;
    case 'customizer':
      return `customizer/${v.themeId}`;
    default:
      return v.name;
  }
}

function hashToView(hash: string): View {
  const [name, param] = hash.replace(/^#\/?/, '').split('/');
  switch (name) {
    case 'editor':
      return param ? { name: 'editor', formId: param } : { name: 'forms' };
    case 'submissions':
      return param ? { name: 'submissions', formId: param } : { name: 'forms' };
    case 'customizer':
      return param ? { name: 'customizer', themeId: param } : { name: 'themes' };
    case 'themes':
    case 'llm':
    case 'stt':
    case 'tts':
    case 'plugins':
    case 'analytics':
    case 'users':
    case 'settings':
      return { name };
    default:
      return { name: 'forms' };
  }
}

function useTheme(): [Theme, () => void] {
  const [theme, setTheme] = useState<Theme>(
    () => (localStorage.getItem('vf-theme') as Theme) || 'light',
  );

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    localStorage.setItem('vf-theme', theme);
  }, [theme]);

  return [theme, () => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))];
}

export function App() {
  const [view, setView] = useState<View>(() => hashToView(window.location.hash));
  const [theme, toggleTheme] = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  // Desktop-only: collapse the sidebar so the content panel goes fullscreen.
  const [collapsed, setCollapsed] = useState(
    () => localStorage.getItem('vf-sidebar-collapsed') === '1',
  );
  const me = useAuth();

  useEffect(() => {
    localStorage.setItem('vf-sidebar-collapsed', collapsed ? '1' : '0');
  }, [collapsed]);

  // Keep view in sync with the URL hash so back/forward and refresh work.
  useEffect(() => {
    const onHash = () => setView(hashToView(window.location.hash));
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  // Deep-linking to an owner-only page as a non-owner falls back to Forms.
  useEffect(() => {
    if ((view.name === 'users' || view.name === 'plugins') && me.role !== 'owner') {
      go({ name: 'forms' });
    }
  }, [view.name, me.role]);

  // Navigating writes the hash (the listener above updates `view`) and closes
  // the mobile drawer; on desktop the drawer close is a no-op.
  function go(next: View) {
    setMenuOpen(false);
    const hash = `#/${viewToHash(next)}`;
    if (window.location.hash === hash) setView(next);
    else window.location.hash = hash;
  }

  return (
    <div className={ui.appShell}>
      <aside
        className={ui.cx(
          ui.sidebar,
          menuOpen ? 'translate-x-0' : '-translate-x-full',
          !collapsed && ui.sidebarDesktop,
        )}
      >
        <div className={ui.brand} onClick={() => go({ name: 'forms' })}>
          <img src={logo} alt="Voiceform Logo" className="size-8" />
          <span className="flex text-lg tracking-wide">
            <span className="font-bold">VOICE</span><span className="font-normal">FORM</span>
          </span>
          {!collapsed && (
            <button
              className={ui.collapseBtn}
              title="Hide menu"
              aria-label="Hide menu"
              onClick={(e) => {
                e.stopPropagation();
                setCollapsed(true);
              }}
            >
              «
            </button>
          )}
        </div>
        <nav className={ui.sidebarNav}>
          <button
            className={ui.navBtn(['forms', 'editor', 'submissions'].includes(view.name))}
            onClick={() => go({ name: 'forms' })}
          >
            ▤ Forms
          </button>
          <button
            className={ui.navBtn(view.name === 'analytics')}
            onClick={() => go({ name: 'analytics' })}
          >
            ∿ Analytics
          </button>
          <div className={ui.navSection}>Design</div>
          <button
            className={ui.navBtn(['themes', 'customizer'].includes(view.name))}
            onClick={() => go({ name: 'themes' })}
          >
            ◧ Themes
          </button>
          <div className={ui.navSection}>AI Model</div>
          <button
            className={ui.navBtn(view.name === 'llm')}
            onClick={() => go({ name: 'llm' })}
          >
            ✦ LLM Settings
          </button>
          <div className={ui.navSection}>Voice</div>
          <button
            className={ui.navBtn(view.name === 'stt')}
            onClick={() => go({ name: 'stt' })}
          >
            ◉ Speech to text
          </button>
          <button
            className={ui.navBtn(view.name === 'tts')}
            onClick={() => go({ name: 'tts' })}
          >
            ♪ Text to speech
          </button>
          <div className={ui.navSection}>System</div>
          {me.role === 'owner' && (
            <>
              <button
                className={ui.navBtn(view.name === 'plugins')}
                onClick={() => go({ name: 'plugins' })}
              >
                ⬡ Plugins
              </button>
              <button
                className={ui.navBtn(view.name === 'users')}
                onClick={() => go({ name: 'users' })}
              >
                ◈ Users
              </button>
            </>
          )}
          <button
            className={ui.navBtn(view.name === 'settings')}
            onClick={() => go({ name: 'settings' })}
          >
            ⚙ Settings
          </button>
        </nav>
        <button className={ui.themeToggle} onClick={toggleTheme}>
          <span className="w-5 text-center text-base">{theme === 'dark' ? '☀' : '☾'}</span>
          {theme === 'dark' ? 'Light mode' : 'Dark mode'}
        </button>
        <button
          className={ui.themeToggle}
          title={me.email}
          onClick={() => api.authLogout().then(() => window.location.reload())}
        >
          <span className="w-5 text-center text-base">⎋</span>
          Sign out{me.email ? ` (${me.role})` : ''}
        </button>
        <footer className={ui.sidebarFooter}>
          v0.1.0 · <a className={ui.sidebarFooterLink} href="https://github.com/daz-williams/voiceform" target="_blank" rel="noreferrer">open source</a>
        </footer>
      </aside>

      {menuOpen && <div className={ui.backdrop} onClick={() => setMenuOpen(false)} />}

      {collapsed && (
        <button
          className={ui.expandTab}
          title="Show menu"
          aria-label="Show menu"
          onClick={() => setCollapsed(false)}
        >
          »
        </button>
      )}

      <main className={ui.mainCol}>
        <header className={ui.mobileBar}>
          <button className={ui.hamburger} aria-label="Open menu" onClick={() => setMenuOpen(true)}>☰</button>
          <img src={logo} alt="Voiceform Logo" className="size-7" />
          <span className="flex text-base tracking-wide">
            <span className="font-bold">VOICE</span><span className="font-normal">FORM</span>
          </span>
        </header>

        <div className={ui.cx(ui.content, !collapsed && ui.contentBesideSidebar)}>
          <div className={ui.contentCard}>
            {view.name === 'forms' && <FormsList onNavigate={go} />}
            {view.name === 'editor' && (
              <FormEditor formId={view.formId} onNavigate={go} />
            )}
            {view.name === 'submissions' && (
              <Submissions formId={view.formId} onNavigate={go} />
            )}
            {view.name === 'themes' && <Themes onNavigate={go} />}
            {view.name === 'customizer' && (
              <Customizer key={view.themeId} themeId={view.themeId} onNavigate={go} />
            )}
            {view.name === 'llm' && <LlmSettings />}
            {view.name === 'stt' && <SpeechMarketplace kind="stt" />}
            {view.name === 'tts' && <SpeechMarketplace kind="tts" />}
            {view.name === 'plugins' && <Plugins />}
            {view.name === 'users' && <Users />}
            {view.name === 'analytics' && <Analytics />}
            {view.name === 'settings' && <Settings />}
          </div>
        </div>
      </main>
    </div>
  );
}
