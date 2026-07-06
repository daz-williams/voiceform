/**
 * Thin wrappers over the browser's built-in speech APIs.
 * Zero cost, zero keys, works offline-ish — the right default for open
 * source. Cloud STT/TTS can be added later as providers.
 */

import { liveSignal } from './visuals/live-signal.js';

const RecognitionCtor: any =
  typeof window !== 'undefined'
    ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    : undefined;

export function speechSupport() {
  return {
    stt: Boolean(RecognitionCtor),
    tts: typeof window !== 'undefined' && 'speechSynthesis' in window,
    recording:
      typeof window !== 'undefined' &&
      typeof MediaRecorder !== 'undefined' &&
      Boolean(navigator.mediaDevices?.getUserMedia),
  };
}

export interface ListenHandle {
  stop: () => void;
}

/**
 * Listen for a single utterance. Calls onInterim with live partial text and
 * onFinal exactly once with the finished transcript (or onEnd if nothing was
 * heard).
 */
export function listen(opts: {
  onInterim: (text: string) => void;
  onFinal: (text: string) => void;
  onEnd: () => void;
}): ListenHandle {
  const rec = new RecognitionCtor();
  rec.lang = navigator.language || 'en-US';
  rec.interimResults = true;
  rec.continuous = false;
  rec.maxAlternatives = 1;

  let finalText = '';
  let finished = false;

  rec.onresult = (event: any) => {
    let interim = '';
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const result = event.results[i];
      if (result.isFinal) finalText += result[0].transcript;
      else interim += result[0].transcript;
    }
    opts.onInterim(finalText + interim);
  };

  rec.onerror = () => {
    /* fall through to onend */
  };

  rec.onend = () => {
    if (finished) return;
    finished = true;
    const text = finalText.trim();
    if (text) opts.onFinal(text);
    else opts.onEnd();
  };

  rec.start();

  return {
    stop: () => {
      try {
        rec.stop();
      } catch {
        /* already stopped */
      }
    },
  };
}

/**
 * Server-side STT path: record one utterance with the microphone, detecting
 * end-of-speech via audio levels, then POST it to /api/stt for transcription.
 * Works in every browser with MediaRecorder (Chrome, Firefox, Safari, Edge).
 */
export function recordUtterance(opts: {
  apiBase: string;
  /** The question being answered — sent to the server to bias transcription. */
  context?: string;
  onLevel?: (level: number) => void;
  onFinal: (text: string) => void;
  onEnd: () => void;
  onError: (message: string) => void;
}): ListenHandle {
  let cancelled = false;
  let cleanupFns: Array<() => void> = [];

  (async () => {
    let stream: MediaStream;
    try {
      // Echo cancellation stops the mic re-capturing the assistant's own
      // voice; noise suppression + AGC give the STT model cleaner audio.
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      });
    } catch {
      if (!cancelled) opts.onError('Microphone access was denied.');
      return;
    }
    cleanupFns.push(() => stream.getTracks().forEach((t) => t.stop()));
    if (cancelled) return runCleanup();

    const ctx = new AudioContext();
    cleanupFns.push(() => void ctx.close().catch(() => undefined));
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 2048;
    ctx.createMediaStreamSource(stream).connect(analyser);
    const samples = new Float32Array(analyser.fftSize);

    const recorder = new MediaRecorder(stream, { audioBitsPerSecond: 128_000 });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    recorder.start(250);

    // End-of-utterance detection: wait for speech to start, then stop after
    // a stretch of silence. Give up if nothing is said at all.
    const SILENCE_MS = 1300;
    const MAX_UTTERANCE_MS = 25000;
    const NO_SPEECH_TIMEOUT_MS = 8000;
    const startedAt = Date.now();
    let speechStarted = false;
    let lastLoudAt = Date.now();

    const timer = setInterval(() => {
      if (cancelled) return;
      analyser.getFloatTimeDomainData(samples);
      let sum = 0;
      for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
      const rms = Math.sqrt(sum / samples.length);
      const norm = Math.min(1, rms * 8);
      opts.onLevel?.(norm);
      liveSignal.publish(norm); // feed the Voice Visual while the mic is live

      const now = Date.now();
      if (rms > 0.015) {
        speechStarted = true;
        lastLoudAt = now;
      }
      const done =
        (speechStarted && now - lastLoudAt > SILENCE_MS) ||
        now - startedAt > MAX_UTTERANCE_MS ||
        (!speechStarted && now - startedAt > NO_SPEECH_TIMEOUT_MS);
      if (done) finish();
    }, 100);
    cleanupFns.push(() => clearInterval(timer));

    async function finish() {
      clearInterval(timer);
      const stopped = new Promise<void>((resolve) => {
        recorder.onstop = () => resolve();
      });
      recorder.stop();
      await stopped;
      const heard = speechStarted;
      const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
      runCleanup();
      if (cancelled) return;
      if (!heard || blob.size < 1000) return opts.onEnd();

      try {
        const query = opts.context ? `?context=${encodeURIComponent(opts.context.slice(0, 400))}` : '';
        const res = await fetch(`${opts.apiBase}/api/stt${query}`, {
          method: 'POST',
          headers: { 'content-type': (blob.type || 'audio/webm').split(';')[0] },
          body: blob,
        });
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error((body as any).error || `Transcription failed (${res.status})`);
        }
        const { text } = (await res.json()) as { text: string };
        if (cancelled) return;
        if (text) opts.onFinal(text);
        else opts.onEnd();
      } catch (e) {
        if (!cancelled) opts.onError((e as Error).message);
      }
    }

    cleanupFns.push(() => {
      if (recorder.state !== 'inactive') recorder.stop();
    });
  })();

  function runCleanup() {
    cleanupFns.forEach((fn) => fn());
    cleanupFns = [];
  }

  return {
    stop: () => {
      cancelled = true;
      runCleanup();
    },
  };
}

