import { cartesiaTTS } from './cartesia';
import { deepgramTTS } from './deepgram';
import { fishAudioTTS } from './fishAudio';
import { kokoroTTS } from './kokoro';
import type { BenchmarkTTSEngine, TTSResult } from './types';

export type { BenchmarkTTSEngine, TTSEngineId, TTSResult } from './types';

export function isBenchmarkTTSEngine(value: string): value is BenchmarkTTSEngine {
  return (
    value === 'fish-audio' ||
    value === 'deepgram' ||
    value === 'cartesia' ||
    value === 'kokoro'
  );
}

export async function synthesizeBenchmarkTTS(
  engine: BenchmarkTTSEngine,
  text: string,
): Promise<TTSResult> {
  switch (engine) {
    case 'fish-audio':
      return fishAudioTTS(text);
    case 'deepgram':
      return deepgramTTS(text);
    case 'cartesia':
      return cartesiaTTS(text);
    case 'kokoro':
      return kokoroTTS(text);
    default: {
      const _exhaustive: never = engine;
      throw new Error(`Motor TTS desconocido: ${_exhaustive}`);
    }
  }
}
