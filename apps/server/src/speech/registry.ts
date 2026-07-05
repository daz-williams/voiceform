import { hooks, type SpeechKind, type SpeechProvider } from '@voiceform/core';

/**
 * Built-in speech providers. This is the seed of the marketplace — plugins
 * append their own vendors via the 'speech.providers' filter and they appear
 * in the admin alongside these, indistinguishable from built-ins.
 */
const BUILTINS: SpeechProvider[] = [
  // ---------- STT ----------
  {
    info: {
      id: 'browser-stt',
      kind: 'stt',
      name: 'Browser speech recognition',
      vendor: 'Built-in',
      description:
        'The Web Speech API built into Chrome and Edge. Free and instant with nothing to configure, but quality varies by browser and it struggles with names and emails. Not available in Firefox/Safari.',
      badges: ['Free', 'No setup', 'Chrome/Edge only'],
      configFields: [],
      serverSide: false,
    },
  },
  {
    info: {
      id: 'whisper-local',
      kind: 'stt',
      name: 'Whisper (self-hosted)',
      vendor: 'whisper.cpp',
      description:
        'OpenAI\'s open-source Whisper model running on your own hardware via a whisper.cpp server. Excellent accuracy, free, private — audio never leaves your machine. Works in every browser.',
      badges: ['Free', 'Local', 'Open source'],
      configFields: [
        {
          key: 'url',
          label: 'whisper.cpp server URL',
          type: 'url',
          placeholder: 'http://whisper:9000',
          required: true,
        },
      ],
      docsUrl: 'https://github.com/ggml-org/whisper.cpp',
      serverSide: true,
    },
    stt: {
      async transcribe(audio, mimeType, config, context) {
        const url = (config.url || 'http://whisper:9000').replace(/\/$/, '');
        const form = new FormData();
        const ext = mimeType.includes('ogg') ? 'ogg' : mimeType.includes('mp4') ? 'mp4' : 'webm';
        form.append('file', new Blob([audio as BlobPart], { type: mimeType }), `audio.${ext}`);
        form.append('response_format', 'json');
        // Whisper biases towards words in its prompt — feed it the question
        // being answered so short replies like "Low" transcribe correctly.
        if (context) form.append('prompt', context.slice(0, 400));
        const res = await fetch(`${url}/inference`, { method: 'POST', body: form });
        if (!res.ok) throw new Error(`whisper.cpp error ${res.status}: ${await res.text()}`);
        const data = (await res.json()) as { text?: string };
        // whisper.cpp inserts segment newlines mid-sentence; flatten them.
        return (data.text ?? '').replace(/\s+/g, ' ').trim();
      },
    },
  },
  {
    info: {
      id: 'deepgram-stt',
      kind: 'stt',
      name: 'Deepgram Nova',
      vendor: 'Deepgram',
      description:
        'Cloud speech recognition tuned for real-world audio. Very fast and highly accurate, with smart formatting for emails, numbers and dates. Priced per minute of audio.',
      badges: ['Cloud', 'API key'],
      configFields: [
        { key: 'apiKey', label: 'API key', type: 'password', required: true },
        { key: 'model', label: 'Model', type: 'text', placeholder: 'nova-3' },
      ],
      docsUrl: 'https://developers.deepgram.com/docs/getting-started-with-pre-recorded-audio',
      serverSide: true,
    },
    stt: {
      async transcribe(audio, mimeType, config, context) {
        const model = config.model || 'nova-3';
        // Deepgram biases via keyterms rather than a free-text prompt.
        const keyterms = (context ?? '')
          .split(/[^A-Za-z0-9'@.-]+/)
          .filter((w) => w.length > 2)
          .slice(0, 24)
          .map((w) => `&keyterm=${encodeURIComponent(w)}`)
          .join('');
        const res = await fetch(
          `https://api.deepgram.com/v1/listen?model=${encodeURIComponent(model)}&smart_format=true${keyterms}`,
          {
            method: 'POST',
            headers: { Authorization: `Token ${config.apiKey}`, 'content-type': mimeType },
            body: audio as BodyInit,
          }
        );
        if (!res.ok) throw new Error(`Deepgram error ${res.status}: ${await res.text()}`);
        const data = (await res.json()) as any;
        return (data.results?.channels?.[0]?.alternatives?.[0]?.transcript ?? '').trim();
      },
    },
  },
  {
    info: {
      id: 'openai-stt',
      kind: 'stt',
      name: 'OpenAI transcription',
      vendor: 'OpenAI',
      description:
        'Whisper and the newer gpt-4o transcription models via the OpenAI API. Strong accuracy across many languages. Priced per minute of audio.',
      badges: ['Cloud', 'API key'],
      configFields: [
        { key: 'apiKey', label: 'API key', type: 'password', required: true },
        { key: 'model', label: 'Model', type: 'text', placeholder: 'gpt-4o-mini-transcribe' },
      ],
      docsUrl: 'https://platform.openai.com/docs/guides/speech-to-text',
      serverSide: true,
    },
    stt: {
      async transcribe(audio, mimeType, config, context) {
        const form = new FormData();
        const ext = mimeType.includes('ogg') ? 'ogg' : mimeType.includes('mp4') ? 'mp4' : 'webm';
        form.append('file', new Blob([audio as BlobPart], { type: mimeType }), `audio.${ext}`);
        form.append('model', config.model || 'gpt-4o-mini-transcribe');
        if (context) form.append('prompt', context.slice(0, 400));
        const res = await fetch('https://api.openai.com/v1/audio/transcriptions', {
          method: 'POST',
          headers: { Authorization: `Bearer ${config.apiKey}` },
          body: form,
        });
        if (!res.ok) throw new Error(`OpenAI error ${res.status}: ${await res.text()}`);
        const data = (await res.json()) as { text?: string };
        return (data.text ?? '').trim();
      },
    },
  },

  // ---------- TTS ----------
  {
    info: {
      id: 'browser-tts',
      kind: 'tts',
      name: 'Browser voices',
      vendor: 'Built-in',
      description:
        "The visitor's operating system voices via the Web Speech API. Free, instant, works everywhere — but voice quality depends on their device.",
      badges: ['Free', 'No setup', 'All browsers'],
      configFields: [],
      serverSide: false,
    },
  },
  {
    info: {
      id: 'openai-tts',
      kind: 'tts',
      name: 'OpenAI voices',
      vendor: 'OpenAI',
      description:
        'Natural, expressive voices from the gpt-4o-mini-tts model. Priced per character.',
      badges: ['Cloud', 'API key'],
      configFields: [
        { key: 'apiKey', label: 'API key', type: 'password', required: true },
        { key: 'voice', label: 'Voice', type: 'text', placeholder: 'alloy' },
        { key: 'model', label: 'Model', type: 'text', placeholder: 'gpt-4o-mini-tts' },
      ],
      docsUrl: 'https://platform.openai.com/docs/guides/text-to-speech',
      serverSide: true,
    },
    tts: {
      async synthesize(text, config) {
        const res = await fetch('https://api.openai.com/v1/audio/speech', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${config.apiKey}`,
            'content-type': 'application/json',
          },
          body: JSON.stringify({
            model: config.model || 'gpt-4o-mini-tts',
            voice: config.voice || 'alloy',
            input: text,
          }),
        });
        if (!res.ok) throw new Error(`OpenAI TTS error ${res.status}: ${await res.text()}`);
        return { audio: new Uint8Array(await res.arrayBuffer()), mimeType: 'audio/mpeg' };
      },
    },
  },
  {
    info: {
      id: 'elevenlabs-tts',
      kind: 'tts',
      name: 'ElevenLabs',
      vendor: 'ElevenLabs',
      description:
        'Industry-leading lifelike voices with a large voice library and voice cloning. Priced per character.',
      badges: ['Cloud', 'API key'],
      configFields: [
        { key: 'apiKey', label: 'API key', type: 'password', required: true },
        { key: 'voiceId', label: 'Voice ID', type: 'text', placeholder: '21m00Tcm4TlvDq8ikWAM (Rachel)' },
        { key: 'modelId', label: 'Model', type: 'text', placeholder: 'eleven_turbo_v2_5' },
      ],
      docsUrl: 'https://elevenlabs.io/docs/api-reference/text-to-speech',
      serverSide: true,
    },
    tts: {
      async synthesize(text, config) {
        const voiceId = config.voiceId || '21m00Tcm4TlvDq8ikWAM';
        const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`, {
          method: 'POST',
          headers: { 'xi-api-key': config.apiKey, 'content-type': 'application/json' },
          body: JSON.stringify({
            text,
            model_id: config.modelId || 'eleven_turbo_v2_5',
          }),
        });
        if (!res.ok) throw new Error(`ElevenLabs error ${res.status}: ${await res.text()}`);
        return { audio: new Uint8Array(await res.arrayBuffer()), mimeType: 'audio/mpeg' };
      },
    },
  },
  {
    info: {
      id: 'deepgram-tts',
      kind: 'tts',
      name: 'Deepgram Aura',
      vendor: 'Deepgram',
      description: 'Fast, natural voices built for real-time conversation. Priced per character.',
      badges: ['Cloud', 'API key'],
      configFields: [
        { key: 'apiKey', label: 'API key', type: 'password', required: true },
        { key: 'model', label: 'Voice model', type: 'text', placeholder: 'aura-2-thalia-en' },
      ],
      docsUrl: 'https://developers.deepgram.com/docs/text-to-speech',
      serverSide: true,
    },
    tts: {
      async synthesize(text, config) {
        const model = config.model || 'aura-2-thalia-en';
        const res = await fetch(
          `https://api.deepgram.com/v1/speak?model=${encodeURIComponent(model)}`,
          {
            method: 'POST',
            headers: { Authorization: `Token ${config.apiKey}`, 'content-type': 'application/json' },
            body: JSON.stringify({ text }),
          }
        );
        if (!res.ok) throw new Error(`Deepgram TTS error ${res.status}: ${await res.text()}`);
        return { audio: new Uint8Array(await res.arrayBuffer()), mimeType: 'audio/mpeg' };
      },
    },
  },
];

/** All providers: built-ins plus anything plugins registered. */
export async function allProviders(): Promise<SpeechProvider[]> {
  return hooks.applyFilters<SpeechProvider[]>('speech.providers', [...BUILTINS]);
}

export async function providersOf(kind: SpeechKind): Promise<SpeechProvider[]> {
  return (await allProviders()).filter((p) => p.info.kind === kind);
}

export async function getProvider(kind: SpeechKind, id: string): Promise<SpeechProvider | undefined> {
  return (await providersOf(kind)).find((p) => p.info.id === id);
}

export const DEFAULT_PROVIDER: Record<SpeechKind, string> = {
  stt: 'browser-stt',
  tts: 'browser-tts',
};
