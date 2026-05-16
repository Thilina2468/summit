import { getAIProvider } from '@/lib/ai';
import type { MeetingEntities } from '@/lib/ai';
import { getStorageProvider } from '@/lib/storage';
import { bulkInsertSegments, updateSegmentEmbedding } from '@/db/queries/segments';
import { updateMeetingStatus, getMeeting, listMeetingsByProject } from '@/db/queries/meetings';
import { upsertSpeaker } from '@/db/queries/speakers';
import { findOrCreateTopic, linkMeetingTopic } from '@/db/queries/topics';
import { insertDecision, listDecisionsByMeeting } from '@/db/queries/decisions';
import { insertActionItem, listActionItemsByMeeting } from '@/db/queries/action-items';
import { insertHighlight, listHighlightsByMeeting } from '@/db/queries/highlights';
import { insertBlocker, listOpenBlockers } from '@/db/queries/blockers';
import { insertChange } from '@/db/queries/changes';
import { upsertFileVersion, getLatestMaster } from '@/db/queries/files';
import { recordAICall } from '@/lib/ai/cost';
import { segmentId, decisionId, actionItemId, highlightId, blockerId, changeId } from '@/lib/ids';
import { formatContext } from '@/lib/retrieval/format';
import { hybridSearch } from '@/lib/retrieval/hybrid';

export type PipelineStep =
  | 'transcribing'
  | 'embedding'
  | 'classifying'
  | 'extracting_decisions'
  | 'extracting_actions'
  | 'extracting_highlights'
  | 'detecting_blockers'
  | 'summarizing'
  | 'detecting_changes'
  | 'updating_master'
  | 'redacting_pii'
  | 'ready'
  | 'failed';

type ProgressCallback = (step: PipelineStep, detail?: string) => void;

/** Track timing for cost logging */
function timed<T>(fn: () => Promise<T>): Promise<{ result: T; ms: number }> {
  const start = Date.now();
  return fn().then((result) => ({ result, ms: Date.now() - start }));
}

