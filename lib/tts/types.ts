export type BenchmarkTTSEngine = 'fish-audio' | 'deepgram' | 'cartesia' | 'kokoro';

export type TTSEngineId = 'cascade' | BenchmarkTTSEngine | 'gemini';

export interface TTSResult {
  audio: ArrayBuffer;
  mimeType: string;
}
