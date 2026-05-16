import type { AIProvider } from "./provider";
import { env } from "@/lib/env";

let _provider: AIProvider | null = null;

export function getAIProvider(): AIProvider {
  if (_provider) return _provider;

  if (env.AI_PROVIDER === "groq") {
    const { GroqProvider } = require("./groq-provider") as typeof import("./groq-provider");
    _provider = new GroqProvider();
  } else if (env.AI_PROVIDER === "gemini") {
    const { GeminiProvider } = require("./gemini-provider") as typeof import("./gemini-provider");
    _provider = new GeminiProvider();
  } else {
    const { OllamaProvider } = require("./ollama-provider") as typeof import("./ollama-provider");
    _provider = new OllamaProvider();
  }

  console.log(`🤖 AI Provider: ${_provider.name}`);
  return _provider;
}

export type { AIProvider } from "./provider";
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
} from "./provider";
