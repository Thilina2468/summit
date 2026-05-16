import { getAIProvider } from '@/lib/ai';
import type { MeetingEntities } from '@/lib/ai';
import { getStorageProvider } from '@/lib/storage';
import { bulkInsertSegments, getSegmentsByMeeting, updateSegmentEmbedding } from '@/db/queries/segments';
import { updateMeetingStatus, getMeeting } from '@/db/queries/meetings';
import { upsertSpeaker } from '@/db/queries/speakers';
import { findOrCreateTopic, linkMeetingTopic } from '@/db/queries/topics';
import { insertDecision } from '@/db/queries/decisions';
import { insertActionItem } from '@/db/queries/action-items';
import { insertHighlight } from '@/db/queries/highlights';
import { insertBlocker, listOpenBlockers, resolveBlocker } from '@/db/queries/blockers';
import { insertChange } from '@/db/queries/changes';
import { upsertFileVersion, getLatestMaster } from '@/db/queries/files';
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

    // Step 1-2: Transcription
    onProgress?.('transcribing');
    let transcriptResult;
    if (meeting.audioKey) {
      const audio = await storage.get(meeting.audioKey);
      transcriptResult = await provider.transcribe(audio, 'audio/webm');
    } else {
      // No audio — use fixture for dev
      transcriptResult = await provider.transcribe(Buffer.alloc(0), 'audio/webm');
    }

    // Assign IDs and insert segments
    const segments = transcriptResult.segments.map((s) => ({
      ...s,
      id: s.id || segmentId(),
      meetingId,
      confidence: s.confidence ?? null,
      embedding: null as string | null,
    }));

    await bulkInsertSegments(segments);

    // Step 3: Speaker stats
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

    // Step 4: Embeddings
    onProgress?.('embedding');
    const texts = segments.map((s) => s.text);
    const embeddings = await provider.embed(texts);

    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i]!;
      const vec = embeddings[i];
      if (vec) {
        await updateSegmentEmbedding(seg.id, JSON.stringify(vec));
      }
    }

    // Step 5: Topic classification
    onProgress?.('classifying');
    const topicNames = await provider.classifyTopics(segments);
    for (const name of topicNames) {
      const topicId = await findOrCreateTopic(meeting.projectId, name);
      await linkMeetingTopic(meetingId, topicId);
    }

    const speakers = [...speakerStats.keys()];

    // Step 6: Decision extraction
    onProgress?.('extracting_decisions');
    const decisions = await provider.extractDecisions(segments);
    for (const d of decisions) {
      await insertDecision({
        id: decisionId(),
        meetingId,
        statement: d.statement,
        rationale: d.rationale,
        dissenters: d.dissenters ? JSON.stringify(d.dissenters) : null,
        citations: JSON.stringify(d.citations),
        confidence: d.confidence,
      });
    }

    // Step 7: Action item extraction
    onProgress?.('extracting_actions');
    const actionItems = await provider.extractActionItems(segments, speakers);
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

    // Step 8: Highlight extraction
    onProgress?.('extracting_highlights');
    const highlights = await provider.extractHighlights(segments);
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

    // Step 9: Blocker detection
    onProgress?.('detecting_blockers');
    const openBlockers = await listOpenBlockers(meeting.projectId);
    const detectedBlockers = await provider.detectBlockers(
      segments,
      openBlockers.map((b) => ({ id: b.id, description: b.description })),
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
      } else if (b.existingBlockerId) {
        // Re-mentioned existing blocker — no action needed unless resolved
      }
    }

    // Step 10-11: Summarization
    onProgress?.('summarizing');
    const detailedSummary = await provider.summarize(segments, 'detailed');
    const shortSummary = await provider.summarize(segments, 'short');

    await upsertFileVersion({
      projectId: meeting.projectId,
      meetingId,
      kind: 'summary',
      title: `${meeting.title ?? 'Meeting'} — Summary`,
      content: detailedSummary,
    });

    // Step 12-13: Change detection
    onProgress?.('detecting_changes');
    const currentEntities: MeetingEntities = {
      decisions,
      actionItems,
      highlights,
      summary: shortSummary,
    };

    // Retrieve context from prior meetings
    const priorSegments = await hybridSearch(meeting.projectId, shortSummary, 5);
    const priorContext = formatContext(priorSegments);

    const detectedChanges = await provider.detectChanges(currentEntities, []);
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

    // Step 14: Update master
    onProgress?.('updating_master');
    const existingMaster = await getLatestMaster(meeting.projectId);
    const newMaster = await provider.updateMaster(
      existingMaster?.content ?? '',
      currentEntities,
      priorContext,
    );

    await upsertFileVersion({
      projectId: meeting.projectId,
      kind: 'master',
      title: 'Master Document',
      content: newMaster,
    });

    // Step 15: PII redaction (light pass)
    onProgress?.('redacting_pii');
    // PII redaction runs on the stored summary — update if anything changed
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

    // Step 16-17: Mark ready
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
