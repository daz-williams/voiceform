import { createRoot } from 'react-dom/client';
import { App, type AppProps } from './App.js';
import css from './styles.css?inline';

/**
 * Embed API. Two ways to use it:
 *
 * 1. Declarative — drop this anywhere in your HTML:
 *      <script src="https://your-voiceform-server/widget/voiceform.js" defer></script>
 *      <div data-voiceform="my-form-id" style="height:600px"></div>
 *
 * 2. Programmatic:
 *      Voiceform.mount(document.getElementById('slot'), {
 *        formId: 'my-form-id',
 *        apiBase: 'https://your-voiceform-server',
 *      })
 *
 * The API base defaults to the origin the script was loaded from, so the
 * declarative form usually needs no configuration at all.
 */

const scriptOrigin = (() => {
  try {
    const src = (document.currentScript as HTMLScriptElement | null)?.src;
    return src ? new URL(src).origin : '';
  } catch {
    return '';
  }
})();

function injectStyles() {
  if (document.getElementById('voiceform-styles')) return;
  const style = document.createElement('style');
  style.id = 'voiceform-styles';
  style.textContent = css;
  document.head.appendChild(style);
}

/**
 * Prefill values for hidden (or any) fields: URL query params like
 * ?vf_source=newsletter map to field id "source"; the embed can also pass
 * data-values='{"source":"landing-page"}'.
 */
function initialValuesFrom(el?: HTMLElement): Record<string, unknown> {
  const values: Record<string, unknown> = {};
  try {
    new URLSearchParams(window.location.search).forEach((v, k) => {
      if (k.startsWith('vf_')) values[k.slice(3)] = v;
    });
    if (el?.dataset.values) Object.assign(values, JSON.parse(el.dataset.values));
  } catch {
    /* bad JSON in data-values — ignore */
  }
  return values;
}

function mount(el: Element, opts: Omit<AppProps, 'apiBase'> & { apiBase?: string }) {
  injectStyles();
  const root = createRoot(el);
  root.render(
    <App
      formId={opts.formId}
      apiBase={opts.apiBase ?? scriptOrigin}
      fullPage={opts.fullPage}
      initialValues={opts.initialValues}
    />
  );
  return { unmount: () => root.unmount() };
}

function scan() {
  document.querySelectorAll<HTMLElement>('[data-voiceform]').forEach((el) => {
    if (el.dataset.voiceformMounted) return;
    el.dataset.voiceformMounted = 'true';
    mount(el, {
      formId: el.dataset.voiceform!,
      apiBase: el.dataset.api !== undefined ? el.dataset.api : scriptOrigin,
      fullPage: el.dataset.fullpage === 'true',
      initialValues: initialValuesFrom(el),
    });
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', scan);
} else {
  scan();
}

export { mount, scan };
