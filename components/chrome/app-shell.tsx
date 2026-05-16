"use client";

import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";

function ArrowBackIcon() {
  return (
    <svg width={32} height={32} viewBox="0 0 24 24" fill="none">
      <path
        d="M19 12H5M5 12L12 19M5 12L12 5"
        stroke="black"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function SendIcon() {
  return (
    <svg width={36} height={36} viewBox="0 0 24 24" fill="black">
      <path d="M3.4 20.4l17.45-7.48a1 1 0 0 0 0-1.84L3.4 3.6a1 1 0 0 0-1.39 1.13L4 11l9 1-9 1-1.99 6.27a1 1 0 0 0 1.39 1.13z" />
    </svg>
  );
}

function VoiceIcon() {
  return (
    <svg width={36} height={36} viewBox="0 0 24 24" fill="black">
      <rect x="3" y="10" width="2" height="4" rx="1" />
      <rect x="7" y="7" width="2" height="10" rx="1" />
      <rect x="11" y="4" width="2" height="16" rx="1" />
      <rect x="15" y="7" width="2" height="10" rx="1" />
      <rect x="19" y="10" width="2" height="4" rx="1" />
    </svg>
  );
}

const TABS = [
  { label: "Dashboard", href: "/dashboard" },
  { label: "Summit", href: "/summit" },
  { label: "Meetings", href: "/meetings" },
] as const;

export function AppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();

  const activeTab = TABS.find((t) => pathname.startsWith(t.href))?.label ?? "";

  return (
    <div className="page-animate relative flex min-h-screen flex-col bg-white">
      {/* ─── Top bar: back + nav pill ─── */}
      <div className="relative flex h-[118px] items-center px-[63px]">
        {/* Back button */}
        <button className="back-btn" onClick={() => router.push("/")} aria-label="Back">
          <ArrowBackIcon />
        </button>

        {/* Nav pill — centered */}
        <div className="absolute left-1/2 top-[39px] -translate-x-1/2">
          <div className="nav-pill">
            <div className="nav-pill-track">
              {TABS.map((tab) => (
                <Link
                  key={tab.href}
                  href={tab.href}
                  className={`nav-tab ${activeTab === tab.label ? "active" : ""}`}
                >
                  {tab.label}
                </Link>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* ─── Page content ─── */}
      <div className="flex-1">{children}</div>

      {/* ─── Bottom chat bar ─── */}
      <div className="chat-bar">
        <input className="chat-input" placeholder="Ask Summit anything…" />
        <button className="chat-btn" aria-label="Send">
          <SendIcon />
        </button>
        <button className="chat-btn" aria-label="Voice">
          <VoiceIcon />
        </button>
      </div>
    </div>
  );
}
