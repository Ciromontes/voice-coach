import { config } from '@/lib/config';
import type { TTSResult } from './types';

/**
 * Fish Audio TTS. Solo síntesis; no ASR ni LLM.
 * Docs: POST https://api.fish.audio/v1/tts
 */
export async function fishAudioTTS(text: string): Promise<TTSResult> {
  const apiKey = config.tts.fishAudio.apiKey();
  const model = config.tts.fishAudio.model;
  const voiceId = config.tts.fishAudio.voiceId;

  const body: Record<string, unknown> = {
    text,
    format: 'mp3',
    mp3_bitrate: 128,
    latency: 'normal',
    normalize: true,
  };
  if (voiceId) {
    body.reference_id = voiceId;
  }

  const response = await fetch('https://api.fish.audio/v1/tts', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      model,
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    throw new Error(`Fish Audio TTS failed (${response.status}): ${await response.text()}`);
  }

  return {
    audio: await response.arrayBuffer(),
    mimeType: response.headers.get('content-type') || 'audio/mpeg',
  };
}
