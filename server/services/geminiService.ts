import { GoogleGenAI, Type } from '@google/genai';
import type { GeminiModelId } from '../../src/types/ai';

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    throw new GeminiServiceError(
      'GEMINI_API_KEY is not configured. Add it in Settings > Secrets to enable AI tools.',
      400,
      'API_KEY_MISSING'
    );
  }
  return new GoogleGenAI({
    apiKey: apiKey.trim(),
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export class GeminiServiceError extends Error {
  status: number;
  code: string;

  constructor(message: string, status = 500, code = 'GEMINI_ERROR') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function normalizeGeminiError(err: unknown): GeminiServiceError {
  if (err instanceof GeminiServiceError) return err;
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
    return new GeminiServiceError(
      'Rate limit or quota reached (429). Wait a moment, switch to Gemini 4 Hydrogen / 3.1 Flash Lite, or select a billing-enabled API key in Settings > Secrets.',
      429,
      'RESOURCE_EXHAUSTED'
    );
  }
  if (msg.includes('403') || msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID') || msg.includes('400')) {
    return new GeminiServiceError(
      `Gemini API authentication or parameter error: ${msg}. Verify GEMINI_API_KEY in Settings > Secrets.`,
      400,
      'API_KEY_INVALID'
    );
  }
  if (msg.includes('404') || msg.includes('NOT_FOUND')) {
    return new GeminiServiceError(
      `Selected Gemini model is unavailable (404). Try Gemini 4 Hydrogen.`,
      404,
      'MODEL_NOT_FOUND'
    );
  }
  if (msg.includes('abort') || msg.includes('AbortError')) {
    return new GeminiServiceError('AI request was cancelled by user.', 499, 'CANCELLED');
  }
  return new GeminiServiceError(msg || 'Unexpected Gemini API error.', 500, 'GEMINI_ERROR');
}

export async function testGeminiConnection(model: GeminiModelId): Promise<{
  ok: boolean;
  model: string;
  latencyMs: number;
  message: string;
}> {
  const ai = getGeminiClient();
  const start = Date.now();
  const response = await ai.models.generateContent({
    model,
    contents: 'Respond with exactly: ORBCut Ready',
  });
  const latencyMs = Date.now() - start;
  return {
    ok: true,
    model,
    latencyMs,
    message: (response.text ?? 'Connected').trim(),
  };
}

export async function generateStructuredEditingPlan(
  model: GeminiModelId,
  userPrompt: string,
  projectSummaryJson: string,
  frames: Array<{ timestamp: number; base64Jpeg: string }>,
  signal?: AbortSignal
): Promise<unknown> {
  const ai = getGeminiClient();

  const parts: Array<
    { text: string } | { inlineData: { mimeType: string; data: string } }
  > = [];

  for (const frame of frames) {
    parts.push({
      text: `Video keyframe at ${frame.timestamp.toFixed(2)}s:`,
    });
    parts.push({
      inlineData: {
        mimeType: 'image/jpeg',
        data: frame.base64Jpeg,
      },
    });
  }

  parts.push({
    text: `Project Timeline State:\n${projectSummaryJson}\n\nUser Instruction:\n${userPrompt}`,
  });

  const response = await ai.models.generateContent({
    model,
    contents: { parts },
    config: {
      abortSignal: signal,
      systemInstruction:
        'You are the ORBCut Studio timeline editing planner. Translate the user instruction and timeline context into validated structured JSON actions. Only reference existing clip_id values from the timeline state. Valid action types: split_clip, trim_clip, move_clip, delete_clip, add_text, set_clip_property, add_transition, apply_filter. Valid transitions: none, fade, dissolve, slide-left, wipe. Valid filter presets: none, cinematic-teal, monochrome-noir, warm-analog, crisp-daylight, vivid-studio.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          summary: { type: Type.STRING },
          actions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                type: { type: Type.STRING },
                clip_id: { type: Type.STRING },
                timestamp: { type: Type.NUMBER },
                new_start_time: { type: Type.NUMBER },
                new_duration: { type: Type.NUMBER },
                start_time: { type: Type.NUMBER },
                track_id: { type: Type.STRING },
                text: { type: Type.STRING },
                duration: { type: Type.NUMBER },
                font_size: { type: Type.NUMBER },
                color: { type: Type.STRING },
                opacity: { type: Type.NUMBER },
                scale: { type: Type.NUMBER },
                speed: { type: Type.NUMBER },
                volume: { type: Type.NUMBER },
                edge: { type: Type.STRING },
                transition: { type: Type.STRING },
                preset: { type: Type.STRING },
                reason: { type: Type.STRING },
              },
              required: ['type'],
            },
          },
        },
        required: ['summary', 'actions'],
      },
    },
  });

  return JSON.parse((response.text ?? '{}').trim());
}

