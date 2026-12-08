import { authFetch } from "../api";
import { pickVoiceRecordingMime } from "./voiceInput";
import { voiceSpeakLocale, type VoiceLang } from "./voiceInput";

/** Steer the model to answer in the caller's language for voice-call turns. */
export function voiceCallUserPrompt(transcript: string, lang: VoiceLang): string {
  const locale = detectSpeakLocale(transcript, lang);
  let replyLanguage: string;
  if (locale.startsWith("fa")) replyLanguage = "Persian (Farsi)";
  else if (locale.startsWith("en")) replyLanguage = "English";
  else if (locale.startsWith("ar")) replyLanguage = "Arabic";
  else replyLanguage = "the same language the user just spoke";
  return [
    "[Interactive voice call]",
    `Reply only in ${replyLanguage}.`,
    "Keep answers short (1–3 sentences), conversational, and easy to speak aloud.",
    "No markdown, code fences, or long bullet lists unless the user explicitly asks.",
    "",
    transcript.trim(),
  ].join("\n");
}

const SILENCE_MS = 1200;
const POLL_MS = 100;
const SPEECH_RMS = 0.02;
export const SPEAK_CHAR_LIMIT = 800;

export type CallPhase = "idle" | "listening" | "thinking" | "speaking";

/** Plain text for Windows speech: no code blocks, capped so a reply cannot hold the speaker. */
export function speakableReply(raw: string): string {
  const withoutCode = raw.replace(/```[\s\S]*?```/g, " ");
  const plain = withoutCode
    .replace(/!\[[^\]]*]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)]\([^)]*\)/g, "$1")
    .replace(/[#>*_`]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return plain.slice(0, SPEAK_CHAR_LIMIT);
}

/** Pick a BCP-47 locale from what was said or written, so Persian talk gets Persian speech. */
export function detectSpeakLocale(text: string, fallback: VoiceLang): string {
  const sample = text.slice(0, 400);
  if (/[\u0600-\u06FF\u0750-\u077F]/.test(sample)) return "fa-IR";
  if (/[A-Za-z]/.test(sample)) return "en-US";
  return voiceSpeakLocale(fallback);
}

function pickSynthVoice(locale: string): SpeechSynthesisVoice | null {
  if (typeof speechSynthesis === "undefined") return null;
  const voices = speechSynthesis.getVoices();
  if (!voices.length) return null;
  const prefix = locale.slice(0, 2).toLowerCase();
  const match =
    voices.find((v) => v.lang.replace("_", "-").toLowerCase().startsWith(locale.toLowerCase()))
    ?? voices.find((v) => v.lang.slice(0, 2).toLowerCase() === prefix);
  if (match) return match;
  // Do not fall back to English for Persian — WebView would read Farsi with an EN voice.
  if (prefix === "fa" || prefix === "ar") return null;
  return voices.find((v) => v.lang.slice(0, 2).toLowerCase() === "en") ?? voices[0] ?? null;
}

function playAudioUrl(url: string): Promise<boolean> {
  return new Promise((resolve) => {
    const audio = new Audio(url);
    let started = false;
    audio.onplaying = () => {
      started = true;
    };
    audio.onended = () => resolve(started);
    audio.onerror = () => resolve(false);
    void audio.play().catch(() => resolve(false));
  });
}

/** Server TTS (OpenRouter / provider models) — better Persian than Windows speechSynthesis. */
export async function speakReplyFromServer(
  text: string,
  modelId: string,
  voice?: string,
): Promise<boolean> {
  const spoken = speakableReply(text);
  if (!spoken || !modelId.trim()) return false;
  try {
    const res = await authFetch("/api/speech/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: spoken,
        model: modelId.trim(),
        persist: false,
        chat_session_id: null,
        ...(voice?.trim() ? { voice: voice.trim() } : {}),
      }),
    });
    if (!res.ok) return false;
    const result = (await res.json()) as { data?: Array<{ url?: string }> };
    const url = result.data?.[0]?.url;
    if (!url) return false;
    return playAudioUrl(url);
  } catch {
    return false;
  }
}

/** Warm Web Speech API (needed in some embedded WebViews, e.g. Tauri / WebView2). */
export function primeSpeechSynthesis(): void {
  if (typeof speechSynthesis === "undefined") return;
  try {
    speechSynthesis.getVoices();
    speechSynthesis.resume();
  } catch {
    /* unavailable */
  }
}

