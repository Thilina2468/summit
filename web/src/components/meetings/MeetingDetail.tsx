import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useApi } from "@/hooks/use-api";
import {
  deleteMeeting,
  getMeetingDetail,
  chatStream,
  generateDoc,
  finalizeMeeting,
  getMasterDoc,
  listAttachments,
  deleteAttachment,
  type GenerateKind,
  type GeneratedDoc,
  type MasterDoc,
  type AttachmentCreated,
} from "@/lib/api";
import { ConfirmDialog } from "@/components/overlays/ConfirmDialog";
import { Topbar, Brand, Crumb, BackButton } from "@/components/chrome/Topbar";
import {
  Cards,
  Check,
  Chevron,
  Doc,
  Filter,
  Grid,
  Link,
  More,
  Paperclip,
  Pdf,
  Plus,
  Search,
  Send,
  Sort,
  Sparkle,
  Star,
  Table,
} from "@/components/chrome/Icons";
import type { Theme } from "@/hooks/use-theme";
import type { Segment, Decision, ActionItem, Highlight, Attachment } from "@/types";
import { AddSourceModal } from "./AddSourceModal";

interface Props {
  meetingId: string;
  theme: Theme;
  onToggleTheme: () => void;
  onSearch: () => void;
  onNavigate: (route: string) => void;
  toast?: (message: string) => void;
  refresh?: () => void;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

interface StudioTile {
  ico: ReactNode;
  label: string;
  sub: string;
  kind: GenerateKind;
}

interface StudioItem {
  id: string;
  ico: ReactNode;
  name: string;
  sub: string;
}

interface GeneratedEntry {
  id: string;
  kind: string;
  name: string;
  sub: string;
  content: string;
}

const KIND_ICON: Record<GenerateKind, "doc" | "table" | "check" | "send" | "cards" | "star"> = {
  summary: "doc",
  action_items: "table",
  decision_log: "check",
  follow_up_email: "send",
  requirements_doc: "cards",
  briefing_doc: "star",
};

/* ─────────── helpers ─────────── */

const SOURCE_PALETTE = ["priya", "dex", "sara", "adel"] as const;

function sourceColor(index: number): string {
  return SOURCE_PALETTE[index % SOURCE_PALETTE.length] ?? "priya";
}

function fmtMs(ms: number): string {
  const totalSec = Math.floor(ms / 1000);
  const m = String(Math.floor(totalSec / 60)).padStart(2, "0");
  const s = String(totalSec % 60).padStart(2, "0");
  return `${m}:${s}`;
}

function segmentPreview(segment: Segment): string {
  const trimmed = segment.text.trim();
  return trimmed.length > 80 ? `${trimmed.slice(0, 80)}…` : trimmed;
}

function buildStudioItems(
  decisions: Decision[],
  actionItems: ActionItem[],
  highlights: Highlight[],
): StudioItem[] {
  const items: StudioItem[] = [];

  if (decisions.length > 0) {
    items.push({
      id: "decision-log",
      ico: <Check size={14} />,
      name: "Decision Log",
      sub: `${decisions.length} decision${decisions.length === 1 ? "" : "s"}`,
    });
  }
  if (actionItems.length > 0) {
    items.push({
      id: "action-items",
      ico: <Table size={14} />,
      name: "Action Items",
      sub: `${actionItems.length} task${actionItems.length === 1 ? "" : "s"}`,
    });
  }
  if (highlights.length > 0) {
    items.push({
      id: "highlights",
      ico: <Star size={14} />,
      name: "Highlights",
      sub: `${highlights.length} moment${highlights.length === 1 ? "" : "s"}`,
    });
  }
  return items;
}

/* ─────────── generated doc viewer ─────────── */

interface GeneratedDocViewerProps {
  doc: GeneratedEntry;
  onClose: () => void;
}

function GeneratedDocViewer({ doc, onClose }: GeneratedDocViewerProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={doc.name}
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        background: "hsl(var(--background) / 0.6)",
        backdropFilter: "blur(4px)",
        zIndex: 60,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "min(820px, 100%)",
          maxHeight: "85vh",
          background: "hsl(var(--card))",
          color: "hsl(var(--foreground))",
          border: "1px solid hsl(var(--border))",
          borderRadius: 14,
          boxShadow: "0 20px 60px rgba(0,0,0,0.35)",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "14px 18px",
            borderBottom: "1px solid hsl(var(--border))",
          }}
        >
          <div>
            <div style={{ fontSize: 14, fontWeight: 600 }}>{doc.name}</div>
            <div
              style={{ fontSize: 11, color: "hsl(var(--muted-foreground))" }}
            >
              {doc.sub}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            style={{
              border: "1px solid hsl(var(--border))",
              background: "transparent",
              color: "hsl(var(--foreground))",
              borderRadius: 8,
              padding: "4px 10px",
              fontSize: 12,
              cursor: "pointer",
            }}
          >
            Close
          </button>
        </div>
        <div
          style={{
            padding: "16px 18px",
            overflowY: "auto",
            fontSize: 13,
            lineHeight: 1.55,
            whiteSpace: "pre-wrap",
            fontFamily:
              "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
          }}
        >
          {doc.content}
        </div>
      </div>
    </div>
  );
}

