// shared.jsx — shared chrome components (back button, nav pill, chat bar)

const BackButton = ({ onClick }) => (
  <button className="back-btn" onClick={onClick} aria-label="Back">
    <Icons.ArrowBack size={32} />
  </button>
);

const NavPill = ({ active, onChange }) => (
  <div className="nav-pill">
    <div className="nav-pill-track">
      {['Dashboard', 'Summit', 'Meetings'].map(tab => (
        <button
          key={tab}
          className={`nav-tab ${active === tab ? 'active' : ''}`}
          onClick={() => onChange(tab)}
        >
          {tab}
        </button>
      ))}
    </div>
  </div>
);

const ChatBar = ({ placeholder = 'Ask Summit anything…' }) => (
  <div className="chat-bar">
    <input className="chat-input" placeholder={placeholder} />
    <button className="chat-btn" aria-label="Send"><Icons.Send size={36} /></button>
    <button className="chat-btn" aria-label="Voice"><Icons.Voice size={36} /></button>
  </div>
);

window.BackButton = BackButton;
window.NavPill = NavPill;
window.ChatBar = ChatBar;