let currentAudio: HTMLAudioElement | null = null;
let ttsCtx: AudioContext | null = null;

/**
 * Route a playing TTS element through an AnalyserNode and publish its RMS to
 * the Voice Visual bus each frame. Connects to the destination first so audio
 * stays audible even if the analyser setup fails; returns a stop function.
 */
function tapTtsAudio(audio: HTMLAudioElement): () => void {
  try {
    ttsCtx = ttsCtx ?? new AudioContext();
    if (ttsCtx.state === 'suspended') void ttsCtx.resume();
    const src = ttsCtx.createMediaElementSource(audio);
    src.connect(ttsCtx.destination); // guarantee audibility first
    const analyser = ttsCtx.createAnalyser();
    analyser.fftSize = 1024;
    src.connect(analyser);
    const buf = new Float32Array(analyser.fftSize);
    let raf = 0;
    const poll = () => {
      analyser.getFloatTimeDomainData(buf);
      let sum = 0;
      for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
      liveSignal.publish(Math.min(1, Math.sqrt(sum / buf.length) * 6));
      raf = requestAnimationFrame(poll);
    };
    raf = requestAnimationFrame(poll);
    return () => {
      cancelAnimationFrame(raf);
      try {
        src.disconnect();
        analyser.disconnect();
      } catch {
        /* already torn down */
      }
    };
  } catch {
    return () => undefined; // no WebAudio — synthetic driver covers it
  }
}

/** Server-side TTS path: fetch synthesized audio and play it. */
export async function speakServer(apiBase: string, text: string): Promise<boolean> {
  try {
    const res = await fetch(`${apiBase}/api/tts`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text }),
    });
    if (!res.ok) return false;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    await new Promise<void>((resolve) => {
      const audio = new Audio(url);
      currentAudio = audio;
      const stopTap = tapTtsAudio(audio);
      const done = () => {
        stopTap();
        resolve();
      };
      audio.onended = done;
      audio.onerror = done;
      audio.play().catch(done);
    });
    URL.revokeObjectURL(url);
    currentAudio = null;
    return true;
  } catch {
    return false;
  }
}

export function speak(
  text: string,
  opts: { rate?: number; pitch?: number; voiceName?: string } = {}
): Promise<void> {
  return new Promise((resolve) => {
    if (!('speechSynthesis' in window) || !text) return resolve();
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = opts.rate ?? 1;
    utterance.pitch = opts.pitch ?? 1;
    if (opts.voiceName) {
      const voice = window.speechSynthesis.getVoices().find((v) => v.name === opts.voiceName);
      if (voice) utterance.voice = voice;
    }
    utterance.onend = () => resolve();
    utterance.onerror = () => resolve();
    window.speechSynthesis.speak(utterance);
  });
}

export function stopSpeaking(): void {
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  if (currentAudio) {
    currentAudio.pause();
    currentAudio = null;
  }
}
