import { Bell, Search, Sun, Moon, SummitMark, ChevSlash, ArrowBack } from "./Icons";
import type { Theme } from "@/hooks/use-theme";

interface TopbarProps {
  left: React.ReactNode;
  center?: React.ReactNode;
  right?: React.ReactNode;
  theme: Theme;
  onToggleTheme: () => void;
  onSearch: () => void;
  onNotifications?: () => void;
}

export function Topbar({
  left,
  center,
  right,
  theme,
  onToggleTheme,
  onSearch,
  onNotifications,
}: TopbarProps) {
  return (
    <header className="topbar">
      <div className="left">{left}</div>
      {center ? <div className="center">{center}</div> : null}
      <div className="right">
        {right}
        <button className="btn-icon" onClick={onSearch} aria-label="Search">
          <Search size={14} />
        </button>
        <button
          className="btn-icon"
          onClick={onNotifications}
          aria-label="Notifications"
          style={{ position: "relative" }}
        >
          <Bell size={14} />
          <span className="notif-dot" />
        </button>
        <button className="btn-icon" onClick={onToggleTheme} aria-label="Toggle theme">
          {theme === "dark" ? <Sun size={15} /> : <Moon size={15} />}
        </button>
        <div className="topbar-sep" />
        <button className="avatar-btn">
          <div className="avatar">JS</div>
        </button>
      </div>
    </header>
  );
}

export function Brand({ onClick }: { onClick?: () => void }) {
  return (
    <button className="brand" onClick={onClick}>
      <span className="brand-mark">
        <SummitMark size={12} />
      </span>
      Summit
    </button>
  );
}

export function Crumb({ children, onClick }: { children: React.ReactNode; onClick?: () => void }) {
  return (
    <>
      <span className="crumb-sep">
        <ChevSlash size={12} />
      </span>
      <button className="crumb" onClick={onClick}>
        {children}
      </button>
    </>
  );
}

export function BackButton({ onClick }: { onClick?: () => void }) {
  return (
    <button className="btn-icon" onClick={onClick} aria-label="Back">
      <ArrowBack size={15} />
    </button>
  );
}
