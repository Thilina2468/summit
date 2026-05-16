'use client';

import { useState } from 'react';
import { ChevronUp, ChevronDown, Send, Mic } from 'lucide-react';

interface Segment {
  id: string;
  startMs: number;
  endMs: number;
  speaker: string;
  text: string;
}

interface Decision {
  id: string;
  statement: string;
  rationale: string | null;
  citations: string | null;
  confidence: number | null;
}

interface ActionItem {
  id: string;
  title: string;
  ownerSpeaker: string | null;
  dueDate: string | null;
  priority: string;
  status: string;
}

interface Highlight {
  id: string;
  label: string;
  startMs: number;
  endMs: number;
  rationale: string | null;
}

interface FileDoc {
  id: string;
  title: string;
  kind: string;
  content: string;
}

interface MeetingDetailClientProps {
  meeting: {
    id: string;
    title: string | null;
    status: string;
    durationSec: number | null;
    recordedAt: string | null;
  } | null;
  segments: Segment[];
  decisions: Decision[];
  actionItems: ActionItem[];
  highlights: Highlight[];
  files: FileDoc[];
}

export function MeetingDetailClient({
  meeting,
  segments,
  decisions,
  actionItems,
  highlights,
  files,
}: MeetingDetailClientProps) {
  const [chatOpen, setChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [chatMessages, setChatMessages] = useState<Array<{ role: string; content: string }>>([]);

  const title = meeting?.title ?? 'Meeting 01';

  return (
    <div className="relative px-[70px] pb-4">
      {/* Title */}
      <h1 className="mb-6 text-center font-['Inter'] text-[36px] font-semibold text-black">
        {title}
      </h1>

      {/* 3-column layout: Sources 295px | Summary flex | Documents 295px */}
      <div className="flex gap-[19px]">
        {/* ─── Sources (left) ─── */}
        <div className="flex h-[732px] w-[295px] shrink-0 flex-col rounded-[20px] bg-[#d9d9d9] p-5">
          <h2 className="mb-4 text-center font-['Inter'] text-[24px] font-medium text-black">
            Sources
          </h2>
          <div className="flex-1 overflow-y-auto">
            {segments.length > 0 ? (
              <div className="flex flex-col gap-2">
                {segments.map((seg) => (
                  <div key={seg.id} className="rounded-[10px] bg-white/50 p-3">
                    <div className="flex items-center gap-2">
                      <span className="text-[13px] font-semibold text-black">
                        {seg.speaker}
                      </span>
                      <span className="text-[11px] text-black/30">
                        {fmtMs(seg.startMs)}
                      </span>
                    </div>
                    <p className="mt-1 text-[12px] leading-[1.5] text-black/60">
                      {seg.text}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-center text-[13px] text-black/30">
                No transcript yet
              </p>
            )}
          </div>
        </div>

        {/* ─── Summary (center) ─── */}
        <div className="flex h-[732px] flex-1 flex-col rounded-[20px] bg-[#d9d9d9] p-5">
          <h2 className="mb-4 text-center font-['Inter'] text-[24px] font-medium text-black">
            Summary
          </h2>
          <div className="flex-1 overflow-y-auto">
            {/* Highlights */}
            {highlights.length > 0 && (
              <section className="mb-6">
                <h3 className="mb-3 text-[14px] font-semibold uppercase tracking-wide text-black/40">
                  Highlights
                </h3>
                {highlights.map((h) => (
                  <div key={h.id} className="mb-2 rounded-[10px] bg-white/50 p-3">
                    <div className="flex items-center gap-2">
                      <div className="h-2 w-2 rounded-full bg-black" />
                      <span className="text-[14px] font-medium text-black">
                        {h.label}
                      </span>
                    </div>
                    {h.rationale && (
                      <p className="mt-1 pl-4 text-[12px] text-black/40">
                        {h.rationale}
                      </p>
                    )}
                    <p className="mt-1 pl-4 text-[11px] text-black/25">
                      {fmtMs(h.startMs)} – {fmtMs(h.endMs)}
                    </p>
                  </div>
                ))}
              </section>
            )}

            {/* Decisions */}
            {decisions.length > 0 && (
              <section className="mb-6">
                <h3 className="mb-3 text-[14px] font-semibold uppercase tracking-wide text-black/40">
                  Decisions
                </h3>
                {decisions.map((d) => (
                  <div key={d.id} className="mb-2 rounded-[10px] bg-white/50 p-3">
                    <p className="text-[14px] font-medium text-black">
                      {d.statement}
                    </p>
                    {d.rationale && (
                      <p className="mt-1 text-[12px] text-black/40">
                        {d.rationale}
                      </p>
                    )}
                  </div>
                ))}
              </section>
            )}

            {/* Action Items */}
            {actionItems.length > 0 && (
              <section className="mb-6">
                <h3 className="mb-3 text-[14px] font-semibold uppercase tracking-wide text-black/40">
                  Action Items
                </h3>
                {actionItems.map((a) => (
                  <div key={a.id} className="mb-2 flex items-start gap-3 rounded-[10px] bg-white/50 p-3">
                    <div className={`mt-1 h-4 w-4 shrink-0 rounded border-2 border-black ${a.status === 'done' ? 'bg-black' : ''}`} />
                    <div className="flex-1">
                      <p className={`text-[14px] font-medium text-black ${a.status === 'done' ? 'line-through opacity-50' : ''}`}>
                        {a.title}
                      </p>
                      <div className="mt-1 flex items-center gap-3">
                        {a.ownerSpeaker && (
                          <span className="text-[12px] text-black/40">
                            {a.ownerSpeaker}
                          </span>
                        )}
                        {a.dueDate && (
                          <span className="text-[12px] text-black/30">
                            Due: {a.dueDate}
                          </span>
                        )}
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                          a.priority === 'urgent' ? 'bg-black text-white' :
                          a.priority === 'high' ? 'bg-black/20 text-black' :
                          'bg-black/10 text-black/50'
                        }`}>
                          {a.priority}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </section>
            )}

            {decisions.length === 0 && actionItems.length === 0 && highlights.length === 0 && (
              <p className="text-center text-[14px] text-black/30">
                No insights extracted yet
              </p>
            )}
          </div>
        </div>

        {/* ─── Documents (right) ─── */}
        <div className="flex h-[732px] w-[295px] shrink-0 flex-col rounded-[20px] bg-[#d9d9d9] p-5">
          <h2 className="mb-4 text-center font-['Inter'] text-[24px] font-medium text-black">
            Documents
          </h2>
          <div className="flex-1 overflow-y-auto">
            {files.length > 0 ? (
              <div className="flex flex-col gap-2">
                {files.map((f) => (
                  <details key={f.id} className="rounded-[10px] bg-white/50">
                    <summary className="cursor-pointer p-3">
                      <span className="text-[14px] font-medium text-black">
                        {f.title}
                      </span>
                      <span className="ml-2 rounded-full bg-black/10 px-2 py-0.5 text-[10px] font-medium text-black/40">
                        {f.kind}
                      </span>
                    </summary>
                    <div className="border-t border-black/10 px-3 pb-3 pt-2">
                      <pre className="whitespace-pre-wrap text-[11px] leading-[1.6] text-black/60">
                        {f.content.slice(0, 500)}
                        {f.content.length > 500 ? '...' : ''}
                      </pre>
                    </div>
                  </details>
                ))}
              </div>
            ) : (
              <p className="text-center text-[13px] text-black/30">
                No documents yet
              </p>
            )}
          </div>
        </div>
      </div>

      {/* ─── Chat overlay (Screen 6: 12:236) ─── */}
      {chatOpen && (
        <div className="absolute bottom-0 left-1/2 w-[998px] -translate-x-1/2">
          <div className="relative rounded-t-[19px] bg-[#999] p-4">
            <button
              onClick={() => setChatOpen(false)}
              className="absolute right-3 top-3 flex h-[30px] w-[30px] items-center justify-center rounded-[10px] bg-[#d9d9d9]"
              aria-label="Close chat"
            >
              <ChevronDown className="h-5 w-5 text-black" />
            </button>

            {/* Messages */}
            <div className="mb-3 flex min-h-[120px] flex-col gap-2">
              {chatMessages.length === 0 ? (
                <p className="py-8 text-center text-[14px] text-white/50">
                  Ask anything about this meeting...
                </p>
              ) : (
                chatMessages.map((msg, i) => (
                  <div
                    key={i}
                    className={`max-w-[453px] rounded-[11px] bg-[#d9d9d9] px-4 py-2 ${
                      msg.role === 'user' ? 'self-start' : 'self-end'
                    }`}
                  >
                    <p className="text-[14px] text-black">{msg.content}</p>
                  </div>
                ))
              )}
            </div>

            {/* Chat input */}
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && chatInput.trim()) {
                    setChatMessages((prev) => [
                      ...prev,
                      { role: 'user', content: chatInput.trim() },
                      { role: 'assistant', content: 'Based on the meeting, the team decided on flat $99/seat pricing [seg:seg_fixture_003], pushing beta to August 15 [seg:seg_fixture_007], and escalating the SSO vendor blocker [seg:seg_fixture_012].' },
                    ]);
                    setChatInput('');
                  }
                }}
                placeholder="Ask about this meeting..."
                className="flex-1 rounded-[11px] bg-[#d9d9d9] px-4 py-2 text-[14px] text-black outline-none placeholder:text-black/30"
              />
              <button
                className="flex h-[36px] w-[36px] items-center justify-center rounded-[8px] bg-[#d9d9d9]"
                aria-label="Send"
              >
                <Send className="h-4 w-4 text-black" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toggle chat button */}
      {!chatOpen && (
        <button
          onClick={() => setChatOpen(true)}
          className="fixed bottom-[150px] right-8 z-50 flex h-[44px] items-center gap-2 rounded-full bg-black px-5 text-[14px] font-medium text-white shadow-lg transition-opacity hover:opacity-80"
        >
          <ChevronUp className="h-4 w-4" />
          Chat
        </button>
      )}
    </div>
  );
}

function fmtMs(ms: number): string {
  const sec = Math.floor(ms / 1000);
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