/** Returns false when the environment cannot speak (no API or utterance failed). */
export function speakReply(text: string, lang: VoiceLang, userUtterance?: string): Promise<boolean> {
  const spoken = speakableReply(text);
  if (!spoken || typeof speechSynthesis === "undefined") return Promise.resolve(false);
  const locale = detectSpeakLocale(userUtterance?.trim() || text, lang);
  return new Promise((resolve) => {
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      resolve(ok);
    };
    const run = () => {
      try {
        speechSynthesis.resume();
      } catch {
        /* ignore */
      }
      const utterance = new SpeechSynthesisUtterance(spoken);
      utterance.lang = locale;
      const voice = pickSynthVoice(locale);
      if (voice) utterance.voice = voice;
      utterance.rate = locale.startsWith("fa") ? 0.95 : 1;
      utterance.volume = 1;
      let started = false;
      utterance.onstart = () => {
        started = true;
      };
      utterance.onend = () => finish(started);
      utterance.onerror = () => finish(false);
      speechSynthesis.cancel();
      window.setTimeout(() => {
        try {
          speechSynthesis.speak(utterance);
        } catch {
          finish(false);
        }
        window.setTimeout(() => {
          if (!started && !settled) finish(false);
        }, 400);
      }, 30);
    };
    if (speechSynthesis.getVoices().length) {
      run();
      return;
    }
    const onVoices = () => {
      speechSynthesis.onvoiceschanged = null;
      run();
    };
    speechSynthesis.onvoiceschanged = onVoices;
    window.setTimeout(() => {
      if (!settled && speechSynthesis.getVoices().length) {
        speechSynthesis.onvoiceschanged = null;
        run();
      }
    }, 800);
  });
}

export function stopSpeaking(): void {
  if (typeof speechSynthesis === "undefined") return;
  speechSynthesis.cancel();
}

export type RecordedUtterance = {
  blob: Blob;
  extension: string;
  durationSeconds: number;
};

export type RecordStop = "muted" | "cancelled";

/**
 * Record until the speaker has talked and then been quiet for a short gap.
 * Mute and cancel discard the audio.
 */
export function recordUntilSilence(
  stream: MediaStream,
  signal: { cancelled: () => boolean; muted: () => boolean },
): Promise<RecordedUtterance | RecordStop> {
  const { mimeType, extension } = pickVoiceRecordingMime();
  const recorder = new MediaRecorder(stream, mimeType ? { mimeType, audioBitsPerSecond: 128000 } : { audioBitsPerSecond: 128000 });
  const chunks: Blob[] = [];
  const started = Date.now();
  recorder.ondataavailable = (ev) => {
    if (ev.data.size > 0) chunks.push(ev.data);
  };
  const stopped = new Promise<void>((resolve) => {
    recorder.onstop = () => resolve();
  });
  recorder.start(200);

  const audio = new AudioContext();
  const source = audio.createMediaStreamSource(stream);
  const analyser = audio.createAnalyser();
  analyser.fftSize = 2048;
  source.connect(analyser);
  const data = new Uint8Array(analyser.fftSize);
  let heard = false;
  let silentMs = 0;

  const finish = (
    kind: RecordStop | "keep",
    resolve: (value: RecordedUtterance | RecordStop) => void,
    timer: number,
  ) => {
    window.clearInterval(timer);
    if (recorder.state !== "inactive") recorder.stop();
    void stopped.then(() => {
      void audio.close();
      if (kind !== "keep") {
        resolve(kind);
        return;
      }
      resolve({
        blob: new Blob(chunks, { type: recorder.mimeType || mimeType || "audio/webm" }),
        extension,
        durationSeconds: (Date.now() - started) / 1000,
      });
    });
  };

  return new Promise((resolve) => {
    const timer = window.setInterval(() => {
      if (signal.cancelled()) {
        finish("cancelled", resolve, timer);
        return;
      }
      if (signal.muted()) {
        finish("muted", resolve, timer);
        return;
      }
      analyser.getByteTimeDomainData(data);
      let sum = 0;
      for (let i = 0; i < data.length; i += 1) {
        const v = (data[i] - 128) / 128;
        sum += v * v;
      }
      const rms = Math.sqrt(sum / data.length);
      if (rms > SPEECH_RMS) {
        heard = true;
        silentMs = 0;
        return;
      }
      if (!heard) return;
      silentMs += POLL_MS;
      if (silentMs < SILENCE_MS) return;
      finish("keep", resolve, timer);
    }, POLL_MS);
  });
}
