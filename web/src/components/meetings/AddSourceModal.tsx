import { useEffect } from "react";
import { Chevron, Search, Sparkle } from "@/components/chrome/Icons";

interface AddSourceModalProps {
  open: boolean;
  onClose: () => void;
}

/**
 * AddSourceModal — NotebookLM-style modal for adding sources to a project.
 * Wired UI only — file/web ingestion is not yet implemented on the backend.
 */
export function AddSourceModal({ open, onClose }: AddSourceModalProps) {
  useEffect(() => {
    if (!open) return;
    const handler = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="add-source-modal" onClick={(e) => e.stopPropagation()}>
        <button className="close" onClick={onClose} aria-label="Close">
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        </button>
        <div className="body">
          <h2>
            Add sources to <span className="accent">this meeting</span>
          </h2>

          <div className="web-search-box">
            <div className="top">Search the web for new sources</div>
            <div className="row">
              <button className="web-pill" type="button">
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                >
                  <circle cx="12" cy="12" r="9" />
                  <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
                </svg>
                Web <Chevron size={11} />
              </button>
              <button className="web-pill" type="button">
                <Sparkle size={12} /> Fast Research <Chevron size={11} />
              </button>
              <span className="spacer" />
              <button className="go" type="button" aria-label="Search">
                <Search size={14} />
              </button>
            </div>
          </div>

          <div className="drop-zone">
            <div className="heading">
              <div className="t">or drop your files</div>
              <div className="s">
                pdf, images, docs, audio, <u>and more</u>
              </div>
            </div>
            <div className="options">
              <button className="drop-opt" type="button">
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <path d="m17 8-5-5-5 5M12 3v12" />
                </svg>
                Upload files
              </button>
              <button className="drop-opt" type="button">
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                  <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
                </svg>
                Websites
              </button>
              <button className="drop-opt" type="button">
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinejoin="round"
                >
                  <path d="M12 2 4 16h6L18 2zM10 16l-4 6h12l-2-3M14 16l4 6" />
                </svg>
                Drive
              </button>
              <button className="drop-opt" type="button">
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <rect x="8" y="2" width="8" height="4" rx="1" />
                  <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
                </svg>
                Copied text
              </button>
            </div>
          </div>
        </div>
        <div className="modal-progress">
          <div className="bar">
            <div className="fill" />
          </div>
          <span className="count">1 / 300</span>
        </div>
      </div>
    </div>
  );
}
