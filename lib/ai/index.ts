import type { AIProvider } from './provider';
import { OllamaProvider } from './ollama-provider';
import { GeminiProvider } from './gemini-provider';
import { env } from '@/lib/env';

let _provider: AIProvider | null = null;

export function getAIProvider(): AIProvider {
  if (_provider) return _provider;

  if (env.AI_PROVIDER === 'gemini') {
    _provider = new GeminiProvider();
  } else {
    _provider = new OllamaProvider();
  }

  return _provider;
}

export type { AIProvider } from './provider';
export type {
  TranscriptResult,
  TranscriptSegment,
  ExtractedDecision,
  ExtractedActionItem,
  ExtractedHighlight,
  ExtractedBlocker,
  DetectedChange,
  MeetingEntities,
  ChatMessage,
  InsightsResult,
  Citation,
} from './provider';
