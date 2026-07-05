/**
 * Thin wrappers over the browser's built-in speech APIs.
 * Zero cost, zero keys, works offline-ish — the right default for open
 * source. Cloud STT/TTS can be added later as providers.
 */

const RecognitionCtor: any =
  typeof window !== 'undefined'
    ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    : undefined;

export function speechSupport() {
  return {
    stt: Boolean(RecognitionCtor),
    tts: typeof window !== 'undefined' && 'speechSynthesis' in window,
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
}
