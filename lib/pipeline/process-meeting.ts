import { getAIProvider } from "@/lib/ai";
import type { MeetingEntities } from "@/lib/ai";
import { getStorageProvider } from "@/lib/storage";
import { bulkInsertSegments, updateSegmentEmbedding } from "@/db/queries/segments";
import { updateMeetingStatus, getMeeting, listMeetingsByProject } from "@/db/queries/meetings";
import { upsertSpeaker } from "@/db/queries/speakers";
import { findOrCreateTopic, linkMeetingTopic } from "@/db/queries/topics";
import { insertDecision, listDecisionsByMeeting } from "@/db/queries/decisions";
import { insertActionItem, listActionItemsByMeeting } from "@/db/queries/action-items";
import { insertHighlight, listHighlightsByMeeting } from "@/db/queries/highlights";
import { insertBlocker, listOpenBlockers } from "@/db/queries/blockers";
import { insertChange } from "@/db/queries/changes";
import { upsertFileVersion, getLatestMaster } from "@/db/queries/files";
import { recordAICall } from "@/lib/ai/cost";
import { segmentId, decisionId, actionItemId, highlightId, blockerId, changeId } from "@/lib/ids";
import { formatContext } from "@/lib/retrieval/format";
import { hybridSearch } from "@/lib/retrieval/hybrid";

export type PipelineStep =
  | "transcribing"
  | "embedding"
  | "classifying"
  | "extracting_decisions"
  | "extracting_actions"
  | "extracting_highlights"
  | "detecting_blockers"
  | "summarizing"
  | "detecting_changes"
  | "updating_master"
  | "redacting_pii"
  | "ready"
  | "failed";

type ProgressCallback = (step: PipelineStep, detail?: string) => void;

function timed<T>(fn: () => Promise<T>): Promise<{ result: T; ms: number }> {
  const start = Date.now();
  return fn().then((result) => ({ result, ms: Date.now() - start }));
}

function log(meetingId: string, step: string, msg: string) {
  const ts = new Date().toISOString().slice(11, 23);
  console.log(`[${ts}] 🔄 pipeline/${step} (${meetingId.slice(0, 12)}…) ${msg}`);
}

