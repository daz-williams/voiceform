import { Router, json, raw } from 'express';
import type { PublicSpeechConfig, SpeechKind, SpeechSelection } from '@voiceform/core';
import type { Store } from '../db.js';
import { DEFAULT_PROVIDER, getProvider, providersOf } from './registry.js';

function getSelection(store: Store, kind: SpeechKind): SpeechSelection {
  const rawValue = store.getSetting(`speech.${kind}`);
  if (rawValue) {
    try {
      return JSON.parse(rawValue) as SpeechSelection;
    } catch {
      /* fall through to default */
    }
  }
  return { provider: DEFAULT_PROVIDER[kind], config: {} };
}

export function createSpeechApi(store: Store): Router {
  const router = Router();

  /** Admin: the marketplace listing. Secrets are never echoed back. */
  router.get('/speech/providers', json(), async (_req, res) => {
    const result: Record<string, unknown[]> = { stt: [], tts: [] };
    for (const kind of ['stt', 'tts'] as const) {
      const selection = getSelection(store, kind);
      for (const p of await providersOf(kind)) {
        const config: Record<string, string> = {};
        let configured = true;
        for (const field of p.info.configFields) {
          const value = selection.provider === p.info.id ? selection.config[field.key] ?? '' : '';
          if (field.type === 'password') {
            config[field.key] = ''; // never send secrets to the browser
            if (field.required && !(selection.provider === p.info.id && value)) configured = false;
          } else {
            config[field.key] = value;
            if (field.required && !value && selection.provider === p.info.id) configured = false;
          }
        }
        result[kind].push({
          ...p.info,
          active: selection.provider === p.info.id,
          configured: selection.provider === p.info.id ? configured : undefined,
          config,
          hasSecrets:
            selection.provider === p.info.id &&
            p.info.configFields.some((f) => f.type === 'password' && selection.config[f.key]),
        });
      }
    }
    res.json(result);
  });

  /** Admin: activate a provider and/or save its config. */
  router.put('/speech/:kind', json(), async (req, res) => {
    const kind = req.params.kind as SpeechKind;
    if (kind !== 'stt' && kind !== 'tts') return res.status(400).json({ error: 'Bad kind' });

    const provider = await getProvider(kind, req.body?.provider);
    if (!provider) return res.status(404).json({ error: 'Unknown provider' });

    const previous = getSelection(store, kind);
    const incoming: Record<string, string> = req.body?.config ?? {};
    const config: Record<string, string> = {};
    for (const field of provider.info.configFields) {
      const value = incoming[field.key];
      if (field.type === 'password' && !value) {
        // Empty password field means "keep the saved key".
        if (previous.provider === provider.info.id && previous.config[field.key]) {
          config[field.key] = previous.config[field.key];
        }
      } else if (typeof value === 'string' && value.trim()) {
        config[field.key] = value.trim();
      }
      if (field.required && !config[field.key]) {
        return res.status(400).json({ error: `"${field.label}" is required for ${provider.info.name}` });
      }
    }

    store.setSetting(`speech.${kind}`, JSON.stringify({ provider: provider.info.id, config }));
    res.json({ ok: true });
  });

  /** Public: what the widget needs to know (no secrets). */
  router.get('/speech/config', async (_req, res) => {
    const config: PublicSpeechConfig = { stt: 'browser', tts: 'browser' };
    for (const kind of ['stt', 'tts'] as const) {
      const selection = getSelection(store, kind);
      const provider = await getProvider(kind, selection.provider);
      if (provider?.info.serverSide) config[kind] = 'server';
    }
    res.json(config);
  });

  /** Public: transcribe one utterance with the active server-side STT provider. */
  router.post(
    '/stt',
    raw({ type: ['audio/*', 'application/octet-stream'], limit: '25mb' }),
    async (req, res) => {
      const selection = getSelection(store, 'stt');
      const provider = await getProvider('stt', selection.provider);
      if (!provider?.stt) {
        return res.status(400).json({ error: 'No server-side STT provider is active.' });
      }
      try {
        const audio = new Uint8Array(req.body as Buffer);
        if (!audio.length) return res.status(400).json({ error: 'No audio received.' });
        const mime = req.headers['content-type'] || 'audio/webm';
        const context = typeof req.query.context === 'string' ? req.query.context : undefined;
        const text = await provider.stt.transcribe(audio, String(mime), selection.config, context);
        res.json({ text });
      } catch (err) {
        console.error(`  [stt:${selection.provider}]`, err);
        res.status(502).json({ error: 'Transcription failed.' });
      }
    }
  );

  /** Public: synthesize speech with the active server-side TTS provider. */
  router.post('/tts', json(), async (req, res) => {
    const selection = getSelection(store, 'tts');
    const provider = await getProvider('tts', selection.provider);
    if (!provider?.tts) {
      return res.status(400).json({ error: 'No server-side TTS provider is active.' });
    }
    const text = String(req.body?.text ?? '').slice(0, 2000);
    if (!text) return res.status(400).json({ error: 'No text.' });
    try {
      const { audio, mimeType } = await provider.tts.synthesize(text, selection.config);
      res.setHeader('content-type', mimeType);
      res.send(Buffer.from(audio));
    } catch (err) {
      console.error(`  [tts:${selection.provider}]`, err);
      res.status(502).json({ error: 'Speech synthesis failed.' });
    }
  });

  return router;
}
