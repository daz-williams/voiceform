import { randomUUID } from 'node:crypto';
import type { DestinationSelection, Submission, VoiceForm } from '@voiceform/core';
import type { Store } from '../db.js';
import { destinationProviders } from './registry.js';

const RETRY_DELAYS_MS = [0, 2_000, 8_000];

/**
 * The delivery engine: fan a submission out to every enabled destination,
 * retrying failures with backoff and recording every outcome in the delivery
 * log. Runs after the submission is safely in the database, and never blocks
 * the visitor's response.
 */
export async function deliverSubmission(
  store: Store,
  form: VoiceForm,
  submission: Submission
): Promise<void> {
  const selections = effectiveDestinations(store, form);
  if (!selections.length) return;
  const providers = await destinationProviders();

  await Promise.all(
    selections
      .filter((s) => s.enabled)
      .map(async (selection) => {
        const provider = providers.find((p) => p.info.id === selection.id);
        if (!provider?.deliver) return;

        let lastError = '';
        for (let attempt = 0; attempt < RETRY_DELAYS_MS.length; attempt++) {
          if (RETRY_DELAYS_MS[attempt]) await sleep(RETRY_DELAYS_MS[attempt]);
          try {
            await provider.deliver({ form, submission, config: selection.config });
            store.recordDelivery({
              id: randomUUID(),
              formId: form.id,
              submissionId: submission.id,
              provider: selection.id,
              status: 'ok',
              attempts: attempt + 1,
              createdAt: new Date().toISOString(),
            });
            console.log(`  [destinations] ${selection.id} delivered ${submission.id} (attempt ${attempt + 1})`);
            return;
          } catch (err) {
            lastError = String((err as Error).message ?? err).slice(0, 300);
            console.warn(`  [destinations] ${selection.id} attempt ${attempt + 1} failed: ${lastError}`);
          }
        }
        store.recordDelivery({
          id: randomUUID(),
          formId: form.id,
          submissionId: submission.id,
          provider: selection.id,
          status: 'failed',
          attempts: RETRY_DELAYS_MS.length,
          error: lastError,
          createdAt: new Date().toISOString(),
        });
      })
  );
}

/**
 * A form's destinations: the stored marketplace config, or — for forms saved
 * before the marketplace existed — a migration of the legacy embedded
 * email/webhookUrl settings.
 */
export function effectiveDestinations(store: Store, form: VoiceForm): DestinationSelection[] {
  const stored = store.getFormDestinations(form.id);
  if (stored.length) return stored;
  const legacy: DestinationSelection[] = [];
  const d = form.settings.destinations;
  if (d?.webhookUrl) legacy.push({ id: 'webhook', enabled: true, config: { url: d.webhookUrl } });
  if (d?.email) legacy.push({ id: 'email-plugin', enabled: true, config: { to: d.email } });
  return legacy;
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}
