import { Search, Sun, Moon, SummitMark } from "./Icons";
import { Input } from "@/components/ui/Input";
import type { Theme } from "@/hooks/use-theme";

interface TopbarProps {
  left: React.ReactNode;
  right?: React.ReactNode;
  theme: Theme;
  onToggleTheme: () => void;
  searchQuery?: string;
  onSearchQueryChange?: (q: string) => void;
}

export function Topbar({
  left,
  right,
  theme,
  onToggleTheme,
  searchQuery = "",
  onSearchQueryChange,
}: TopbarProps) {
  return (
    <header className="topbar">
      <div className="topbar-left">{left}</div>
      <div className="topbar-right">
        {right}
        <div className="topbar-search">
          <span className="icon">
            <Search size={13} />
          </span>
          <Input
            type="search"
            placeholder="Search"
            value={searchQuery}
            onChange={(e) => onSearchQueryChange?.(e.target.value)}
            aria-label="Search"
          />
        </div>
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
      <span className="crumb-sep">/</span>
      <button className="crumb" onClick={onClick}>
        {children}
      </button>
    </>
  );
}
