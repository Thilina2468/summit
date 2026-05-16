"use client";

import { useState } from "react";

interface Props {
  title: string;
  segments: Array<{ spk: string; ts: string; txt: string }>;
  highlights: Array<{ t: string; d: string; ts: string }>;
  decisions: Array<{ t: string; d: string }>;
  actions: Array<{ t: string; who: string; due: string; prio: string }>;
  docs: Array<{ name: string; badge: string; body: string }>;
}

function ChevronDown({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <path
        d="M6 9l6 6 6-6"
        stroke="black"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ChatUpIcon() {
  return (
    <svg width={14} height={14} viewBox="0 0 24 24" fill="none">
      <path
        d="M6 15l6-6 6 6"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function MeetingDetailView({
  title,
  segments,
  highlights,
  decisions,
  actions,
  docs,
}: Props) {
  const [chatOpen, setChatOpen] = useState(false);
  const [checked, setChecked] = useState<Record<number, boolean>>({});
  const [openDoc, setOpenDoc] = useState<Record<number, boolean>>({ 0: true });
  const toggle = (i: number) => setChecked((c) => ({ ...c, [i]: !c[i] }));

  return (
    <div className="page-animate relative">
      <div className="md-title">{title}</div>

      <div className="md-cols">
        {/* ─── Sources ─── */}
        <div className="md-panel">
          <h3>Sources</h3>
          <div className="scroll">
            {segments.map((s, i) => (
              <div key={i} className="seg">
                <div className="seg-hdr">
                  <span className="spk">{s.spk}</span>
                  <span className="ts">{s.ts}</span>
                </div>
                <div className="txt">{s.txt}</div>
              </div>
            ))}
          </div>
        </div>

        {/* ─── Summary ─── */}
        <div className="md-panel">
          <h3>Summary</h3>
          <div className="scroll">
            <div className="section-hdr">Highlights</div>
            {highlights.map((h, i) => (
              <div key={i} className="hl-card">
                <div className="top">
                  <span className="hl-dot" />
                  <span className="hl-title">{h.t}</span>
                  <span className="hl-ts">{h.ts}</span>
                </div>
                <div className="hl-desc">{h.d}</div>
              </div>
            ))}

            <div className="section-hdr">Decisions</div>
            {decisions.map((d, i) => (
              <div key={i} className="dec-card">
                <div className="dec-title">{d.t}</div>
                <div className="dec-desc">{d.d}</div>
              </div>
            ))}

            <div className="section-hdr">Action Items</div>
            {actions.map((a, i) => (
              <button
                key={i}
                className="act-row"
                onClick={() => toggle(i)}
                style={{ width: "100%" }}
              >
                <span className={`checkbox ${checked[i] ? "checked" : ""}`} />
                <span className="body">
                  <span
                    className="act-title"
                    style={{
                      textDecoration: checked[i] ? "line-through" : "none",
                      opacity: checked[i] ? 0.5 : 1,
                    }}
                  >
                    {a.t}
                  </span>
                  <span className="act-meta">
                    <span>{a.who}</span>
                    <span>·</span>
                    <span>Due: {a.due}</span>
                    <span className={`prio ${a.prio}`}>{a.prio}</span>
                  </span>
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* ─── Documents ─── */}
        <div className="md-panel">
          <h3>Documents</h3>
          <div className="scroll">
            {docs.map((doc, i) => (
              <div
                key={i}
                className={`doc-card ${openDoc[i] ? "open" : ""}`}
                style={{ marginBottom: 10 }}
              >
                <div className="doc-head" onClick={() => setOpenDoc((d) => ({ ...d, [i]: !d[i] }))}>
                  <span className="doc-name">{doc.name}</span>
                  <span className="badge-mini">{doc.badge}</span>
                  <span
                    style={{
                      transition: "transform 0.2s",
                      transform: openDoc[i] ? "rotate(180deg)" : "rotate(0deg)",
                    }}
                  >
                    <ChevronDown />
                  </span>
                </div>
                {openDoc[i] && (
                  <div
                    style={{
                      paddingTop: 10,
                      marginTop: 10,
                      borderTop: "1px solid rgba(0,0,0,0.08)",
                      font: "400 12px/1.5 Inter",
                      color: "rgba(0,0,0,0.6)",
                    }}
                  >
                    {doc.body}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ─── Float chat button ─── */}
      {!chatOpen && (
        <button className="float-chat" onClick={() => setChatOpen(true)}>
          Chat <ChatUpIcon />
        </button>
      )}

      {/* ─── Chat overlay ─── */}
      {chatOpen && (
        <div className="chat-overlay">
          <button
            className="collapse-btn"
            onClick={() => setChatOpen(false)}
            aria-label="Close chat"
          >
            <ChevronDown />
          </button>
          <div className="bubble left" style={{ width: 299 }}>
            What did we decide about pricing?
          </div>
          <div className="bubble left" style={{ width: 453 }}>
            And when does the trial start?
          </div>
          <div className="bubble right" style={{ width: 299 }}>
            Flat $99 per seat per month.
          </div>
          <div className="bubble right" style={{ width: 453 }}>
            14-day trial, no credit card required.
          </div>
        </div>
      )}
    </div>
  );
}
