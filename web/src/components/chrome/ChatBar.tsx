import { useCallback, useEffect, useRef, useState } from "react";
import { Search, Mic, Send } from "./Icons";
import { useVoiceRecorder } from "@/lib/voice";
import { voiceFull, voiceStream } from "@/lib/api";

interface ChatBarProps {
  placeholder?: string;
  onSend?: (message: string) => void;
  onVoiceClick?: () => void;
  disabled?: boolean;
  projectId?: string;
  onVoiceTranscription?: (text: string) => void;
  onVoiceAnswer?: (chunk: string) => void;
  onError?: (message: string) => void;
  useTTS?: boolean;
  onAudioPlayback?: (audioUrl: string) => void;
  onSpeakingChange?: (speaking: boolean) => void;
}

function getErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  return "Voice request failed";
}

function base64ToWavBlob(b64: string): Blob {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: "audio/wav" });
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
  useTTS = false,
  onAudioPlayback,
  onSpeakingChange,
}: ChatBarProps) {
  const [value, setValue] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const { recording, start, stop, error: recorderError } = useVoiceRecorder();

  const cleanupAudio = useCallback(() => {
    const a = audioRef.current;
    if (a) {
      a.pause();
      a.src = "";
    }
    audioRef.current = null;
    const url = audioUrlRef.current;
    if (url) {
      URL.revokeObjectURL(url);
      audioUrlRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      cleanupAudio();
    };
  }, [cleanupAudio]);

  useEffect(() => {
    onSpeakingChange?.(speaking);
  }, [speaking, onSpeakingChange]);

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

  const runFull = useCallback(
    async (pid: string, blob: Blob) => {
      setStreaming(true);
      try {
        const res = await voiceFull(pid, blob);
        if (res.transcription) onVoiceTranscription?.(res.transcription);
        if (res.answer) onVoiceAnswer?.(res.answer);

        cleanupAudio();
        const wav = base64ToWavBlob(res.audio_base64);
        const objectUrl = URL.createObjectURL(wav);
        audioUrlRef.current = objectUrl;
        const audio = new Audio(objectUrl);
        audioRef.current = audio;
        onAudioPlayback?.(objectUrl);

        const finish = () => {
          setSpeaking(false);
          cleanupAudio();
        };
        audio.onended = finish;
        audio.onerror = () => {
          onError?.("Audio playback failed");
          finish();
        };
        setSpeaking(true);
        try {
          await audio.play();
        } catch (err: unknown) {
          onError?.(getErrorMessage(err));
          finish();
        }
      } catch (err: unknown) {
        onError?.(getErrorMessage(err));
      } finally {
        setStreaming(false);
      }
    },
    [cleanupAudio, onAudioPlayback, onError, onVoiceAnswer, onVoiceTranscription],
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
        if (useTTS) {
          await runFull(projectId, blob);
        } else {
          await runStream(projectId, blob);
        }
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
  }, [
    onVoiceClick,
    projectId,
    recording,
    streaming,
    start,
    stop,
    runStream,
    runFull,
    useTTS,
    onError,
  ]);

  const voiceEnabled = Boolean(onVoiceClick) || Boolean(projectId);
  const inputDisabled = disabled || recording || streaming || speaking;
  const micLabel = recording
    ? "Stop recording…"
    : speaking
      ? "Speaking…"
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
