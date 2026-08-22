import { config } from '@/lib/config';
import { detectLanguage } from '@/lib/language-detector';
import type { TTSResult } from './types';

/**
 * Deepgram Aura-2 TTS. Solo síntesis; no ASR ni LLM.
 * Docs: POST https://api.deepgram.com/v1/speak?model=aura-2-...
 */
export async function deepgramTTS(text: string): Promise<TTSResult> {
  const language = detectLanguage(text);
  const model =
    language === 'es' ? config.tts.deepgram.spanishModel : config.tts.deepgram.englishModel;

  const url = new URL('https://api.deepgram.com/v1/speak');
  url.searchParams.set('model', model);

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Token ${config.tts.deepgram.apiKey()}`,
      'Content-Type': 'application/json',
      Accept: 'audio/mpeg',
    },
    body: JSON.stringify({ text }),
  });

  if (!response.ok) {
    throw new Error(`Deepgram Aura-2 TTS failed (${response.status}): ${await response.text()}`);
  }

  return {
    audio: await response.arrayBuffer(),
    mimeType: response.headers.get('content-type') || 'audio/mpeg',
  };
}
