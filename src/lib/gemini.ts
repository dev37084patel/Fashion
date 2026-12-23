import { GoogleGenAI } from '@google/genai';

export const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

export function hasGeminiKey(): boolean {
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 5);
}

export function extractAiError(error: unknown): { status: number; message: string } {
  const err = error as { status?: number; message?: string } | undefined;
  const rawMessage = err?.message ?? 'AI request failed.';
  if (rawMessage.includes('API_KEY_INVALID') || rawMessage.includes('PERMISSION_DENIED') || err?.status === 403) {
    return {
      status: 403,
      message: 'Please check your GEMINI_API_KEY in Settings > Secrets and try again.',
    };
  }
  if (rawMessage.includes('RESOURCE_EXHAUSTED') || err?.status === 429) {
    return {
      status: 429,
      message: 'AI quota reached for this model. Switching to a billing-enabled key in Settings > Secrets increases quota.',
    };
  }
  if (rawMessage.includes('NOT_FOUND') || err?.status === 404) {
    return {
      status: 404,
      message: 'The requested Gemini model is unavailable right now. Please try again later.',
    };
  }
  return {
    status: 500,
    message: rawMessage.slice(0, 220),
  };
}
