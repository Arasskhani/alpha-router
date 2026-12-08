import { IconMic, IconPhoneEnd, IconSpeaker } from "./DesktopCallIcons";

type Props = {
  status: string;
  elapsedLabel: string;
  mutedMic: boolean;
  mutedSpeaker: boolean;
  onToggleMic: () => void;
  onToggleSpeaker: () => void;
  onEnd: () => void;
  onSummarize?: () => void;
  summarizeBusy?: boolean;
  canSummarize?: boolean;
};

export default function DesktopCallBar({
  status,
  elapsedLabel,
  mutedMic,
  mutedSpeaker,
  onToggleMic,
  onToggleSpeaker,
  onEnd,
  onSummarize,
  summarizeBusy = false,
  canSummarize = false,
}: Props) {
  return (
    <div className="desktop-call-bar" role="region" aria-label="Voice call">
      <div className="desktop-call-bar__status">
        <span className="desktop-call-bar__dot" aria-hidden />
        <span>{status}</span>
        <span className="desktop-call-bar__time">{elapsedLabel}</span>
      </div>
      <div className="desktop-call-bar__actions">
        <button
          type="button"
          className={`desktop-call-bar__icon${mutedMic ? " is-muted" : ""}`}
          onClick={onToggleMic}
          aria-pressed={mutedMic}
          title={mutedMic ? "Unmute microphone" : "Mute microphone"}
        >
          <IconMic muted={mutedMic} />
        </button>
        <button
          type="button"
          className={`desktop-call-bar__icon${mutedSpeaker ? " is-muted" : ""}`}
          onClick={onToggleSpeaker}
          aria-pressed={mutedSpeaker}
          title={mutedSpeaker ? "Unmute speaker" : "Mute speaker"}
        >
          <IconSpeaker muted={mutedSpeaker} />
        </button>
        {canSummarize && onSummarize ? (
          <button
            type="button"
            className="desktop-call-bar__summarize"
            onClick={onSummarize}
            disabled={summarizeBusy}
          >
            {summarizeBusy ? "Summarizing…" : "Summarize"}
          </button>
        ) : null}
        <button type="button" className="desktop-call-bar__end" onClick={onEnd} title="End call">
          <IconPhoneEnd />
        </button>
      </div>
    </div>
  );
}