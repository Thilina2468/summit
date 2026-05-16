import { useEffect, useState } from "react";

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  destructive?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "Delete",
  destructive = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) onCancel();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, busy, onCancel]);

  useEffect(() => {
    if (!open) setBusy(false);
  }, [open]);

  if (!open) return null;

  const handleConfirm = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await onConfirm();
    } finally {
      setBusy(false);
    }
  };

  const handleBackdrop = () => {
    if (!busy) onCancel();
  };

  return (
    <div className="dialog-backdrop" onClick={handleBackdrop}>
      <div
        className="dialog"
        style={{ width: 440 }}
        onClick={(event) => event.stopPropagation()}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
      >
        <div className="hd">
          <div>
            <h2 id="confirm-dialog-title">{title}</h2>
            <div className="sub">{message}</div>
          </div>
          <button className="x" onClick={onCancel} disabled={busy} aria-label="Close">
            ×
          </button>
        </div>
        <div className="ft">
          <button
            className="btn btn-ghost btn-md"
            onClick={onCancel}
            disabled={busy}
            type="button"
          >
            Cancel
          </button>
          <button
            className={`btn btn-md ${destructive ? "btn-destructive" : "btn-default"}`}
            onClick={() => void handleConfirm()}
            disabled={busy}
            type="button"
            style={
              destructive
                ? {
                    background: "hsl(var(--destructive, 0 70% 50%))",
                    color: "hsl(var(--destructive-foreground, 0 0% 100%))",
                    borderColor: "hsl(var(--destructive, 0 70% 50%))",
                  }
                : undefined
            }
          >
            {busy ? "Working…" : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
