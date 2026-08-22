import { config } from '@/lib/config';
import { detectLanguage } from '@/lib/language-detector';
import type { TTSResult } from './types';

/**
 * Cartesia Sonic TTS. Solo síntesis; no ASR ni LLM.
 * Docs: POST https://api.cartesia.ai/tts/bytes
 */
export async function cartesiaTTS(text: string): Promise<TTSResult> {
  const language = detectLanguage(text);
  const apiKey = config.tts.cartesia.apiKey();

  const response = await fetch('https://api.cartesia.ai/tts/bytes', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'X-API-Key': apiKey,
      'Cartesia-Version': '2026-08-14',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model_id: config.tts.cartesia.model,
      transcript: text,
      voice: { id: config.tts.cartesia.voiceId },
      language,
      output_format: {
        container: 'mp3',
        sample_rate: 44100,
        bit_rate: 128000,
      },
    }),
  });

  if (!response.ok) {
    throw new Error(`Cartesia Sonic TTS failed (${response.status}): ${await response.text()}`);
  }

  return {
    audio: await response.arrayBuffer(),
    mimeType: response.headers.get('content-type') || 'audio/mpeg',
  };
}
