import { useState } from "react";
import { useApi } from "@/hooks/use-api";
import { getMeetingDetail, chatStream } from "@/lib/api";
import { Topbar, Brand, Crumb } from "@/components/chrome/Topbar";
import { ChatBar } from "@/components/chrome/ChatBar";
import { ArrowBack, Chevron, Send } from "@/components/chrome/Icons";
import type { Theme } from "@/hooks/use-theme";

interface Props {
  meetingId: string;
  theme: Theme;
  onToggleTheme: () => void;
  searchQuery?: string;
  onSearchQueryChange?: (q: string) => void;
  onNavigate: (route: string) => void;
}

export function MeetingDetail({
  meetingId,
  theme,
  onToggleTheme,
  searchQuery,
  onSearchQueryChange,
  onNavigate,
}: Props) {
  const { data, status } = useApi(() => getMeetingDetail(meetingId));
  const [chatOpen, setChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState("");
  const [chatMessages, setChatMessages] = useState<{ role: string; content: string }[]>([]);
  const [streaming, setStreaming] = useState(false);

  const handleChat = async () => {
    if (!chatInput.trim() || streaming || !data) return;
    const msg = chatInput.trim();
    setChatInput("");
    setChatMessages((prev) => [...prev, { role: "user", content: msg }]);
    setStreaming(true);

    let response = "";
    setChatMessages((prev) => [...prev, { role: "assistant", content: "" }]);

    try {
      for await (const chunk of chatStream(data.meeting.project_id, msg)) {
        response += chunk;
        setChatMessages((prev) => {
          const copy = [...prev];
          copy[copy.length - 1] = { role: "assistant", content: response };
          return copy;
        });
      }
    } catch {
      // error
    }
    setStreaming(false);
  };

  const meeting = data?.meeting;
  const segments = data?.segments ?? [];
  const decisions = data?.decisions ?? [];
  const actionItems = data?.action_items ?? [];
  const highlights = data?.highlights ?? [];

  const fmtMs = (ms: number) => {
    const s = Math.floor(ms / 1000);
    return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  };

  return (
    <div className="screen">
      <Topbar
        left={
          <>
            <button className="btn-icon" onClick={() => onNavigate("meetings")}>
              <ArrowBack size={15} />
            </button>
            <Brand onClick={() => onNavigate("home")} />
            <Crumb onClick={() => onNavigate("meetings")}>Meetings</Crumb>
            <Crumb>{meeting?.title ?? "Meeting"}</Crumb>
          </>
        }
        theme={theme}
        onToggleTheme={onToggleTheme}
        searchQuery={searchQuery}
        onSearchQueryChange={onSearchQueryChange}
      />
      <div className="page">
        <div className="page-inner" style={{ padding: "12px 16px", height: "100%" }}>
          {status === "loading" ? (
            <div className="loading">Loading meeting…</div>
          ) : (
            <div className="md-page">
              {/* Sources panel */}
              <div className="md-panel">
                <div className="md-panel-hd">
                  <h3>SOURCES</h3>
                  <span className="md-panel-meta">{segments.length} segments</span>
                </div>
                <div className="md-panel-scroll">
                  {segments.map((s) => (
                    <div key={s.id} className="seg-card">
                      <div className="seg-hdr">
                        <span
                          className={`spk-dot spk-${s.speaker.toLowerCase().replace(/\s+/g, "")}`}
                        />
                        <span className="seg-spk">{s.speaker}</span>
                        <span className="seg-ts">{fmtMs(s.start_ms)}</span>
                      </div>
                      <div className="seg-text">{s.text}</div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Summary panel */}
              <div className="md-panel">
                <div className="md-panel-hd">
                  <h3>SUMMARY</h3>
                </div>
                <div className="md-panel-scroll">
                  {highlights.length > 0 && (
                    <>
                      <div className="section-label">HIGHLIGHTS</div>
                      {highlights.map((h) => (
                        <div key={h.id} className="hl-card">
                          <span className="hl-dot" />
                          <div>
                            <div className="hl-title">{h.label}</div>
                            {h.rationale && <div className="hl-desc">{h.rationale}</div>}
                            <div className="hl-ts">
                              {fmtMs(h.start_ms)}–{fmtMs(h.end_ms)}
                            </div>
                          </div>
                        </div>
                      ))}
                    </>
                  )}
                  {decisions.length > 0 && (
                    <>
                      <div className="section-label">DECISIONS</div>
                      {decisions.map((d) => (
                        <div key={d.id} className="dec-card">
                          <div className="dec-title">{d.statement}</div>
                          {d.rationale && <div className="dec-desc">{d.rationale}</div>}
                        </div>
                      ))}
                    </>
                  )}
                  {actionItems.length > 0 && (
                    <>
                      <div className="section-label">ACTION ITEMS</div>
                      {actionItems.map((a) => (
                        <div key={a.id} className="act-card">
                          <div className={`act-check ${a.status === "done" ? "checked" : ""}`} />
                          <div>
                            <div className="act-title">{a.title}</div>
                            <div className="act-meta">
                              {a.owner_speaker && <span>{a.owner_speaker}</span>}
                              {a.due_date && <span>Due: {a.due_date}</span>}
                              <span className={`prio ${a.priority}`}>{a.priority}</span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </>
                  )}
                </div>
              </div>

              {/* Documents panel */}
              <div className="md-panel">
                <div className="md-panel-hd">
                  <h3>DOCUMENTS</h3>
                </div>
                <div className="md-panel-scroll">
                  <div className="doc-placeholder">
                    Documents generated by AI will appear here after processing.
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Chat overlay */}
      {chatOpen && (
        <div className="chat-overlay">
          <button className="chat-overlay-close" onClick={() => setChatOpen(false)}>
            <Chevron size={14} dir="down" />
          </button>
          <div className="chat-messages">
            {chatMessages.length === 0 && (
              <div className="chat-empty">Ask anything about this meeting…</div>
            )}
            {chatMessages.map((m, i) => (
              <div key={i} className={`chat-bubble ${m.role}`}>
                {m.content || (streaming && i === chatMessages.length - 1 ? "●" : "")}
              </div>
            ))}
          </div>
          <div className="chat-overlay-input">
            <input
              placeholder="Ask about this meeting…"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void handleChat();
              }}
            />
            <button onClick={() => void handleChat()} disabled={streaming}>
              <Send size={13} />
            </button>
          </div>
        </div>
      )}

      {!chatOpen && (
        <button className="float-chat" onClick={() => setChatOpen(true)}>
          Chat <Chevron size={12} dir="up" />
        </button>
      )}

      <ChatBar
        placeholder={`Ask about ${meeting?.title ?? "this meeting"}…`}
        onSend={(msg) => {
          setChatOpen(true);
          setChatInput(msg);
        }}
      />
    </div>
  );
}
