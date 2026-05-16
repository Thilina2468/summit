import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { BackButton, Brand, Crumb, Topbar } from "@/components/chrome/Topbar";
import { NavPill } from "@/components/chrome/NavPill";
import { Mic, Search, Send, Sparkle } from "@/components/chrome/Icons";
import { Orb } from "@/components/orb/Orb";
import type { Theme } from "@/hooks/use-theme";
import type { Meeting, Project } from "@/types";
import { voiceFull } from "@/lib/api";
import { useVoiceRecorder } from "@/lib/voice";

type VoiceState = "idle" | "listening" | "thinking" | "speaking";
type Mode = "voice" | "chat";

interface Message {
  role: "user" | "assistant";
  text: string;
  streaming?: boolean;
}

interface SummitScreenProps {
  theme: Theme;
  onToggleTheme: () => void;
  onSearch: () => void;
  onNavigate: (route: string) => void;
  onTab: (tab: string) => void;
  projects: Project[];
  meetings: Meeting[];
  loading: boolean;
}

const CANNED_EXCHANGES: Record<string, string> = {
  "what did we decide about pricing":
    "Three decisions came out of the Acme kickoff. The team adopted a flat $99 per seat per month pricing model, settled on a 14-day free trial with no credit card, and pushed the beta launch to August 15.",
  "who owns the sso escalation":
    "Sara is escalating it through the vendor's VP this week. Two enterprise deals depend on resolution within the next few days — flagged as urgent.",
  "when is the gdpr one-pager due":
    "Dex is drafting it. Targeting end of day tomorrow, May 15th. Three customers are waiting on it.",
};

function getErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  return "Voice request failed";
}

