// Icons.jsx — inline SVG icons used across screens
const Icons = {
  ArrowBack: ({ size = 28 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <path d="M19 12H5M5 12L12 19M5 12L12 5" stroke="black" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  ),
  Bell: ({ size = 30 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="black">
      <path d="M12 2a7 7 0 0 0-7 7v3.586l-1.707 1.707A1 1 0 0 0 4 16h16a1 1 0 0 0 .707-1.707L19 12.586V9a7 7 0 0 0-7-7zm0 20a3 3 0 0 0 2.995-2.824L15 19H9a3 3 0 0 0 3 3z"/>
    </svg>
  ),
  Send: ({ size = 28 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="black">
      <path d="M3.4 20.4l17.45-7.48a1 1 0 0 0 0-1.84L3.4 3.6a1 1 0 0 0-1.39 1.13L4 11l9 1-9 1-1.99 6.27a1 1 0 0 0 1.39 1.13z"/>
    </svg>
  ),
  Voice: ({ size = 28 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="black">
      <rect x="3" y="10" width="2" height="4" rx="1"/>
      <rect x="7" y="7" width="2" height="10" rx="1"/>
      <rect x="11" y="4" width="2" height="16" rx="1"/>
      <rect x="15" y="7" width="2" height="10" rx="1"/>
      <rect x="19" y="10" width="2" height="4" rx="1"/>
    </svg>
  ),
  Plus: ({ size = 22 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <path d="M12 5v14M5 12h14" stroke="black" strokeWidth="2.4" strokeLinecap="round"/>
    </svg>
  ),
  Chevron: ({ size = 16, dir = 'down' }) => {
    const rot = { down: 0, up: 180, left: 90, right: -90 }[dir] || 0;
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={{ transform: `rotate(${rot}deg)` }}>
        <path d="M6 9l6 6 6-6" stroke="black" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
    );
  },
  ChatUp: ({ size = 16 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <path d="M6 15l6-6 6 6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  ),
};

window.Icons = Icons;
