/**
 * Example Voiceform plugin — the "Hello Dolly" of Voiceform.
 *
 * Drop any .mjs file exporting { name, register } into this folder and the
 * server loads it on boot. The register() function receives the same hook
 * registry the core uses, so plugins can do anything built-ins can do.
 */
export default {
  name: 'example-logger',
  register({ hooks, log }) {
    hooks.addAction('server.started', ({ port }) => {
      log(`Voiceform is listening on port ${port}. Happy form filling!`);
    });

    hooks.addAction('submission.created', (submission, form) => {
      log(`New "${form.name}" submission:`, JSON.stringify(submission.values));
    });

    // Filters can transform data in-flight, e.g. trim every string value:
    hooks.addFilter('submission.beforeSave', (values) => {
      const cleaned = {};
      for (const [k, v] of Object.entries(values)) {
        cleaned[k] = typeof v === 'string' ? v.trim() : v;
      }
      return cleaned;
    });
  },
};
