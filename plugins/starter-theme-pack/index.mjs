/**
 * Example manifest-based plugin. Demonstrates:
 *  - the voiceform.plugin.json manifest (name, version, settings schema)
 *  - reading plugin settings in register()
 *  - extending a marketplace via a filter (themes.registry)
 */
export default {
  name: 'starter-theme-pack',
  register({ hooks, settings, log }) {
    const accent = settings.accent || '#39FF14';
    hooks.addFilter('themes.registry', (starters) => [
      ...starters,
      {
        id: 'starter-neon',
        name: 'Neon',
        description: 'Black canvas, electric accent — added by the starter-theme-pack plugin.',
        tokens: {
          primaryColor: accent,
          backgroundColor: '#050505',
          surfaceColor: '#111111',
          textColor: '#EDEDED',
          fontFamily: "'Inter', system-ui, sans-serif",
          borderRadius: '8px',
          shadow: 'strong',
        },
        layout: { mode: 'split-horizontal', mobile: 'stack' },
        aiPanel: { orb: true, orbStyle: 'ring', orbSize: 180, showTranscript: false, captions: true },
      },
    ]);
    log(`Neon starter theme registered (accent ${accent})`);
  },
};