export function SummitScreen({
  theme,
  onToggleTheme,
  onSearch,
  onNavigate,
  onTab,
  projects,
  meetings,
}: SummitScreenProps) {
  const [state, setState] = useState<VoiceState>("idle");
  const [mode, setMode] = useState<Mode>("voice");
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const { recording, start, stop } = useVoiceRecorder();

  const activeProjectId = projects[0]?.id;

  const totalMeetings = meetings.length;
  const totalProjects = projects.length;

  const stats = useMemo(
    () => [
      { n: totalProjects, l: "Projects" },
      { n: totalMeetings, l: "Meetings" },
      { n: 0, l: "Decisions" },
      { n: 0, l: "Action Items" },
    ],
    [totalProjects, totalMeetings],
  );

  const submitMessage = useCallback((text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;

    setMessages((prev) => [...prev, { role: "user", text: trimmed }]);
    setInput("");
    setState("thinking");

    window.setTimeout(() => {
      setState("speaking");
      const lower = trimmed.toLowerCase();
      const matchedKey = Object.keys(CANNED_EXCHANGES).find((k) => {
        const head = k.split(" ")[0] ?? k;
        return lower.includes(head);
      });
      const matchedReply = matchedKey ? CANNED_EXCHANGES[matchedKey] : undefined;
      const reply =
        matchedReply ??
        "Let me check the meeting transcripts for that. Based on recent meetings, the team has been focused on pricing, the Q3 timeline, and the SSO vendor blocker.";

      let i = 0;
      const stream = window.setInterval(() => {
        i += 3 + Math.random() * 4;
        setMessages((prev) => {
          const last = prev[prev.length - 1];
          if (last && last.role === "assistant" && last.streaming) {
            return [
              ...prev.slice(0, -1),
              { ...last, text: reply.slice(0, Math.min(i, reply.length)) },
            ];
          }
          return [
            ...prev,
            { role: "assistant", text: reply.slice(0, i), streaming: true },
          ];
        });

        if (i >= reply.length) {
          window.clearInterval(stream);
          setMessages((prev) => {
            const last = prev[prev.length - 1];
            if (!last) return prev;
            return [
              ...prev.slice(0, -1),
              { ...last, text: reply, streaming: false },
            ];
          });
          setState("idle");
        }
      }, 60);
    }, 700);
  }, []);

  // Auto-scroll the transcript as new tokens stream in.
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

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

  const playWavFromBase64 = useCallback(
    (b64: string) => {
      cleanupAudio();
      const binary = atob(b64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) {
        bytes[i] = binary.charCodeAt(i);
      }
      const blob = new Blob([bytes], { type: "audio/wav" });
      const objectUrl = URL.createObjectURL(blob);
      audioUrlRef.current = objectUrl;
      const audio = new Audio(objectUrl);
      audioRef.current = audio;
      const finish = () => {
        setState("idle");
        cleanupAudio();
      };
      audio.onended = finish;
      audio.onerror = finish;
      setState("speaking");
      void audio.play().catch(finish);
    },
    [cleanupAudio],
  );

  const runVoicePipeline = useCallback(
    async (pid: string, blob: Blob) => {
      setState("thinking");
      try {
        const res = await voiceFull(pid, blob);
        if (res.transcription) {
          setMessages((prev) => [...prev, { role: "user", text: res.transcription }]);
        }
        if (res.answer) {
          setMessages((prev) => [...prev, { role: "assistant", text: res.answer }]);
        }
        if (res.audio_base64) {
          playWavFromBase64(res.audio_base64);
        } else {
          setState("idle");
        }
      } catch (err: unknown) {
        setMessages((prev) => [
          ...prev,
          { role: "assistant", text: `Voice error: ${getErrorMessage(err)}` },
        ]);
        setState("idle");
      }
    },
    [playWavFromBase64],
  );

  const handleMicTap = useCallback(async () => {
    if (!activeProjectId) {
      // Fall back to canned text demo when no project context exists.
      submitMessage("what did we decide about pricing");
      return;
    }
    if (state === "thinking" || state === "speaking") return;
    if (recording) {
      try {
        const blob = await stop();
        setState("idle");
        await runVoicePipeline(activeProjectId, blob);
      } catch (err: unknown) {
        setMessages((prev) => [
          ...prev,
          { role: "assistant", text: `Voice error: ${getErrorMessage(err)}` },
        ]);
        setState("idle");
      }
      return;
    }
    try {
      await start();
      setState("listening");
    } catch (err: unknown) {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", text: `Mic error: ${getErrorMessage(err)}` },
      ]);
      setState("idle");
    }
  }, [activeProjectId, recording, runVoicePipeline, start, state, stop, submitMessage]);

  const active = messages.length > 0;
  const orbActive =
    state === "speaking" || state === "listening" || state === "thinking" || recording;

  return (
    <div className="screen" data-screen-label="03 Summit">
      <Topbar
        left={
          <>
            <BackButton onClick={() => onNavigate("home")} />
            <Brand onClick={() => onNavigate("home")} />
            <Crumb>Summit</Crumb>
          </>
        }
        center={<NavPill active="Summit" onChange={onTab} />}
        theme={theme}
        onToggleTheme={onToggleTheme}
        onSearch={onSearch}
      />

      <div className="summit-mode-toggle">
        <button
          type="button"
          className={mode === "voice" ? "active" : ""}
          aria-label="Voice mode"
          onClick={() => setMode("voice")}
        >
          <Mic size={14} />
        </button>
        <button
          type="button"
          className={mode === "chat" ? "active" : ""}
          aria-label="Chat mode"
          onClick={() => setMode("chat")}
        >
          <Sparkle size={14} />
        </button>
      </div>

      <div className="summit-voice" data-active={active}>
        {active ? (
          <div className="transcript" ref={scrollRef}>
            {messages.map((m, i) => (
              <div key={i} className={`msg ${m.role}`}>
                {m.text}
              </div>
            ))}
          </div>
        ) : null}
        <div className="orb-shelf">
          <div className="wrap">
            <Orb size={520} active={orbActive} />
            {!active ? (
              <div className="summit-stats" style={{ marginTop: 32 }}>
                {stats.map((stat) => (
                  <div className="stat" key={stat.l}>
                    <div className="n">{stat.n}</div>
                    <div className="l">{stat.l}</div>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      </div>

      <div className="chat-bar">
        <div className="chat-wrap">
          <span className="chat-lead">
            <Search size={14} />
          </span>
          <input
            className="chat-input-bare"
            placeholder="Ask Summit anything…"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") submitMessage(input);
            }}
          />
          <button
            type="button"
            className="btn-icon"
            aria-label={
              recording
                ? "Stop recording"
                : state === "speaking"
                  ? "Speaking…"
                  : state === "thinking"
                    ? "Processing…"
                    : "Tap to speak"
            }
            aria-pressed={recording}
            onClick={handleMicTap}
            disabled={state === "thinking" || state === "speaking"}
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
            className="btn-icon btn-send"
            aria-label="Send"
            type="button"
            onClick={() => submitMessage(input)}
          >
            <Send size={13} />
          </button>
        </div>
      </div>
    </div>
  );
}
