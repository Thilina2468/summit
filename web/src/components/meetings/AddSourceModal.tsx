import { useEffect, useRef, useState } from "react";
import { Chevron, Search, Sparkle } from "@/components/chrome/Icons";
import { addAttachmentUrl, uploadAttachment, type AttachmentCreated } from "@/lib/api";

interface AddSourceModalProps {
  open: boolean;
  meetingId: string | null;
  onClose: () => void;
  onUploaded?: (attachment: AttachmentCreated) => void;
}

type Status =
  | { kind: "idle" }
  | { kind: "uploading"; label: string }
  | { kind: "error"; message: string }
  | { kind: "success"; label: string };

const URL_PATTERN = /^https?:\/\/[^\s/$.?#].[^\s]*$/i;

/**
 * AddSourceModal — wires file upload + URL ingestion to the backend attachments API.
 * Other tiles (Drive, Copied text) are marked "Coming soon" until implemented.
 */
export function AddSourceModal({ open, meetingId, onClose, onUploaded }: AddSourceModalProps) {
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [urlInput, setUrlInput] = useState("");
  const [showUrlForm, setShowUrlForm] = useState(false);
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handler = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [open, onClose]);

  // Reset transient state when modal closes.
  useEffect(() => {
    if (open) return;
    setStatus({ kind: "idle" });
    setUrlInput("");
    setShowUrlForm(false);
    setDragging(false);
  }, [open]);

  if (!open) return null;

  const busy = status.kind === "uploading";

  const errorMessage = (error: unknown): string =>
    error instanceof Error ? error.message : "Unexpected error";

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0 || !meetingId || busy) return;
    const file = files[0];
    if (!file) return;

    setStatus({ kind: "uploading", label: file.name });
    try {
      const created = await uploadAttachment(meetingId, file);
      setStatus({ kind: "success", label: created.title });
      onUploaded?.(created);
      // Close shortly after success so the user sees the confirmation.
      window.setTimeout(() => onClose(), 400);
    } catch (error: unknown) {
      setStatus({ kind: "error", message: errorMessage(error) });
    }
  };

  const handleUrlSubmit = async () => {
    if (!meetingId || busy) return;
    const trimmed = urlInput.trim();
    if (!URL_PATTERN.test(trimmed)) {
      setStatus({ kind: "error", message: "Enter a valid http(s) URL" });
      return;
    }

    setStatus({ kind: "uploading", label: trimmed });
    try {
      const created = await addAttachmentUrl(meetingId, trimmed);
      setStatus({ kind: "success", label: created.title });
      onUploaded?.(created);
      window.setTimeout(() => onClose(), 400);
    } catch (error: unknown) {
      setStatus({ kind: "error", message: errorMessage(error) });
    }
  };

  const openFilePicker = () => {
    if (busy) return;
    fileInputRef.current?.click();
  };

  const onDrop: React.DragEventHandler<HTMLDivElement> = (e) => {
    e.preventDefault();
    setDragging(false);
    if (busy) return;
    void handleFiles(e.dataTransfer.files);
  };

  const onDragOver: React.DragEventHandler<HTMLDivElement> = (e) => {
    e.preventDefault();
    if (!dragging) setDragging(true);
  };

  const onDragLeave: React.DragEventHandler<HTMLDivElement> = () => {
    setDragging(false);
  };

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
            <div className="top">
              {showUrlForm ? "Paste a URL to attach" : "Search the web for new sources"}
            </div>
            {showUrlForm ? (
              <div className="row">
                <input
                  type="url"
                  placeholder="https://example.com/article"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void handleUrlSubmit();
                  }}
                  disabled={busy}
                  style={{
                    flex: 1,
                    height: 32,
                    border: "1px solid hsl(var(--border))",
                    borderRadius: 8,
                    background: "hsl(var(--background))",
                    color: "hsl(var(--foreground))",
                    padding: "0 10px",
                    fontSize: 13,
                    outline: "none",
                  }}
                />
                <button
                  className="go"
                  type="button"
                  aria-label="Attach URL"
                  onClick={() => void handleUrlSubmit()}
                  disabled={busy || urlInput.trim().length === 0}
                >
                  <Search size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowUrlForm(false);
                    setUrlInput("");
                    setStatus({ kind: "idle" });
                  }}
                  style={{
                    height: 32,
                    padding: "0 10px",
                    fontSize: 12,
                    border: "1px solid hsl(var(--border))",
                    borderRadius: 8,
                    background: "transparent",
                    color: "hsl(var(--muted-foreground))",
                    cursor: "pointer",
                  }}
                >
                  Cancel
                </button>
              </div>
            ) : (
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
                <button
                  className="go"
                  type="button"
                  aria-label="Paste URL"
                  onClick={() => setShowUrlForm(true)}
                >
                  <Search size={14} />
                </button>
              </div>
            )}
          </div>

          <div
            className="drop-zone"
            onDrop={onDrop}
            onDragOver={onDragOver}
            onDragLeave={onDragLeave}
            style={
              dragging
                ? {
                    outline: "2px dashed hsl(var(--indigo))",
                    outlineOffset: -6,
                  }
                : undefined
            }
          >
            <div className="heading">
              <div className="t">or drop your files</div>
              <div className="s">
                pdf, images, docs, audio, <u>and more</u>
              </div>
            </div>
            <div className="options">
              <button
                className="drop-opt"
                type="button"
                onClick={openFilePicker}
                disabled={busy || !meetingId}
                aria-busy={busy}
              >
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
                {busy && status.kind === "uploading" ? "Uploading…" : "Upload files"}
              </button>
              <button
                className="drop-opt"
                type="button"
                onClick={() => setShowUrlForm(true)}
                disabled={busy}
              >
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
              <button
                className="drop-opt"
                type="button"
                disabled
                title="Coming soon"
                style={{ opacity: 0.55, cursor: "not-allowed" }}
              >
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
              <button
                className="drop-opt"
                type="button"
                disabled
                title="Coming soon"
                style={{ opacity: 0.55, cursor: "not-allowed" }}
              >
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
            <input
              ref={fileInputRef}
              type="file"
              hidden
              onChange={(e) => void handleFiles(e.target.files)}
            />
          </div>

          {status.kind === "error" ? (
            <div
              role="alert"
              style={{
                marginTop: 12,
                fontSize: 12,
                color: "hsl(var(--destructive, 0 84% 60%))",
              }}
            >
              {status.message}
            </div>
          ) : null}
          {status.kind === "success" ? (
            <div
              role="status"
              style={{
                marginTop: 12,
                fontSize: 12,
                color: "hsl(var(--muted-foreground))",
              }}
            >
              Added: {status.label}
            </div>
          ) : null}
        </div>
        <div className="modal-progress">
          <div className="bar">
            <div
              className="fill"
              style={{
                width: busy ? "65%" : status.kind === "success" ? "100%" : "2%",
                transition: "width 0.4s ease",
              }}
            />
          </div>
          <span className="count">
            {busy
              ? "Uploading…"
              : status.kind === "success"
                ? "Done"
                : status.kind === "error"
                  ? "Failed"
                  : "Ready"}
          </span>
        </div>
      </div>
    </div>
  );
}
