export interface TranscriptSegment {
  id: string;
  startMs: number;
  endMs: number;
  speaker: string;
  text: string;
  confidence?: number;
}

export interface TranscriptResult {
  segments: TranscriptSegment[];
  language?: string;
  durationMs?: number;
}

export interface Citation {
  segmentId: string;
  startMs: number;
  endMs: number;
}

export interface ExtractedDecision {
  statement: string;
  rationale?: string;
  dissenters?: string[];
  citations: Citation[];
  confidence: number;
}

export interface ExtractedActionItem {
  title: string;
  ownerSpeaker?: string;
  dueDate?: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  evidence: { quote: string; segmentId: string; startMs: number };
  confidence: number;
}

export interface ExtractedHighlight {
  startMs: number;
  endMs: number;
  label: string;
  rationale?: string;
}

export interface InsightsResult {
  decisions: ExtractedDecision[];
  actionItems: ExtractedActionItem[];
  highlights: ExtractedHighlight[];
}

export interface ExtractedBlocker {
  description: string;
  owner?: string;
  isNew: boolean; // true = new blocker, false = existing blocker re-mentioned
  existingBlockerId?: string;
}

export interface DetectedChange {
  kind:
    | 'new_decision'
    | 'modified_decision'
    | 'reversed_decision'
    | 'resolved_blocker'
    | 'repeated_issue';
  entityType: string;
  entityId: string;
  description: string;
  beforeSnapshot?: string;
  afterSnapshot?: string;
}

export interface MeetingEntities {
  decisions: ExtractedDecision[];
  actionItems: ExtractedActionItem[];
  highlights: ExtractedHighlight[];
  summary?: string;
}

export interface ChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

export interface AIProvider {
  readonly name: string;

  // --- Capture ---
  transcribe(audio: Buffer, mimeType: string): Promise<TranscriptResult>;
  redactPII(text: string): Promise<string>;

  // --- Understand ---
  extractDecisions(segments: TranscriptSegment[]): Promise<ExtractedDecision[]>;
  extractActionItems(
    segments: TranscriptSegment[],
    speakers: string[],
  ): Promise<ExtractedActionItem[]>;
  extractHighlights(segments: TranscriptSegment[]): Promise<ExtractedHighlight[]>;
  classifyTopics(segments: TranscriptSegment[]): Promise<string[]>;
  summarize(
    segments: TranscriptSegment[],
    flavor: 'short' | 'detailed' | 'bullet' | 'executive',
  ): Promise<string>;

  // --- Track ---
  detectChanges(
    current: MeetingEntities,
    prior: MeetingEntities[],
  ): Promise<DetectedChange[]>;
  detectBlockers(
    segments: TranscriptSegment[],
    existingBlockers: Array<{ id: string; description: string }>,
  ): Promise<ExtractedBlocker[]>;
  updateMaster(
    oldMaster: string,
    newEntities: MeetingEntities,
    context: string[],
  ): Promise<string>;

  // --- Retrieve ---
  embed(texts: string[]): Promise<number[][]>;
  chat(messages: ChatMessage[], context: string[]): ReadableStream<string>;
  generateRecap(
    entities: MeetingEntities,
    tone?: string,
  ): Promise<string>;
}