export async function processMeeting(
  meetingId: string,
  onProgress?: ProgressCallback,
): Promise<void> {
  const provider = getAIProvider();
  const storage = getStorageProvider();

  try {
    const meeting = await getMeeting(meetingId);
    if (!meeting) throw new Error(`Meeting ${meetingId} not found`);

    await updateMeetingStatus(meetingId, 'processing');

    // ── Step 1-2: Transcription ──
    onProgress?.('transcribing');
    const { result: transcriptResult, ms: transcribeMs } = await timed(() => {
      if (meeting.audioKey) {
        return storage.get(meeting.audioKey).then((audio) =>
          provider.transcribe(audio, 'audio/webm'),
        );
      }
      return provider.transcribe(Buffer.alloc(0), 'audio/webm');
    });

    await recordAICall({
      feature: 'transcribe',
      model: provider.name === 'gemini' ? 'gemini-2.5-flash' : 'whisper/fixture',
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

    await bulkInsertSegments(segments);

    // ── Step 3: Speaker stats ──
    const speakerStats = new Map<string, { talkMs: number; turns: number }>();
    for (const seg of segments) {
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

    // ── Step 4: Embeddings ──
    onProgress?.('embedding');
    const texts = segments.map((s) => s.text);
    const { result: embeddings, ms: embedMs } = await timed(() => provider.embed(texts));

    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i]!;
      const vec = embeddings[i];
      if (vec) {
        await updateSegmentEmbedding(seg.id, JSON.stringify(vec));
      }
    }

    await recordAICall({
      feature: 'embed',
      model: provider.name === 'gemini' ? 'gemini-embedding-001' : 'nomic-embed-text',
      latencyMs: embedMs,
      meetingId,
    });

    // ── Step 5: Topic classification ──
    onProgress?.('classifying');
    const { result: topicNames, ms: topicMs } = await timed(() =>
      provider.classifyTopics(segments),
    );
    for (const name of topicNames) {
      const tid = await findOrCreateTopic(meeting.projectId, name);
      await linkMeetingTopic(meetingId, tid);
    }

    await recordAICall({
      feature: 'classify_topics',
      model: provider.name === 'gemini' ? 'gemini-2.5-flash-lite' : 'qwen3:8b',
      latencyMs: topicMs,
      meetingId,
    });

    const speakers = [...speakerStats.keys()];

    // ── Step 6: Decision extraction ──
    onProgress?.('extracting_decisions');
    const { result: decisions, ms: decMs } = await timed(() =>
      provider.extractDecisions(segments),
    );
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

    await recordAICall({ feature: 'extract_decisions', model: provider.name === 'gemini' ? 'gemini-2.5-flash' : 'qwen3:8b', latencyMs: decMs, meetingId });

    // ── Step 7: Action item extraction ──
    onProgress?.('extracting_actions');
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

    await recordAICall({ feature: 'extract_actions', model: provider.name === 'gemini' ? 'gemini-2.5-flash' : 'qwen3:8b', latencyMs: actMs, meetingId });

    // ── Step 8: Highlight extraction ──
    onProgress?.('extracting_highlights');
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

    await recordAICall({ feature: 'extract_highlights', model: provider.name === 'gemini' ? 'gemini-2.5-flash' : 'qwen3:8b', latencyMs: hlMs, meetingId });

    // ── Step 9: Blocker detection ──
    onProgress?.('detecting_blockers');
    const openBlockers = await listOpenBlockers(meeting.projectId);
    const { result: detectedBlockers, ms: blkMs } = await timed(() =>
      provider.detectBlockers(
        segments,
        openBlockers.map((b) => ({ id: b.id, description: b.description })),
      ),
    );

    for (const b of detectedBlockers) {
      if (b.isNew) {
        await insertBlocker({
          id: blockerId(),
          projectId: meeting.projectId,
          meetingId,
          description: b.description,
          owner: b.owner ?? undefined,
        });
      }
    }

    await recordAICall({ feature: 'detect_blockers', model: provider.name === 'gemini' ? 'gemini-2.5-flash' : 'qwen3:8b', latencyMs: blkMs, meetingId });

    // ── Step 10-11: Summarization ──
    onProgress?.('summarizing');
    const { result: detailedSummary, ms: sumMs } = await timed(() =>
      provider.summarize(segments, 'detailed'),
    );
    const shortSummary = await provider.summarize(segments, 'short');

    await upsertFileVersion({
      projectId: meeting.projectId,
      meetingId,
      kind: 'summary',
      title: `${meeting.title ?? 'Meeting'} — Summary`,
      content: detailedSummary,
    });

    await recordAICall({ feature: 'summarize', model: provider.name === 'gemini' ? 'gemini-2.5-flash' : 'qwen3:8b', latencyMs: sumMs, meetingId });

    // ── Step 12-13: Change detection (with REAL prior data) ──
    onProgress?.('detecting_changes');
    const currentEntities: MeetingEntities = {
      decisions,
      actionItems,
      highlights,
      summary: shortSummary,
    };

    // Build prior meeting entities from earlier meetings in same project
    const priorMeetingEntities: MeetingEntities[] = [];
    const allProjectMeetings = await listMeetingsByProject(meeting.projectId);
    const priorMeetings = allProjectMeetings.filter(
      (m) => m.id !== meetingId && m.status === 'ready',
    );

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
          priority: a.priority as 'low' | 'medium' | 'high' | 'urgent',
          evidence: a.evidence ? JSON.parse(a.evidence) : { quote: '', segmentId: '', startMs: 0 },
          confidence: a.confidence ?? 0.8,
        })),
        highlights: pmHighlights.map((h) => ({
          startMs: h.startMs,
          endMs: h.endMs,
          label: h.label,
          rationale: h.rationale ?? undefined,
        })),
        summary: pm.title ?? '',
      });
    }

    // Also retrieve context from hybrid search for the master update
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

    await recordAICall({ feature: 'detect_changes', model: provider.name === 'gemini' ? 'gemini-2.5-flash' : 'qwen3:8b', latencyMs: chgMs, meetingId });

    // ── Step 14: Update master ──
    onProgress?.('updating_master');
    const existingMaster = await getLatestMaster(meeting.projectId);
    const { result: newMaster, ms: masterMs } = await timed(() =>
      provider.updateMaster(
        existingMaster?.content ?? '',
        currentEntities,
        priorContext,
      ),
    );

    await upsertFileVersion({
      projectId: meeting.projectId,
      kind: 'master',
      title: 'Master Document',
      content: newMaster,
    });

    await recordAICall({ feature: 'update_master', model: provider.name === 'gemini' ? 'gemini-2.5-flash' : 'qwen3:8b', latencyMs: masterMs, meetingId });

    // ── Step 15: PII redaction ──
    onProgress?.('redacting_pii');
    const redactedSummary = await provider.redactPII(detailedSummary);
    if (redactedSummary !== detailedSummary) {
      await upsertFileVersion({
        projectId: meeting.projectId,
        meetingId,
        kind: 'summary',
        title: `${meeting.title ?? 'Meeting'} — Summary`,
        content: redactedSummary,
      });
    }

    // ── Step 16-17: Mark ready ──
    await updateMeetingStatus(meetingId, 'ready', {
      durationSec: transcriptResult.durationMs
        ? Math.round(transcriptResult.durationMs / 1000)
        : undefined,
      recordedAt: new Date().toISOString(),
    });

    onProgress?.('ready');
  } catch (err) {
    console.error(`Pipeline failed for meeting ${meetingId}:`, err);
    await updateMeetingStatus(meetingId, 'failed');
    onProgress?.('failed', String(err));
    throw err;
  }
}