export async function analyzeVideoScenes(
  model: GeminiModelId,
  projectSummaryJson: string,
  frames: Array<{ timestamp: number; base64Jpeg: string }>,
  signal?: AbortSignal
): Promise<unknown> {
  const ai = getGeminiClient();
  const parts: Array<
    { text: string } | { inlineData: { mimeType: string; data: string } }
  > = [];

  for (const frame of frames) {
    parts.push({ text: `Keyframe at ${frame.timestamp.toFixed(2)}s:` });
    parts.push({
      inlineData: {
        mimeType: 'image/jpeg',
        data: frame.base64Jpeg,
      },
    });
  }

  parts.push({
    text: `Analyze this video project and detect key moments, scene descriptions, and practical editing suggestions:\n${projectSummaryJson}`,
  });

  const response = await ai.models.generateContent({
    model,
    contents: { parts },
    config: {
      abortSignal: signal,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          summary: { type: Type.STRING },
          moments: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                timestamp: { type: Type.NUMBER },
                label: { type: Type.STRING },
                description: { type: Type.STRING },
                suggestedAction: { type: Type.STRING },
              },
              required: ['timestamp', 'label', 'description', 'suggestedAction'],
            },
          },
          suggestions: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
        required: ['summary', 'moments', 'suggestions'],
      },
    },
  });

  return JSON.parse((response.text ?? '{}').trim());
}

export async function generateProjectMetadata(
  model: GeminiModelId,
  projectSummaryJson: string,
  frames: Array<{ timestamp: number; base64Jpeg: string }>,
  signal?: AbortSignal
): Promise<unknown> {
  const ai = getGeminiClient();
  const parts: Array<
    { text: string } | { inlineData: { mimeType: string; data: string } }
  > = [];

  for (const frame of frames.slice(0, 3)) {
    parts.push({
      inlineData: {
        mimeType: 'image/jpeg',
        data: frame.base64Jpeg,
      },
    });
  }

  parts.push({
    text: `Generate 3 compelling titles, a concise video description, and relevant tags for this edited project:\n${projectSummaryJson}`,
  });

  const response = await ai.models.generateContent({
    model,
    contents: { parts },
    config: {
      abortSignal: signal,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          titles: { type: Type.ARRAY, items: { type: Type.STRING } },
          description: { type: Type.STRING },
          tags: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: ['titles', 'description', 'tags'],
      },
    },
  });

  return JSON.parse((response.text ?? '{}').trim());
}

export async function generateOrTranslateCaptions(
  model: GeminiModelId,
  projectSummaryJson: string,
  targetLanguage: string,
  existingCaptionsJson: string,
  signal?: AbortSignal
): Promise<unknown> {
  const ai = getGeminiClient();
  const response = await ai.models.generateContent({
    model,
    contents: `Generate or translate concise timed captions in ${targetLanguage} for this timeline.\nProject:\n${projectSummaryJson}\nExisting Captions:\n${existingCaptionsJson}`,
    config: {
      abortSignal: signal,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          language: { type: Type.STRING },
          cues: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                startTime: { type: Type.NUMBER },
                endTime: { type: Type.NUMBER },
                text: { type: Type.STRING },
              },
              required: ['startTime', 'endTime', 'text'],
            },
          },
        },
        required: ['language', 'cues'],
      },
    },
  });

  return JSON.parse((response.text ?? '{}').trim());
}
