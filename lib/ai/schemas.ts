import { z } from 'zod';

export const CitationSchema = z.object({
  segmentId: z.string(),
  startMs: z.number().int().nonnegative(),
  endMs: z.number().int().nonnegative(),
});

export const TranscriptSegmentSchema = z.object({
  startMs: z.number().int().nonnegative(),
  endMs: z.number().int().nonnegative(),
  speaker: z.string(),
  text: z.string(),
  confidence: z.number().min(0).max(1).optional(),
});

export const TranscriptResultSchema = z.object({
  segments: z.array(TranscriptSegmentSchema),
  language: z.string().optional(),
  durationMs: z.number().optional(),
});

export const DecisionSchema = z.object({
  statement: z.string().min(5),
  rationale: z.string().optional(),
  dissenters: z.array(z.string()).optional(),
  citations: z.array(CitationSchema).min(1),
  confidence: z.number().min(0).max(1),
});

export const ActionItemSchema = z.object({
  title: z.string().min(3),
  ownerSpeaker: z.string().nullable().optional(),
  dueDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
  priority: z.enum(['low', 'medium', 'high', 'urgent']),
  evidence: z.object({
    quote: z.string(),
    segmentId: z.string(),
    startMs: z.number().int().nonnegative(),
  }),
  confidence: z.number().min(0).max(1),
});

export const HighlightSchema = z.object({
  startMs: z.number().int().nonnegative(),
  endMs: z.number().int().nonnegative(),
  label: z.string().min(3),
  rationale: z.string().optional(),
});

export const InsightsResultSchema = z.object({
  decisions: z.array(DecisionSchema),
  actionItems: z.array(ActionItemSchema),
  highlights: z.array(HighlightSchema),
});

export const BlockerSchema = z.object({
  description: z.string().min(5),
  owner: z.string().nullable().optional(),
  isNew: z.boolean(),
  existingBlockerId: z.string().nullable().optional(),
});

export const ChangeSchema = z.object({
  kind: z.enum([
    'new_decision',
    'modified_decision',
    'reversed_decision',
    'resolved_blocker',
    'repeated_issue',
  ]),
  entityType: z.string(),
  entityId: z.string(),
  description: z.string(),
  beforeSnapshot: z.string().nullable().optional(),
  afterSnapshot: z.string().nullable().optional(),
});

export const TopicTagsSchema = z.object({
  topics: z.array(z.string().min(2).max(50)).max(10),
});
