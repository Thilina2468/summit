'use client';

import { useState } from 'react';
import Link from 'next/link';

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

export function HomeClient({
  projects,
  meetings,
}: {
  projects: Project[];
  meetings: Meeting[];
}) {
  const [filter, setFilter] = useState('All');

  const filtered =
    filter === 'All'
      ? projects
      : projects.filter(
          (p) => p.tag.toLowerCase() === filter.toLowerCase().replace(' ', '-'),
        );

  return (
    <div className="page-animate min-h-screen bg-white">
      {/* ─── Header ─── */}
      <div className="home-header">
        <div className="home-brand">Summit</div>
        <div className="home-actions">
          <button className="icon-btn" aria-label="Notifications">
            <BellIcon />
          </button>
          <div className="avatar">JS</div>
        </div>
      </div>

      {/* ─── Filter Row ─── */}
      <div className="filter-row">
        <div className="filter-pills">
          {['All', 'Saas', 'Media', 'Web Service'].map((p) => (
            <button
              key={p}
              className={`pill ${filter === p ? 'active' : ''}`}
              onClick={() => setFilter(p)}
            >
              {p}
            </button>
          ))}
        </div>
        <button className="create-btn">
          Create Project <PlusIcon />
        </button>
      </div>

      {/* ─── Project Grid ─── */}
      <div className="project-grid">
        {filtered.map((p) => (
          <Link key={p.id} href="/dashboard" className="project-card">
            <div className="title">{p.title}</div>
            <div className="sub">
              {p.count} meeting{p.count !== 1 ? 's' : ''}
            </div>
            <div className="desc">{p.desc}</div>
            <div className="row">
              <span className="badge">{p.tag}</span>
              {p.last && <span className="last">Last: {p.last}</span>}
            </div>
          </Link>
        ))}
        {/* Fill to 4 columns */}
        {Array.from({ length: Math.max(0, 4 - filtered.length) }).map((_, i) => (
          <button key={`e-${i}`} className="project-card empty" aria-label="New project" />
        ))}
      </div>

      {/* ─── Recent Meetings ─── */}
      <div className="recent">
        <h2>Recent meetings</h2>
        <div className="recent-list">
          {meetings.map((m) => (
            <Link key={m.id} href={`/meetings/${m.id}`} className="recent-row">
              <span className="dot" />
              <span className="r-title">{m.title}</span>
              <span className="meta">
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

/* ─── Inline SVG Icons (matching prototype) ─── */
function BellIcon() {
  return (
    <svg width={32} height={32} viewBox="0 0 24 24" fill="black">
      <path d="M12 2a7 7 0 0 0-7 7v3.586l-1.707 1.707A1 1 0 0 0 4 16h16a1 1 0 0 0 .707-1.707L19 12.586V9a7 7 0 0 0-7-7zm0 20a3 3 0 0 0 2.995-2.824L15 19H9a3 3 0 0 0 3 3z" />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg width={22} height={22} viewBox="0 0 24 24" fill="none">
      <path d="M12 5v14M5 12h14" stroke="black" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}
