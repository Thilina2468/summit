import { useCallback, useState } from "react";
import { Search, Mic, Send } from "./Icons";
import { useVoiceRecorder } from "@/lib/voice";
import { voiceStream } from "@/lib/api";

interface ChatBarProps {
  placeholder?: string;
  onSend?: (message: string) => void;
  onVoiceClick?: () => void;
  disabled?: boolean;
  projectId?: string;
  onVoiceTranscription?: (text: string) => void;
  onVoiceAnswer?: (chunk: string) => void;
  onError?: (message: string) => void;
}

function getErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  return "Voice request failed";
}

export function ChatBar({
  placeholder = "Ask Summit anything…",
  onSend,
  onVoiceClick,
  disabled = false,
  projectId,
  onVoiceTranscription,
  onVoiceAnswer,
  onError,
}: ChatBarProps) {
  const [value, setValue] = useState("");
  const [streaming, setStreaming] = useState(false);
  const { recording, start, stop, error: recorderError } = useVoiceRecorder();

  const handleSend = () => {
    if (!value.trim() || disabled || recording || streaming) return;
    onSend?.(value.trim());
    setValue("");
  };

  const runStream = useCallback(
    async (pid: string, blob: Blob) => {
      setStreaming(true);
      try {
        for await (const evt of voiceStream(pid, blob)) {
          if (evt.type === "transcription") {
            onVoiceTranscription?.(evt.text);
          } else if (evt.type === "answer") {
            onVoiceAnswer?.(evt.text);
          } else if (evt.type === "done") {
            break;
          }
        }
      } catch (err: unknown) {
        onError?.(getErrorMessage(err));
      } finally {
        setStreaming(false);
      }
    },
    [onVoiceAnswer, onVoiceTranscription, onError],
  );

  const handleVoice = useCallback(async () => {
    if (onVoiceClick) {
      onVoiceClick();
      return;
    }
    if (!projectId) {
      onError?.("No project selected for voice chat.");
      return;
    }
    if (streaming) return;

    if (recording) {
      try {
        const blob = await stop();
        await runStream(projectId, blob);
      } catch (err: unknown) {
        onError?.(getErrorMessage(err));
      }
      return;
    }

    try {
      await start();
    } catch (err: unknown) {
      onError?.(getErrorMessage(err));
    }
  }, [onVoiceClick, projectId, recording, streaming, start, stop, runStream, onError]);

  const voiceEnabled = Boolean(onVoiceClick) || Boolean(projectId);
  const inputDisabled = disabled || recording || streaming;
  const micLabel = recording
    ? "Stop recording…"
    : streaming
      ? "Processing voice…"
      : "Tap to speak";
  const errMsg = recorderError;
  void errMsg; // surfaced via onError on user action paths

  return (
    <div className="chat-bar">
      <div className="chat-wrap">
        <span className="chat-lead">
          <Search size={14} />
        </span>
        <input
          className="chat-input-bare"
          placeholder={recording ? "Listening…" : placeholder}
          value={value}
          disabled={inputDisabled}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleSend()}
        />
        <button
          type="button"
          className="btn-icon"
          aria-label={micLabel}
          aria-pressed={recording}
          title={micLabel}
          onClick={handleVoice}
          disabled={!voiceEnabled || streaming}
          style={
            recording
              ? { color: "#ef4444", position: "relative" }
              : undefined
          }
        >
          <Mic size={14} />
          {recording && (
            <span
              aria-hidden="true"
              style={{
                position: "absolute",
                top: 2,
                right: 2,
                width: 6,
                height: 6,
                borderRadius: "50%",
                background: "#ef4444",
                animation: "summit-pulse 1s ease-in-out infinite",
              }}
            />
          )}
        </button>
        <button
          type="button"
          className="btn-icon btn-send"
          onClick={handleSend}
          aria-label="Send"
          disabled={inputDisabled || !value.trim()}
        >
          <Send size={13} />
        </button>
      </div>
    </div>
  );
}
