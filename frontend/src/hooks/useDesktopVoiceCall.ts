import { useEffect, useRef, useState, type MutableRefObject } from "react";
import {
  primeSpeechSynthesis,
  recordUntilSilence,
  stopSpeaking,
  type CallPhase,
} from "../lib/desktopVoiceCall";
import type { VoiceLang } from "../lib/voiceInput";

export type DesktopCallHandlers = {
  lang: VoiceLang;
  blockedReason: string | null;
  transcribe: (blob: Blob, extension: string, durationSeconds: number) => Promise<string>;
  sendAndRead: (text: string) => Promise<string>;
  speakReply: (reply: string, userTranscript: string) => Promise<boolean>;
  onError: (message: string) => void;
};

function formatElapsed(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

/** Interactive call: listen, send, speak, listen again until the user hangs up. */
export function useDesktopVoiceCall(enabled: boolean, handlers: MutableRefObject<DesktopCallHandlers>) {
  const [active, setActive] = useState(false);
  const [mutedMic, setMutedMic] = useState(false);
  const [mutedSpeaker, setMutedSpeaker] = useState(false);
  const [phase, setPhase] = useState<CallPhase>("idle");
  const [elapsedLabel, setElapsedLabel] = useState("0:00");
  const activeRef = useRef(false);
  const mutedMicRef = useRef(false);
  const mutedSpeakerRef = useRef(false);
  const generation = useRef(0);
  const streamRef = useRef<MediaStream | null>(null);

  function stopStream() {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }

  function endCall() {
    generation.current += 1;
    activeRef.current = false;
    setActive(false);
    setPhase("idle");
    setMutedMic(false);
    setMutedSpeaker(false);
    mutedMicRef.current = false;
    mutedSpeakerRef.current = false;
    stopSpeaking();
    stopStream();
  }

  async function runLoop(gen: number, stream: MediaStream) {
    const signal = {
      cancelled: () => generation.current !== gen || !activeRef.current,
      muted: () => mutedMicRef.current,
    };
    while (generation.current === gen && activeRef.current) {
      if (mutedMicRef.current) {
        setPhase("listening");
        await new Promise((resolve) => window.setTimeout(resolve, 200));
        continue;
      }
      setPhase("listening");
      const recorded = await recordUntilSilence(stream, signal);
      if (generation.current !== gen || !activeRef.current || recorded === "cancelled") return;
      if (recorded === "muted") continue;
      if (recorded.blob.size < 200) continue;
      setPhase("thinking");
      let transcript = "";
      try {
        transcript = (await handlers.current.transcribe(recorded.blob, recorded.extension, recorded.durationSeconds)).trim();
      } catch (err) {
        handlers.current.onError(err instanceof Error ? err.message : "Could not transcribe that.");
        endCall();
        return;
      }
      if (generation.current !== gen || !activeRef.current) return;
      if (!transcript) continue;
      let reply = "";
      try {
        reply = await handlers.current.sendAndRead(transcript);
      } catch (err) {
        handlers.current.onError(err instanceof Error ? err.message : "Could not send that.");
        endCall();
        return;
      }
      if (generation.current !== gen || !activeRef.current) return;
      if (!mutedSpeakerRef.current && reply.trim()) {
        setPhase("speaking");
        const spoke = await handlers.current.speakReply(reply, transcript);
        if (!spoke && generation.current === gen && activeRef.current) {
          handlers.current.onError(
            "Could not play the spoken reply. For Persian: enable Text to Speech in Chat Tools for your account, pick a TTS model (e.g. Gemini TTS on OpenRouter) in the model list, or install a Persian voice under Windows Settings → Time & language → Speech.",
          );
        }
        if (generation.current === gen && activeRef.current) setPhase("listening");
      } else if (generation.current === gen && activeRef.current && !mutedMicRef.current) {
        setPhase("listening");
      }
    }
  }

  async function startCall() {
    if (!enabled || activeRef.current) return;
    const blocked = handlers.current.blockedReason;
    if (blocked) {
      handlers.current.onError(blocked);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      handlers.current.onError("Voice calls are not supported in this window.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      streamRef.current = stream;
      primeSpeechSynthesis();
      const gen = generation.current + 1;
      generation.current = gen;
      activeRef.current = true;
      setActive(true);
      setPhase("listening");
      void runLoop(gen, stream);
    } catch {
      stopStream();
      handlers.current.onError("Microphone access denied or unavailable.");
    }
  }

  function toggleCall() {
    if (activeRef.current) endCall();
    else void startCall();
  }

  function toggleMuteMic() {
    if (!activeRef.current) return;
    mutedMicRef.current = !mutedMicRef.current;
    setMutedMic(mutedMicRef.current);
  }

  function toggleMuteSpeaker() {
    if (!activeRef.current) return;
    mutedSpeakerRef.current = !mutedSpeakerRef.current;
    setMutedSpeaker(mutedSpeakerRef.current);
    if (mutedSpeakerRef.current) stopSpeaking();
  }

  useEffect(() => {
    if (!active) return;
    const started = Date.now();
    const id = window.setInterval(() => {
      setElapsedLabel(formatElapsed(Math.floor((Date.now() - started) / 1000)));
    }, 1000);
    return () => window.clearInterval(id);
  }, [active]);

  const toggleCallRef = useRef(toggleCall);
  toggleCallRef.current = toggleCall;

  useEffect(() => {
    if (!enabled) return;
    const onKey = (event: KeyboardEvent) => {
      if (!event.ctrlKey || !event.shiftKey || event.code !== "Space") return;
      const target = event.target instanceof HTMLElement ? event.target : null;
      if (target?.closest("input[type='password'], dialog")) return;
      event.preventDefault();
      toggleCallRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [enabled]);

  useEffect(() => () => endCall(), []);

  const status = !active
    ? ""
    : mutedMic
      ? "Mic muted"
      : phase === "speaking"
        ? "Speaking"
        : phase === "thinking"
          ? "Thinking"
          : "Listening";

  return {
    active,
    mutedMic,
    mutedSpeaker,
    status,
    elapsedLabel,
    startCall,
    endCall,
    toggleMuteMic,
    toggleMuteSpeaker,
  };
}
