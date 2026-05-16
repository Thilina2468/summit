interface NavPillProps {
  active: string;
  onChange: (tab: string) => void;
}

const TABS = ["Dashboard", "Summit", "Meetings"] as const;

export function NavPill({ active, onChange }: NavPillProps) {
  return (
    <div className="tabs">
      {TABS.map((tab) => (
        <button
          key={tab}
          className={`tab ${active === tab ? "active" : ""}`}
          onClick={() => onChange(tab)}
        >
          {tab}
        </button>
      ))}
    </div>
  );
}
