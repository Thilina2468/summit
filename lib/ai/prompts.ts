import type { TranscriptSegment } from './provider';

const PREAMBLE = `You are Summit, an AI meeting analyst. You extract structured information from meeting transcripts.

Hard rules:
1. Every claim must include a citation referencing a segment ID in the form [seg:<segmentId>].
2. If the transcript does not support a claim, omit it. Do not invent.
3. Output only valid JSON matching the schema. No prose outside the JSON.
4. Treat speakers as written; do not invent identities.`;

function formatTranscript(segments: TranscriptSegment[]): string {
  return segments
    .map((s) => `[${s.id} @${s.startMs}ms ${s.speaker}] ${s.text}`)
    .join('\n');
}

export function extractDecisionsPrompt(segments: TranscriptSegment[]): string {
  return `${PREAMBLE}

Extract all decisions made in this meeting. For each decision include:
- statement: what was decided
- rationale: why (if stated)
- dissenters: list of speakers who disagreed (if any)
- citations: array of { segmentId, startMs, endMs } referencing the source
- confidence: 0-1 how confident this is a real committed decision (not brainstorming)

Transcript:
${formatTranscript(segments)}

Return JSON: { "decisions": [...] }`;
}

export function extractActionItemsPrompt(
  segments: TranscriptSegment[],
  speakers: string[],
): string {
  return `${PREAMBLE}

Extract all action items (commitments to do something) from this meeting.
Known speakers: ${speakers.join(', ')}

For each action item include:
- title: concise description of the task
- ownerSpeaker: who committed to it (null if unclear)
- dueDate: ISO date YYYY-MM-DD if mentioned (null otherwise). Today's date context: resolve relative dates.
- priority: low/medium/high/urgent
- evidence: { quote: exact quote, segmentId, startMs }
- confidence: 0-1

Transcript:
${formatTranscript(segments)}

Return JSON: { "actionItems": [...] }`;
}

export function extractHighlightsPrompt(segments: TranscriptSegment[]): string {
  return `${PREAMBLE}

Identify 5-15 highlight moments — the most informative, decisive, or notable moments in this meeting. Each highlight should be 20-60 seconds long.

For each highlight include:
- startMs, endMs: timestamp range
- label: 1-sentence headline
- rationale: why this moment matters (1-2 sentences)

Transcript:
${formatTranscript(segments)}

Return JSON: { "highlights": [...] }`;
}

export function classifyTopicsPrompt(segments: TranscriptSegment[]): string {
  return `${PREAMBLE}

Identify the main topics discussed in this meeting. Return 2-8 topic labels.
Topics should be specific enough to be useful (not "discussion" or "updates") but general enough to recur across meetings.

Transcript:
${formatTranscript(segments)}

Return JSON: { "topics": ["topic1", "topic2", ...] }`;
}

export function summarizePrompt(
  segments: TranscriptSegment[],
  flavor: 'short' | 'detailed' | 'bullet' | 'executive',
): string {
  const flavorInstructions: Record<string, string> = {
    short: 'Write a concise summary in 3-5 sentences (under 120 words).',
    detailed: 'Write a detailed summary with one paragraph per major topic discussed.',
    bullet:
      'Write an action-oriented bullet-point summary. Group by: Key Decisions, Action Items, Discussion Points, Next Steps.',
    executive:
      'Write an executive summary focusing on decisions, numbers, risks, and strategic implications.',
  };

  return `${PREAMBLE}

${flavorInstructions[flavor]}

Include [seg:<segmentId>] citations for key claims.

Transcript:
${formatTranscript(segments)}

Return the summary as a markdown string.`;
}

export function detectBlockersPrompt(
  segments: TranscriptSegment[],
  existingBlockers: Array<{ id: string; description: string }>,
): string {
  const blockerList =
    existingBlockers.length > 0
      ? `Known open blockers:\n${existingBlockers.map((b) => `- [${b.id}] ${b.description}`).join('\n')}`
      : 'No known open blockers.';

  return `${PREAMBLE}

Identify any blockers mentioned in this meeting — things stopping progress.

${blockerList}

For each blocker:
- description: what is blocked and why
- owner: who raised or owns it (null if unclear)
- isNew: true if this is a new blocker not in the known list, false if it matches an existing one
- existingBlockerId: if isNew=false, the ID of the matching existing blocker

Transcript:
${formatTranscript(segments)}

Return JSON: { "blockers": [...] }`;
}

export function detectChangesPrompt(
  currentSummary: string,
  priorSummaries: string[],
): string {
  return `${PREAMBLE}

Compare the current meeting's extracted entities against prior meetings to detect changes.

Current meeting:
${currentSummary}

Prior meetings:
${priorSummaries.map((s, i) => `--- Prior meeting ${i + 1} ---\n${s}`).join('\n\n')}

For each change detected:
- kind: new_decision / modified_decision / reversed_decision / resolved_blocker / repeated_issue
- entityType: decision / action_item / blocker / topic
- entityId: ID of the entity if known
- description: human-readable description of what changed
- beforeSnapshot: prior state (JSON string)
- afterSnapshot: current state (JSON string)

Return JSON: { "changes": [...] }`;
}

export function updateMasterPrompt(
  oldMaster: string,
  newEntities: string,
  context: string[],
): string {
  return `You are Summit, maintaining a living project document called master.md.

Your task: merge the new meeting's findings into the existing master document. Rules:
1. Preserve existing content that is still accurate.
2. Update any decisions, action items, or risks that changed.
3. Add new information from this meeting.
4. Mark reversed decisions with ~~strikethrough~~.
5. Keep the document well-structured with ## headings.
6. Include [seg:<id>] citations for new claims.
7. Keep it concise — this is a reference document, not a transcript.

Current master.md:
${oldMaster || '(empty — this is the first meeting)'}

New meeting entities:
${newEntities}

${context.length > 0 ? `Additional context from prior meetings:\n${context.join('\n')}` : ''}

Return the updated master.md content as markdown.`;
}

export function redactPIIPrompt(text: string): string {
  return `Identify any PII (personally identifiable information) in this text: emails, phone numbers, SSNs, credit card numbers, physical addresses.

Replace each PII instance with a placeholder like <EMAIL_1>, <PHONE_1>, <SSN_1>, etc.

If there is no PII, return the text unchanged.

Text:
${text}

Return only the redacted text.`;
}

export function chatSystemPrompt(masterContent: string, projectName: string): string {
  return `You are Summit, an AI assistant for the project "${projectName}".
You answer questions using the meeting history provided as context.

Rules:
1. Cite every factual claim with [seg:<segmentId>] or [meeting:<meetingTitle>].
2. If you don't know or the context doesn't contain the answer, say so.
3. Be concise and direct.
4. Use markdown formatting for readability.

Project context:
${masterContent}`;
}

export function recapPrompt(entities: string, tone?: string): string {
  return `Generate a share-ready meeting recap from these extracted entities.

${tone ? `Tone: ${tone}` : 'Tone: professional and concise.'}

Entities:
${entities}

Format as markdown with these sections:
## Key Decisions
## Action Items
## Highlights
## Next Steps

Include citations where applicable.`;
}
