"use client";

import { useState } from "react";
import Link from "next/link";

interface Project {
  id: string;
  title: string;
  count: number;
  desc: string;
  tag: string;
  last: string;
}

interface Meeting {
  id: string;
  title: string;
  short: string;
  dur: string;
}

export function HomeClient({ projects, meetings }: { projects: Project[]; meetings: Meeting[] }) {
  const [filter, setFilter] = useState("All");

  const filtered =
    filter === "All"
      ? projects
      : projects.filter((p) => p.tag.toLowerCase() === filter.toLowerCase().replace(" ", "-"));

  return (
    <div style={{ minHeight: "100vh", background: "#fff" }}>
      {/* ═══ Header — 118px ═══ */}
      <header
        style={{
          height: 118,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "0 87px 0 82px",
        }}
      >
        <span
          style={{
            font: "700 36px/1 'Inter', sans-serif",
            letterSpacing: "-0.01em",
            color: "#000",
          }}
        >
          Summit
        </span>
        <div style={{ display: "flex", alignItems: "center", gap: 26 }}>
          <button
            aria-label="Notifications"
            style={{
              width: 42,
              height: 42,
              display: "grid",
              placeItems: "center",
              borderRadius: 10,
              border: "none",
              background: "none",
              cursor: "pointer",
              transition: "background 0.15s",
            }}
            onMouseEnter={(e) => (e.currentTarget.style.background = "rgba(0,0,0,0.05)")}
            onMouseLeave={(e) => (e.currentTarget.style.background = "none")}
          >
            <svg width={32} height={32} viewBox="0 0 24 24" fill="#000">
              <path d="M12 2a7 7 0 0 0-7 7v3.586l-1.707 1.707A1 1 0 0 0 4 16h16a1 1 0 0 0 .707-1.707L19 12.586V9a7 7 0 0 0-7-7zm0 20a3 3 0 0 0 2.995-2.824L15 19H9a3 3 0 0 0 3 3z" />
            </svg>
          </button>
          <div
            style={{
              width: 51,
              height: 51,
              borderRadius: "50%",
              background: "#CACACA",
              display: "grid",
              placeItems: "center",
              font: "600 18px/1 'Inter', sans-serif",
              color: "rgba(0,0,0,0.55)",
            }}
          >
            JS
          </div>
        </div>
      </header>

      {/* ═══ Filter Row ═══ */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "0 82px",
          marginTop: 26,
        }}
      >
        {/* Filter pills */}
        <div style={{ display: "flex", gap: 4 }}>
          {(["All", "Saas", "Media", "Web Service"] as const).map((p) => (
            <button
              key={p}
              onClick={() => setFilter(p)}
              style={{
                height: 51,
                borderRadius: 15,
                border: "2px solid #000",
                padding: "0 18px",
                font: "500 22px/1 'Inter', sans-serif",
                display: "grid",
                placeItems: "center",
                background: filter === p ? "#CACACA" : "transparent",
                color: "#000",
                cursor: "pointer",
                transition: "background 0.15s",
              }}
            >
              {p}
            </button>
          ))}
        </div>

        {/* Create Project */}
        <button
          style={{
            height: 51,
            padding: "0 22px",
            borderRadius: 15,
            background: "#CACACA",
            display: "flex",
            alignItems: "center",
            gap: 8,
            font: "500 22px/1 'Inter', sans-serif",
            color: "#000",
            border: "none",
            cursor: "pointer",
            transition: "filter 0.15s",
          }}
          onMouseEnter={(e) => (e.currentTarget.style.filter = "brightness(0.95)")}
          onMouseLeave={(e) => (e.currentTarget.style.filter = "none")}
        >
          Create Project
          <svg width={22} height={22} viewBox="0 0 24 24" fill="none">
            <path d="M12 5v14M5 12h14" stroke="#000" strokeWidth="2.4" strokeLinecap="round" />
          </svg>
        </button>
      </div>

      {/* ═══ Project Cards Grid ═══ */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(4, 318px)",
          gap: 17,
          padding: "0 82px",
          marginTop: 26,
        }}
      >
        {filtered.map((p) => (
          <Link
            key={p.id}
            href="/dashboard"
            style={{
              height: 233,
              borderRadius: 15,
              background: "#CACACA",
              padding: "22px 24px 20px",
              display: "flex",
              flexDirection: "column",
              textDecoration: "none",
              color: "#000",
              transition: "filter 0.18s, transform 0.12s",
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.filter = "brightness(0.97)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.filter = "none";
            }}
          >
            <span style={{ font: "600 22px/1.1 'Inter', sans-serif", color: "#000" }}>
              {p.title}
            </span>
            <span
              style={{
                font: "400 14px/1 'Inter', sans-serif",
                color: "rgba(0,0,0,0.5)",
                marginTop: 6,
              }}
            >
              {p.count} meeting{p.count !== 1 ? "s" : ""}
            </span>
            <span
              style={{
                font: "400 13px/1.45 'Inter', sans-serif",
                color: "rgba(0,0,0,0.4)",
                marginTop: 14,
                display: "-webkit-box",
                WebkitLineClamp: 3,
                WebkitBoxOrient: "vertical",
                overflow: "hidden",
              }}
            >
              {p.desc}
            </span>
            <div
              style={{
                marginTop: "auto",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <span
                style={{
                  font: "500 12px/1 'Inter', sans-serif",
                  padding: "6px 10px",
                  borderRadius: 999,
                  border: "1px solid rgba(0,0,0,0.2)",
                  color: "#000",
                }}
              >
                {p.tag}
              </span>
              {p.last && (
                <span style={{ font: "400 12px/1 'Inter', sans-serif", color: "rgba(0,0,0,0.4)" }}>
                  Last: {p.last}
                </span>
              )}
            </div>
          </Link>
        ))}

        {/* Empty placeholder cards */}
        {Array.from({ length: Math.max(0, 4 - filtered.length) }).map((_, i) => (
          <div
            key={`empty-${i}`}
            style={{
              height: 233,
              borderRadius: 15,
              background: "#CACACA",
              display: "grid",
              placeItems: "center",
              cursor: "pointer",
            }}
          >
            <span style={{ font: "300 56px/1 'Inter', sans-serif", color: "rgba(0,0,0,0.18)" }}>
              +
            </span>
          </div>
        ))}
      </div>

      {/* ═══ Recent Meetings ═══ */}
      <div style={{ padding: "0 82px", marginTop: 36 }}>
        <h2 style={{ font: "500 24px/1 'Inter', sans-serif", margin: "0 0 14px", color: "#000" }}>
          Recent meetings
        </h2>
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {meetings.map((m) => (
            <Link
              key={m.id}
              href={`/meetings/${m.id}`}
              style={{
                height: 64,
                borderRadius: 12,
                border: "1px solid rgba(0,0,0,0.1)",
                display: "flex",
                alignItems: "center",
                padding: "0 22px",
                textDecoration: "none",
                color: "#000",
                transition: "background 0.15s",
              }}
              onMouseEnter={(e) => (e.currentTarget.style.background = "rgba(0,0,0,0.02)")}
              onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
            >
              <span
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: "50%",
                  background: "#000",
                  marginRight: 14,
                  flexShrink: 0,
                }}
              />
              <span style={{ font: "500 16px/1 'Inter', sans-serif", color: "#000" }}>
                {m.title}
              </span>
              <span
                style={{
                  marginLeft: "auto",
                  display: "flex",
                  gap: 14,
                  font: "400 14px/1 'Inter', sans-serif",
                  color: "rgba(0,0,0,0.4)",
                }}
              >
                <span>{m.short}</span>
                <span>·</span>
                <span>{m.dur}</span>
              </span>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
