// shared.jsx — chrome (topbar, nav pill, chat bar, theme toggle, ui primitives)

const Topbar = ({ left, center, right }) => (
  <div className="topbar">
    <div className="left">{left}</div>
    {center && <div className="center">{center}</div>}
    <div className="right">{right}</div>
  </div>
);

const Brand = ({ onClick }) => (
  <button className="brand" onClick={onClick}>
    <span className="brand-mark">
      <Icons.SummitMark size={12} />
    </span>
    Summit
  </button>
);

const Crumb = ({ children, onClick }) => (
  <>
    <span className="crumb-sep">
      <Icons.ChevSlash size={12} />
    </span>
    <button className="crumb" onClick={onClick}>
      {children}
    </button>
  </>
);

const BackButton = ({ onClick }) => (
  <button className="btn btn-ghost btn-icon" onClick={onClick} aria-label="Back">
    <Icons.ArrowBack size={15} />
  </button>
);

const NavPill = ({ active, onChange }) => (
  <div className="tabs">
    {["Dashboard", "Summit", "Meetings"].map((tab) => (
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

const ThemeToggle = ({ theme, onChange }) => (
  <button
    className="btn btn-ghost btn-icon"
    onClick={() => onChange(theme === "dark" ? "light" : "dark")}
    aria-label="Toggle theme"
    title={theme === "dark" ? "Switch to light" : "Switch to dark"}
  >
    {theme === "dark" ? <Icons.Sun size={15} /> : <Icons.Moon size={15} />}
  </button>
);

const ChatBar = ({ placeholder = "Ask Summit anything…" }) => (
  <div className="chat-bar">
    <div className="chat-wrap">
      <span className="chat-lead">
        <Icons.Search size={14} />
      </span>
      <input className="chat-input-bare" placeholder={placeholder} />
      <button className="btn btn-ghost btn-icon" aria-label="Voice">
        <Icons.Mic size={14} />
      </button>
      <button className="btn btn-default btn-icon" aria-label="Send">
        <Icons.Send size={13} />
      </button>
    </div>
  </div>
);

Object.assign(window, { Topbar, Brand, BackButton, Crumb, NavPill, ChatBar, ThemeToggle });