/* ─────────── component ─────────── */

export function MeetingDetail({
  meetingId,
  theme,
  onToggleTheme,
  onSearch,
  onNavigate,
  toast,
  refresh,
}: Props) {
  const { data, status, reload } = useApi(() => getMeetingDetail(meetingId));
  const {
    data: attachmentsData,
    reload: reloadAttachments,
  } = useApi(() => listAttachments(meetingId));

  const [addOpen, setAddOpen] = useState(false);
  const [optimisticAttachments, setOptimisticAttachments] = useState<Attachment[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [streaming, setStreaming] = useState(false);
  const [sourceSearch, setSourceSearch] = useState("");
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [generating, setGenerating] = useState<Partial<Record<GenerateKind, boolean>>>({});
  const [generated, setGenerated] = useState<GeneratedEntry[]>([]);
  const [viewerDoc, setViewerDoc] = useState<GeneratedEntry | null>(null);
  const [pipelineBusy, setPipelineBusy] = useState(false);
  const [masterBusy, setMasterBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const meeting = data?.meeting ?? null;
  const segments: Segment[] = useMemo(() => data?.segments ?? [], [data]);
  const decisions = data?.decisions ?? [];
  const actionItems = data?.action_items ?? [];
  const highlights = data?.highlights ?? [];

  // Merge server-side attachments with optimistic ones (de-dup by id).
  const attachments: Attachment[] = useMemo(() => {
    const server = attachmentsData ?? [];
    const seen = new Set(server.map((a) => a.id));
    const optimistic = optimisticAttachments.filter((a) => !seen.has(a.id));
    return [...optimistic, ...server];
  }, [attachmentsData, optimisticAttachments]);

  const isUrlAttachment = (a: Attachment): boolean =>
    /^https?:\/\//i.test(a.content);

  const onAttachmentUploaded = (created: AttachmentCreated) => {
    if (!meeting) {
      reloadAttachments();
      return;
    }
    const now = new Date().toISOString();
    const optimistic: Attachment = {
      id: created.id,
      project_id: meeting.project_id,
      meeting_id: meeting.id,
      kind: "source",
      title: created.title,
      content: created.key || created.title,
      version: 1,
      created_at: now,
    };
    setOptimisticAttachments((prev) => [optimistic, ...prev]);
    reloadAttachments();
  };

  // Initialize selection map once segments arrive.
  useEffect(() => {
    if (segments.length === 0) return;
    setSelected((prev) => {
      if (Object.keys(prev).length === segments.length) return prev;
      const next: Record<string, boolean> = {};
      for (const s of segments) next[s.id] = prev[s.id] ?? true;
      return next;
    });
  }, [segments]);

  const filteredSegments = useMemo(() => {
    const q = sourceSearch.trim().toLowerCase();
    if (!q) return segments;
    return segments.filter(
      (s) => s.text.toLowerCase().includes(q) || s.speaker.toLowerCase().includes(q),
    );
  }, [segments, sourceSearch]);

  const selCount = Object.values(selected).filter(Boolean).length;
  const totalSources = segments.length;
  const allOn = totalSources > 0 && selCount === totalSources;

  const setAll = (value: boolean) => {
    const next: Record<string, boolean> = {};
    for (const s of segments) next[s.id] = value;
    setSelected(next);
  };

  const toggleSel = (id: string) => {
    setSelected((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const notify = (message: string) => {
    if (toast) toast(message);
  };

  const removeAttachment = async (a: Attachment) => {
    setOptimisticAttachments((prev) => prev.filter((x) => x.id !== a.id));
    try {
      await deleteAttachment(a.id);
    } catch (error: unknown) {
      const messageText = error instanceof Error ? error.message : String(error);
      notify(`Couldn't remove attachment: ${messageText}`);
    } finally {
      reloadAttachments();
    }
  };

  const sendChat = async (raw: string) => {
    const msg = raw.trim();
    if (!msg || streaming || !meeting) return;
    setChatInput("");
    setChatMessages((prev) => [
      ...prev,
      { role: "user", content: msg },
      { role: "assistant", content: "" },
    ]);
    setStreaming(true);

    let response = "";
    try {
      for await (const chunk of chatStream(meeting.project_id, msg)) {
        response += chunk;
        setChatMessages((prev) => {
          const copy = [...prev];
          copy[copy.length - 1] = { role: "assistant", content: response };
          return copy;
        });
      }
    } catch (error: unknown) {
      const messageText = error instanceof Error ? error.message : "Chat failed";
      setChatMessages((prev) => {
        const copy = [...prev];
        copy[copy.length - 1] = { role: "assistant", content: messageText };
        return copy;
      });
    } finally {
      setStreaming(false);
    }
  };

  const runGenerate = async (kind: GenerateKind, label: string) => {
    if (generating[kind]) return;
    setGenerating((prev) => ({ ...prev, [kind]: true }));
    notify(`Generating ${label}…`);
    try {
      const doc: GeneratedDoc = await generateDoc(meetingId, kind);
      const entry: GeneratedEntry = {
        id: doc.id,
        kind: doc.kind,
        name: label,
        sub: `v${doc.version} · just now`,
        content: doc.content,
      };
      setGenerated((prev) => [entry, ...prev]);
      notify(`${label} ready`);
    } catch (error: unknown) {
      const messageText = error instanceof Error ? error.message : String(error);
      notify(`${label} failed: ${messageText}`);
    } finally {
      setGenerating((prev) => ({ ...prev, [kind]: false }));
    }
  };

  const runFullPipeline = async (): Promise<boolean> => {
    if (pipelineBusy) return false;
    setPipelineBusy(true);
    notify("Running full pipeline…");
    try {
      const res = await finalizeMeeting(meetingId);
      const dur = typeof res.duration_ms === "number" ? `${res.duration_ms}ms` : "done";
      reload();
      notify(`Pipeline complete · ${dur}`);
      return true;
    } catch (error: unknown) {
      const messageText = error instanceof Error ? error.message : String(error);
      notify(`Pipeline failed: ${messageText}`);
      return false;
    } finally {
      setPipelineBusy(false);
    }
  };

  const openMaster = async () => {
    if (masterBusy || !meeting) return;
    setMasterBusy(true);
    try {
      let master: MasterDoc | null = await getMasterDoc(meeting.project_id);
      if (master === null) {
        const ok = await runFullPipeline();
        if (!ok) return;
        master = await getMasterDoc(meeting.project_id);
        if (master === null) {
          notify("Master document still unavailable.");
          return;
        }
      }
      const entry: GeneratedEntry = {
        id: master.id,
        kind: "master",
        name: master.title || "Master Document",
        sub: `v${master.version} · project knowledge base`,
        content: master.content,
      };
      setViewerDoc(entry);
    } catch (error: unknown) {
      const messageText = error instanceof Error ? error.message : String(error);
      notify(`Master document failed: ${messageText}`);
    } finally {
      setMasterBusy(false);
    }
  };

  const studioTiles: StudioTile[] = [
    { ico: <Doc size={18} />, label: "Meeting Summary", sub: "Recap & outcomes", kind: "summary" },
    { ico: <Table size={18} />, label: "Action Items", sub: "Tasks · owners · due", kind: "action_items" },
    { ico: <Check size={18} />, label: "Decision Log", sub: "Decisions & reasons", kind: "decision_log" },
    { ico: <Send size={18} />, label: "Follow-up Email", sub: "Ready-to-send recap", kind: "follow_up_email" },
    { ico: <Cards size={18} />, label: "Requirements Doc", sub: "Functional · non-functional", kind: "requirements_doc" },
    { ico: <Star size={18} />, label: "Briefing Doc", sub: "One-pager for missed", kind: "briefing_doc" },
  ];

  const iconForKind = (kind: string): ReactNode => {
    const key = KIND_ICON[kind as GenerateKind];
    switch (key) {
      case "doc":
        return <Doc size={14} />;
      case "table":
        return <Table size={14} />;
      case "check":
        return <Check size={14} />;
      case "send":
        return <Send size={14} />;
      case "cards":
        return <Cards size={14} />;
      case "star":
        return <Star size={14} />;
      default:
        return <Doc size={14} />;
    }
  };

  const studioItems = buildStudioItems(decisions, actionItems, highlights);

  const suggestions = [
    "What was decided in this meeting?",
    "Who owns the open action items?",
    "Summarize the timeline changes.",
    "Draft a follow-up email.",
  ];

  const speakerCount = useMemo(() => {
    const set = new Set<string>();
    for (const s of segments) set.add(s.speaker);
    return set.size;
  }, [segments]);

  const recordedAt = meeting?.recorded_at
    ? new Date(meeting.recorded_at).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : null;

  const overview =
    highlights[0]?.rationale ??
    highlights[0]?.label ??
    decisions[0]?.statement ??
    "AI-generated overview will appear here once the meeting has been processed.";

  const confirmDeleteMeeting = async (): Promise<void> => {
    if (!meeting) return;
    try {
      await deleteMeeting(meeting.id);
      notify(`Meeting “${meeting.title ?? "Untitled"}” deleted`);
      refresh?.();
      onNavigate("meetings");
    } catch (error: unknown) {
      notify(`Failed to delete: ${errorMessage(error)}`);
    } finally {
      setConfirmDelete(false);
    }
  };

  return (
    <div className="screen">
      <Topbar
        left={
          <>
            <BackButton onClick={() => onNavigate("meetings")} />
            <Brand onClick={() => onNavigate("home")} />
            <Crumb onClick={() => onNavigate("meetings")}>Meetings</Crumb>
            <Crumb>{meeting?.title ?? "Meeting"}</Crumb>
          </>
        }
        right={
          <div style={{ display: "inline-flex", gap: 8, alignItems: "center" }}>
            <button
              type="button"
              onClick={() => void runFullPipeline()}
              disabled={pipelineBusy || !meeting}
              aria-busy={pipelineBusy}
              aria-label="Run full pipeline"
              style={{
                border: "1px solid hsl(var(--border))",
                background: "transparent",
                color: "hsl(var(--foreground))",
                borderRadius: 8,
                padding: "6px 12px",
                fontSize: 12,
                fontWeight: 500,
                cursor: pipelineBusy ? "wait" : "pointer",
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                opacity: pipelineBusy || !meeting ? 0.6 : 1,
              }}
            >
              <Sparkle size={12} />
              {pipelineBusy ? "Running pipeline…" : "Run full pipeline"}
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              disabled={!meeting}
              aria-label="Delete meeting"
              style={{
                border: "1px solid hsl(var(--border))",
                background: "transparent",
                color: "hsl(var(--destructive, 0 70% 50%))",
                borderRadius: 8,
                padding: "6px 12px",
                fontSize: 12,
                fontWeight: 500,
                cursor: meeting ? "pointer" : "not-allowed",
                opacity: meeting ? 1 : 0.6,
              }}
            >
              Delete
            </button>
          </div>
        }
        theme={theme}
        onToggleTheme={onToggleTheme}
        onSearch={onSearch}
      />

      <div className="nb-page">
        {/* ============ Sources panel ============ */}
        <div className="nb-panel">
          <div className="nb-hd">
            <h3>Sources</h3>
            <button className="btn-icon" aria-label="Sort sources">
              <Sort size={14} />
            </button>
          </div>

          <div style={{ padding: "0 12px 12px" }}>
            <button className="nb-add" onClick={() => setAddOpen(true)}>
              <Plus size={13} /> Add source
            </button>
          </div>

          <div style={{ padding: "0 12px 8px" }}>
            <div className="nb-search">
              <div className="nb-search-input">
                <Search size={13} />
                <input
                  placeholder="Search sources…"
                  value={sourceSearch}
                  onChange={(e) => setSourceSearch(e.target.value)}
                />
                <Sparkle size={13} />
              </div>
              <div className="nb-search-row">
                <button className="nb-mode" type="button">
                  <Doc size={11} /> All files
                  <Chevron size={11} />
                </button>
                <button className="nb-mode" type="button">
                  <Filter size={11} /> Type
                  <Chevron size={11} />
                </button>
              </div>
            </div>
          </div>

          <div className="nb-body" style={{ paddingTop: 0 }}>
            <div className="nb-select-all">
              <span>Select all</span>
              <span
                className={`checkbox ${allOn ? "checked" : ""}`}
                onClick={() => setAll(!allOn)}
              />
            </div>

            {status === "loading" && (
              <div className="loading" style={{ padding: "20px 12px" }}>
                Loading sources…
              </div>
            )}

            {status === "success" &&
              filteredSegments.length === 0 &&
              attachments.length === 0 && (
                <div
                  style={{
                    padding: "20px 12px",
                    fontSize: 12,
                    color: "hsl(var(--muted-foreground))",
                  }}
                >
                  {sourceSearch ? "No matching segments." : "No sources yet."}
                </div>
              )}

            {attachments.map((att) => {
              const url = isUrlAttachment(att);
              return (
                <div
                  key={att.id}
                  className="nb-source"
                  onClick={() => {
                    if (url) window.open(att.content, "_blank", "noopener,noreferrer");
                  }}
                  style={url ? { cursor: "pointer" } : undefined}
                >
                  <span className="src-ico sara">
                    {url ? <Link size={14} /> : <Paperclip size={14} />}
                  </span>
                  <div className="src-meta">
                    <div className="src-name">{att.title}</div>
                    <div className="src-sub">{url ? "Web link" : "File attachment"}</div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void removeAttachment(att);
                    }}
                    aria-label={`Remove ${att.title}`}
                    style={{
                      border: "none",
                      background: "transparent",
                      color: "hsl(var(--muted-foreground))",
                      cursor: "pointer",
                      padding: 4,
                      fontSize: 11,
                    }}
                  >
                    Remove
                  </button>
                </div>
              );
            })}

            {filteredSegments.map((segment, idx) => (
              <div
                key={segment.id}
                className="nb-source"
                onClick={() => toggleSel(segment.id)}
              >
                <span className={`src-ico ${sourceColor(idx)}`}>
                  <Pdf size={14} />
                </span>
                <div className="src-meta">
                  <div className="src-name">
                    {segment.speaker} · {fmtMs(segment.start_ms)}
                  </div>
                  <div className="src-sub">{segmentPreview(segment)}</div>
                </div>
                <span
                  className={`checkbox ${selected[segment.id] ? "checked" : ""}`}
                />
              </div>
            ))}
          </div>
        </div>

        {/* ============ Chat (center) panel ============ */}
        <div className="nb-panel nb-chat">
          <div className="nb-hd">
            <h3>Chat</h3>
          </div>

          <div className="nb-chat-scroll">
            <h1 className="nb-doc-title">{meeting?.title ?? "Meeting"}</h1>
            <div className="nb-doc-meta">
              {selCount} source{selCount === 1 ? "" : "s"}
              {recordedAt ? ` · ${recordedAt}` : ""}
              {speakerCount > 0
                ? ` · ${speakerCount} speaker${speakerCount === 1 ? "" : "s"}`
                : ""}
            </div>

            <div className="nb-overview">{overview}</div>

            {chatMessages.length === 0 ? (
              <div className="nb-suggestions">
                {suggestions.map((q) => (
                  <button
                    key={q}
                    className="nb-suggest"
                    onClick={() => void sendChat(q)}
                  >
                    <span className="qico">
                      <Sparkle size={11} />
                    </span>
                    {q}
                  </button>
                ))}
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {chatMessages.map((m, i) => (
                  <div
                    key={i}
                    style={{
                      alignSelf: m.role === "user" ? "flex-end" : "flex-start",
                      maxWidth: "85%",
                      padding: "8px 12px",
                      borderRadius: 10,
                      fontSize: 13,
                      lineHeight: 1.5,
                      whiteSpace: "pre-wrap",
                      background:
                        m.role === "user"
                          ? "hsl(var(--accent))"
                          : "hsl(var(--muted) / 0.5)",
                      color: "hsl(var(--foreground))",
                    }}
                  >
                    {m.content || (streaming && i === chatMessages.length - 1 ? "…" : "")}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="nb-chat-foot">
            <div className="md-chat-bar">
              <div className="md-input-wrap">
                <input
                  className="md-input-bare"
                  placeholder="Ask anything"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && chatInput.trim()) {
                      void sendChat(chatInput);
                    }
                  }}
                  style={{ paddingLeft: 12 }}
                />
                <div className="md-input-actions">
                  <div className="md-rec-pill" aria-label="Send">
                    <button
                      className="toggle send-toggle"
                      onClick={() => void sendChat(chatInput)}
                      disabled={streaming || !chatInput.trim()}
                      aria-label="Send"
                    >
                      <Send size={13} />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ============ Studio panel ============ */}
        <div className="nb-panel">
          <div className="nb-hd">
            <h3>Studio</h3>
            <button className="btn-icon" aria-label="Studio view">
              <Grid size={14} />
            </button>
          </div>

          <div className="nb-body">
            <div className="nb-studio-grid">
              {studioTiles.map((t) => {
                const isBusy = generating[t.kind] === true;
                return (
                  <button
                    key={t.kind}
                    className="studio-tile"
                    disabled={isBusy}
                    aria-busy={isBusy}
                    style={isBusy ? { opacity: 0.6, cursor: "wait" } : undefined}
                    onClick={() => void runGenerate(t.kind, t.label)}
                  >
                    <div className="row">
                      {t.ico}
                      <Chevron size={12} dir="right" />
                    </div>
                    <div>
                      <div className="label">{t.label}</div>
                      <div className="tile-sub">
                        {isBusy ? "Generating…" : t.sub}
                      </div>
                    </div>
                  </button>
                );
              })}
              <button
                key="master"
                className="studio-tile"
                disabled={masterBusy || pipelineBusy}
                aria-busy={masterBusy || pipelineBusy}
                style={
                  masterBusy || pipelineBusy
                    ? { opacity: 0.6, cursor: "wait" }
                    : undefined
                }
                onClick={() => void openMaster()}
              >
                <div className="row">
                  <Sparkle size={18} />
                  <Chevron size={12} dir="right" />
                </div>
                <div>
                  <div className="label">Master Document</div>
                  <div className="tile-sub">
                    {masterBusy
                      ? "Opening…"
                      : pipelineBusy
                        ? "Pipeline running…"
                        : "Run full pipeline to generate this"}
                  </div>
                </div>
              </button>
            </div>

            <div className="nb-section-h">Generated</div>

            {generated.length === 0 && studioItems.length === 0 ? (
              <div
                style={{
                  padding: "12px 4px",
                  fontSize: 12,
                  color: "hsl(var(--muted-foreground))",
                }}
              >
                Nothing generated yet. Run a tile above to create artifacts.
              </div>
            ) : (
              <>
                {generated.map((it) => (
                  <button
                    key={it.id}
                    className="studio-item"
                    onClick={() => setViewerDoc(it)}
                  >
                    <span className="ico">{iconForKind(it.kind)}</span>
                    <div className="body">
                      <div className="name">{it.name}</div>
                      <div className="sub">{it.sub}</div>
                    </div>
                    <span className="more">
                      <More size={14} />
                    </span>
                  </button>
                ))}
                {studioItems.map((it) => (
                  <button
                    key={it.id}
                    className="studio-item"
                    onClick={() => notify(`Opening ${it.name}…`)}
                  >
                    <span className="ico">{it.ico}</span>
                    <div className="body">
                      <div className="name">{it.name}</div>
                      <div className="sub">{it.sub}</div>
                    </div>
                    <span className="more">
                      <More size={14} />
                    </span>
                  </button>
                ))}
              </>
            )}

            <button
              className="nb-add"
              style={{ marginTop: 12 }}
              onClick={() => notify("Notes coming soon")}
            >
              <Plus size={13} /> Add note
            </button>
          </div>
        </div>
      </div>

      <AddSourceModal
        open={addOpen}
        meetingId={meeting?.id ?? null}
        onClose={() => setAddOpen(false)}
        onUploaded={onAttachmentUploaded}
      />

      {viewerDoc ? (
        <GeneratedDocViewer
          doc={viewerDoc}
          onClose={() => setViewerDoc(null)}
        />
      ) : null}

      <ConfirmDialog
        open={confirmDelete}
        title="Delete meeting?"
        message={
          meeting
            ? `“${meeting.title ?? "Untitled meeting"}” and its transcript will be removed. This can't be undone.`
            : ""
        }
        confirmLabel="Delete meeting"
        destructive
        onConfirm={() => confirmDeleteMeeting()}
        onCancel={() => setConfirmDelete(false)}
      />
    </div>
  );
}
