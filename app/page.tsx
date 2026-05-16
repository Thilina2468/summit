"use client";

/**
 * Full Claude Design prototype served as the main app.
 * This loads the complete 11-file prototype (styles.css, orb.css, icons.jsx,
 * shared.jsx, data.jsx, orb.jsx, search.jsx, modals.jsx, screens.jsx, app.jsx)
 * exactly as designed — dark/light theme, all 6 screens, modals, search, recording.
 *
 * The prototype handles its own routing internally.
 * Backend API calls will be wired progressively.
 */
export default function SummitApp() {
  return (
    <iframe
      src="/prototype/Summit.html"
      style={{
        position: "fixed",
        inset: 0,
        width: "100%",
        height: "100%",
        border: "none",
        background: "#0a0a0b",
      }}
      title="Summit"
      allow="microphone; camera"
    />
  );
}