export async function processMeeting(
  meetingId: string,
  onProgress?: ProgressCallback,
): Promise<void> {
  const provider = getAIProvider();
  const storage = getStorageProvider();
  const pipelineStart = Date.now();

  console.log("");
  console.log(`╔══════════════════════════════════════════════════════════╗`);
  console.log(`║  PIPELINE START — ${meetingId}`);
  console.log(`║  Provider: ${provider.name} | Storage: ${storage.constructor.name}`);
  console.log(`╚══════════════════════════════════════════════════════════╝`);

  try {
    const meeting = await getMeeting(meetingId);
    if (!meeting) throw new Error(`Meeting ${meetingId} not found`);
    log(
      meetingId,
      "init",
      `Project: ${meeting.projectId} | Title: "${meeting.title}" | Status: ${meeting.status}`,
    );

    await updateMeetingStatus(meetingId, "processing");

    // ── Step 1-2: Transcription ──
    onProgress?.("transcribing");
    log(
      meetingId,
      "transcribe",
      `Starting transcription… ${meeting.audioKey ? `(audio: ${meeting.audioKey})` : "(using fixture — no audio)"}`,
    );

    const { result: transcriptResult, ms: transcribeMs } = await timed(() => {
      if (meeting.audioKey) {
        return storage
          .get(meeting.audioKey)
          .then((audio) => provider.transcribe(audio, "audio/webm"));
      }
      return provider.transcribe(Buffer.alloc(0), "audio/webm");
    });

    log(
      meetingId,
      "transcribe",
      `✅ Done in ${transcribeMs}ms — ${transcriptResult.segments.length} segments, ${transcriptResult.language ?? "en"}, ${transcriptResult.durationMs ? Math.round(transcriptResult.durationMs / 1000) + "s" : "?s"} duration`,
    );
    await recordAICall({
      feature: "transcribe",
      model:
        provider.name === "groq"
          ? "whisper-large-v3-turbo"
          : provider.name === "gemini"
            ? "gemini-2.5-flash"
            : "whisper/fixture",
      latencyMs: transcribeMs,
      meetingId,
    });

    // Assign IDs and insert segments
    const segments = transcriptResult.segments.map((s) => ({
      ...s,
      id: s.id || segmentId(),
      meetingId,
      confidence: s.confidence ?? null,
      embedding: null as string | null,
    }));

    // Use unique IDs — never reuse fixture IDs across meetings
    const uniqueSegments = segments.map((s) => ({
      ...s,
      id: segmentId(), // Always generate fresh IDs
    }));
    await bulkInsertSegments(uniqueSegments);
    log(meetingId, "db", `Inserted ${uniqueSegments.length} transcript segments`);

    // ── Step 3: Speaker stats ──
    const speakerStats = new Map<string, { talkMs: number; turns: number }>();
    for (const seg of uniqueSegments) {
      const existing = speakerStats.get(seg.speaker) ?? { talkMs: 0, turns: 0 };
      existing.talkMs += seg.endMs - seg.startMs;
      existing.turns += 1;
      speakerStats.set(seg.speaker, existing);
    }

    for (const [label, stats] of speakerStats) {
      await upsertSpeaker({
        projectId: meeting.projectId,
        label,
        talkMs: stats.talkMs,
        turns: stats.turns,
      });
    }
    log(
      meetingId,
      "speakers",
      `✅ ${speakerStats.size} speakers — ${[...speakerStats.entries()].map(([s, v]) => `${s}: ${Math.round(v.talkMs / 1000)}s/${v.turns} turns`).join(", ")}`,
    );

    // ── Step 4: Embeddings ──
    onProgress?.("embedding");
    log(meetingId, "embed", `Embedding ${uniqueSegments.length} segments…`);
    const texts = uniqueSegments.map((s) => s.text);
    const { result: embeddings, ms: embedMs } = await timed(() => provider.embed(texts));

    let embeddedCount = 0;
    for (let i = 0; i < uniqueSegments.length; i++) {
      const seg = uniqueSegments[i]!;
      const vec = embeddings[i];
      if (vec) {
        await updateSegmentEmbedding(seg.id, JSON.stringify(vec));
        embeddedCount++;
      }
    }
    log(
      meetingId,
      "embed",
      `✅ Done in ${embedMs}ms — ${embeddedCount}/${uniqueSegments.length} embedded (dim=${embeddings[0]?.length ?? 0})`,
    );
    await recordAICall({
      feature: "embed",
      model:
        provider.name === "groq"
          ? "gemini-embedding-001"
          : provider.name === "gemini"
            ? "gemini-embedding-001"
            : "nomic-embed-text",
      latencyMs: embedMs,
      meetingId,
    });

    // ── Step 5: Topic classification ──
    onProgress?.("classifying");
    log(meetingId, "topics", "Classifying topics…");
    const { result: topicNames, ms: topicMs } = await timed(() =>
      provider.classifyTopics(segments),
    );
    for (const name of topicNames) {
      const tid = await findOrCreateTopic(meeting.projectId, name);
      await linkMeetingTopic(meetingId, tid);
    }
    log(meetingId, "topics", `✅ Done in ${topicMs}ms — [${topicNames.join(", ")}]`);
    await recordAICall({
      feature: "classify_topics",
      model:
        provider.name === "groq"
          ? "llama-3.1-8b"
          : provider.name === "gemini"
            ? "gemini-2.5-flash-lite"
            : "qwen3:8b",
      latencyMs: topicMs,
      meetingId,
    });

    const speakers = [...speakerStats.keys()];

    // ── Step 6: Decision extraction ──
    onProgress?.("extracting_decisions");
    log(meetingId, "decisions", "Extracting decisions…");
    const { result: decisions, ms: decMs } = await timed(() => provider.extractDecisions(segments));
    for (const d of decisions) {
      await insertDecision({
        id: decisionId(),
        meetingId,
        statement: d.statement,
        rationale: d.rationale,
        dissenters: d.dissenters ? JSON.stringify(d.dissenters) : undefined,
        citations: JSON.stringify(d.citations),
        confidence: d.confidence,
      });
    }
    log(
      meetingId,
      "decisions",
      `✅ Done in ${decMs}ms — ${decisions.length} decisions: ${decisions.map((d) => `"${d.statement.slice(0, 50)}…"`).join(", ")}`,
    );
    await recordAICall({
      feature: "extract_decisions",
      model:
        provider.name === "groq"
          ? "llama-3.3-70b"
          : provider.name === "gemini"
            ? "gemini-2.5-flash"
            : "qwen3:8b",
      latencyMs: decMs,
      meetingId,
    });

    // ── Step 7: Action item extraction ──
    onProgress?.("extracting_actions");
    log(meetingId, "actions", "Extracting action items…");
    const { result: actionItems, ms: actMs } = await timed(() =>
      provider.extractActionItems(segments, speakers),
    );
    for (const a of actionItems) {
      await insertActionItem({
        id: actionItemId(),
        meetingId,
        projectId: meeting.projectId,
        title: a.title,
        ownerSpeaker: a.ownerSpeaker ?? undefined,
        dueDate: a.dueDate ?? undefined,
        priority: a.priority,
        evidence: JSON.stringify(a.evidence),
        confidence: a.confidence,
      });
    }
    log(
      meetingId,
      "actions",
      `✅ Done in ${actMs}ms — ${actionItems.length} items: ${actionItems.map((a) => `"${a.title.slice(0, 40)}…" → ${a.ownerSpeaker ?? "?"}`).join(", ")}`,
    );
    await recordAICall({
      feature: "extract_actions",
      model:
        provider.name === "groq"
          ? "llama-3.3-70b"
          : provider.name === "gemini"
            ? "gemini-2.5-flash"
            : "qwen3:8b",
      latencyMs: actMs,
      meetingId,
    });

    // ── Step 8: Highlight extraction ──
    onProgress?.("extracting_highlights");
    log(meetingId, "highlights", "Extracting highlights…");
    const { result: highlights, ms: hlMs } = await timed(() =>
      provider.extractHighlights(segments),
    );
    for (const h of highlights) {
      await insertHighlight({
        id: highlightId(),
        meetingId,
        startMs: h.startMs,
        endMs: h.endMs,
        label: h.label,
        rationale: h.rationale,
      });
    }
    log(meetingId, "highlights", `✅ Done in ${hlMs}ms — ${highlights.length} highlights`);
    await recordAICall({
      feature: "extract_highlights",
      model:
        provider.name === "groq"
          ? "llama-3.3-70b"
          : provider.name === "gemini"
            ? "gemini-2.5-flash"
            : "qwen3:8b",
      latencyMs: hlMs,
      meetingId,
    });

    // ── Step 9: Blocker detection ──
    onProgress?.("detecting_blockers");
    log(meetingId, "blockers", "Detecting blockers…");
    const openBlockers = await listOpenBlockers(meeting.projectId);
    const { result: detectedBlockers, ms: blkMs } = await timed(() =>
      provider.detectBlockers(
        segments,
        openBlockers.map((b) => ({ id: b.id, description: b.description })),
      ),
    );
    let newBlockerCount = 0;
    for (const b of detectedBlockers) {
      if (b.isNew) {
        await insertBlocker({
          id: blockerId(),
          projectId: meeting.projectId,
          meetingId,
          description: b.description,
          owner: b.owner ?? undefined,
        });
        newBlockerCount++;
      }
    }
    log(
      meetingId,
      "blockers",
      `✅ Done in ${blkMs}ms — ${detectedBlockers.length} detected, ${newBlockerCount} new, ${openBlockers.length} existing`,
    );
    await recordAICall({
      feature: "detect_blockers",
      model:
        provider.name === "groq"
          ? "llama-3.3-70b"
          : provider.name === "gemini"
            ? "gemini-2.5-flash"
            : "qwen3:8b",
      latencyMs: blkMs,
      meetingId,
    });

    // ── Step 10-11: Summarization ──
    onProgress?.("summarizing");
    log(meetingId, "summarize", "Generating detailed + short summaries…");
    const { result: detailedSummary, ms: sumMs } = await timed(() =>
      provider.summarize(segments, "detailed"),
    );
    const shortSummary = await provider.summarize(segments, "short");
    await upsertFileVersion({
      projectId: meeting.projectId,
      meetingId,
      kind: "summary",
      title: `${meeting.title ?? "Meeting"} — Summary`,
      content: detailedSummary,
    });
    log(
      meetingId,
      "summarize",
      `✅ Done in ${sumMs}ms — detailed: ${detailedSummary.length} chars, short: ${shortSummary.length} chars`,
    );
    await recordAICall({
      feature: "summarize",
      model:
        provider.name === "groq"
          ? "llama-3.3-70b"
          : provider.name === "gemini"
            ? "gemini-2.5-flash"
            : "qwen3:8b",
      latencyMs: sumMs,
      meetingId,
    });

    // ── Step 12-13: Change detection ──
    onProgress?.("detecting_changes");
    const currentEntities: MeetingEntities = {
      decisions,
      actionItems,
      highlights,
      summary: shortSummary,
    };

    const allProjectMeetings = await listMeetingsByProject(meeting.projectId);
    const priorMeetings = allProjectMeetings.filter(
      (m) => m.id !== meetingId && m.status === "ready",
    );
    log(meetingId, "changes", `Comparing against ${priorMeetings.length} prior meetings…`);

    const priorMeetingEntities: MeetingEntities[] = [];
    for (const pm of priorMeetings.slice(0, 3)) {
      const pmDecisions = await listDecisionsByMeeting(pm.id);
      const pmActions = await listActionItemsByMeeting(pm.id);
      const pmHighlights = await listHighlightsByMeeting(pm.id);
      priorMeetingEntities.push({
        decisions: pmDecisions.map((d) => ({
          statement: d.statement,
          rationale: d.rationale ?? undefined,
          citations: d.citations ? JSON.parse(d.citations) : [],
          confidence: d.confidence ?? 0.8,
        })),
        actionItems: pmActions.map((a) => ({
          title: a.title,
          ownerSpeaker: a.ownerSpeaker ?? undefined,
          dueDate: a.dueDate ?? undefined,
          priority: a.priority as "low" | "medium" | "high" | "urgent",
          evidence: a.evidence ? JSON.parse(a.evidence) : { quote: "", segmentId: "", startMs: 0 },
          confidence: a.confidence ?? 0.8,
        })),
        highlights: pmHighlights.map((h) => ({
          startMs: h.startMs,
          endMs: h.endMs,
          label: h.label,
          rationale: h.rationale ?? undefined,
        })),
        summary: pm.title ?? "",
      });
    }

    const priorSegments = await hybridSearch(meeting.projectId, shortSummary, 5);
    const priorContext = formatContext(priorSegments);

    const { result: detectedChanges, ms: chgMs } = await timed(() =>
      provider.detectChanges(currentEntities, priorMeetingEntities),
    );
    for (const c of detectedChanges) {
      await insertChange({
        id: changeId(),
        projectId: meeting.projectId,
        meetingId,
        kind: c.kind,
        entityType: c.entityType,
        entityId: c.entityId,
        description: c.description,
        beforeSnapshot: c.beforeSnapshot,
        afterSnapshot: c.afterSnapshot,
      });
    }
    log(meetingId, "changes", `✅ Done in ${chgMs}ms — ${detectedChanges.length} changes detected`);
    await recordAICall({
      feature: "detect_changes",
      model:
        provider.name === "groq"
          ? "llama-3.3-70b"
          : provider.name === "gemini"
            ? "gemini-2.5-flash"
            : "qwen3:8b",
      latencyMs: chgMs,
      meetingId,
    });

    // ── Step 14: Update master ──
    onProgress?.("updating_master");
    log(meetingId, "master", "Updating master document…");
    const existingMaster = await getLatestMaster(meeting.projectId);
    const { result: newMaster, ms: masterMs } = await timed(() =>
      provider.updateMaster(existingMaster?.content ?? "", currentEntities, priorContext),
    );
    await upsertFileVersion({
      projectId: meeting.projectId,
      kind: "master",
      title: "Master Document",
      content: newMaster,
    });
    log(
      meetingId,
      "master",
      `✅ Done in ${masterMs}ms — ${newMaster.length} chars (was ${existingMaster?.content?.length ?? 0})`,
    );
    await recordAICall({
      feature: "update_master",
      model:
        provider.name === "groq"
          ? "llama-3.3-70b"
          : provider.name === "gemini"
            ? "gemini-2.5-flash"
            : "qwen3:8b",
      latencyMs: masterMs,
      meetingId,
    });

    // ── Step 15: PII redaction ──
    onProgress?.("redacting_pii");
    log(meetingId, "pii", "Running PII redaction…");
    const redactedSummary = await provider.redactPII(detailedSummary);
    const piiFound = redactedSummary !== detailedSummary;
    if (piiFound) {
      await upsertFileVersion({
        projectId: meeting.projectId,
        meetingId,
        kind: "summary",
        title: `${meeting.title ?? "Meeting"} — Summary`,
        content: redactedSummary,
      });
    }
    log(meetingId, "pii", `✅ ${piiFound ? "PII detected and redacted" : "No PII found — clean"}`);

    // ── Step 16-17: Mark ready ──
    await updateMeetingStatus(meetingId, "ready", {
      durationSec: transcriptResult.durationMs
        ? Math.round(transcriptResult.durationMs / 1000)
        : undefined,
      recordedAt: new Date().toISOString(),
    });

    const totalMs = Date.now() - pipelineStart;
    console.log("");
    console.log(`╔══════════════════════════════════════════════════════════╗`);
    console.log(`║  ✅ PIPELINE COMPLETE — ${meetingId}`);
    console.log(
      `║  Total: ${(totalMs / 1000).toFixed(1)}s | Segments: ${segments.length} | Decisions: ${decisions.length}`,
    );
    console.log(
      `║  Actions: ${actionItems.length} | Highlights: ${highlights.length} | Changes: ${detectedChanges.length}`,
    );
    console.log(`║  Speakers: ${speakers.join(", ")}`);
    console.log(`╚══════════════════════════════════════════════════════════╝`);
    console.log("");

    onProgress?.("ready");
  } catch (err) {
    const totalMs = Date.now() - pipelineStart;
    console.error("");
    console.error(`╔══════════════════════════════════════════════════════════╗`);
    console.error(`║  ❌ PIPELINE FAILED — ${meetingId}`);
    console.error(`║  After ${(totalMs / 1000).toFixed(1)}s: ${String(err)}`);
    console.error(`╚══════════════════════════════════════════════════════════╝`);
    console.error("");
    await updateMeetingStatus(meetingId, "failed");
    onProgress?.("failed", String(err));
    throw err;
  }
}
