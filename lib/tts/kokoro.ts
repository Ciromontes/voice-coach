import { config } from '@/lib/config';
import { detectLanguage } from '@/lib/language-detector';
import type { TTSResult } from './types';

/**
 * Kokoro TTS vía fal.ai. Solo síntesis; no ASR ni LLM.
 * Inglés: fal-ai/kokoro. Español: fal-ai/kokoro/spanish.
 */
export async function kokoroTTS(text: string): Promise<TTSResult> {
  const language = detectLanguage(text);
  const endpoint =
    language === 'es'
      ? 'https://fal.run/fal-ai/kokoro/spanish'
      : 'https://fal.run/fal-ai/kokoro';
  const voice = language === 'es' ? config.tts.fal.spanishVoice : config.tts.fal.englishVoice;

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Key ${config.tts.fal.apiKey()}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      prompt: text,
      voice,
      speed: 1,
    }),
  });

  if (!response.ok) {
    throw new Error(`Kokoro/fal.ai TTS failed (${response.status}): ${await response.text()}`);
  }

  const data = (await response.json()) as {
    audio?: { url?: string };
    audio_url?: string;
  };
  const audioUrl = data.audio?.url ?? data.audio_url;
  if (!audioUrl) {
    throw new Error('Kokoro/fal.ai TTS no devolvió URL de audio');
  }

  const audioResponse = await fetch(audioUrl);
  if (!audioResponse.ok) {
    throw new Error(`Kokoro/fal.ai audio download failed (${audioResponse.status})`);
  }

  return {
    audio: await audioResponse.arrayBuffer(),
    mimeType: audioResponse.headers.get('content-type') || 'audio/wav',
  };
}
