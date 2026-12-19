// Interfaz común que hace intercambiables los proveedores.
// Ver docs/arquitectura.md sección 2.1 ("VoiceCoachProvider") para el diseño completo.

export type ProviderId = 'openai-realtime' | 'openai-cascade' | 'nvidia-cascade';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

/** Resultado de abrir una sesión Realtime (solo aplica a openai-realtime). */
export interface RealtimeSessionInit {
  mode: 'realtime';
  provider: 'openai-realtime';
  clientSecret: string;
  expiresAt: string; // ISO timestamp
  model: string;
}

/** Resultado de abrir una sesión en modo cascada (openai-cascade | nvidia-cascade). */
export interface CascadeSessionInit {
  mode: 'cascade';
  provider: 'openai-cascade' | 'nvidia-cascade';
  sessionToken: string; // token firmado, ver lib/session-token.ts
  expiresAt: string;
}

export type SessionInit = RealtimeSessionInit | CascadeSessionInit;

/**
 * Todo proveedor en modo cascada implementa estos tres pasos.
 * openai-cascade y nvidia-cascade son intercambiables porque ambos cumplen esta interfaz,
 * aunque las llamadas HTTP por debajo sean a APIs distintas.
 */
export type TTSProvider = 'nvidia' | 'elevenlabs' | 'gemini';

export interface CascadeProvider {
  /** Paso 1: audio del usuario -> texto transcrito. */
  transcribe(audio: ArrayBuffer, mimeType: string): Promise<string>;

  /** Paso 2: historial de conversación -> texto de respuesta del coach. */
  respond(messages: ChatMessage[], instructions?: string): Promise<string>;

  /** Paso 3: texto de respuesta -> audio (bytes, típicamente mp3/wav). */
  speak(text: string, ttsProvider?: TTSProvider): Promise<ArrayBuffer>;
}
