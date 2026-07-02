import { config, COACH_SYSTEM_PROMPT } from '@/lib/config';
import type { RealtimeSessionInit } from './types';

/**
 * Pide a OpenAI un client_secret efímero para la Realtime API.
 * El frontend usa ese client_secret para conectarse DIRECTO a OpenAI vía WebRTC/WebSocket
 * — la API key real (OPENAI_API_KEY) nunca sale de este backend.
 *
 * Ver docs/arquitectura.md sección 1.1 y 5 para el flujo completo y por qué este patrón
 * es el correcto para no exponer la key permanente.
 */
export async function createRealtimeSession(): Promise<RealtimeSessionInit> {
  const response = await fetch(`${config.openai.baseUrl}/realtime/sessions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.openai.apiKey()}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: config.openai.realtimeModel,
      instructions: COACH_SYSTEM_PROMPT,
      // TODO: revisar en la documentación vigente de OpenAI si conviene fijar aquí
      // también voice, modalities, o parámetros de VAD (turn_detection) por defecto,
      // o dejarlo a criterio del cliente vía session.update una vez conectado.
    }),
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`OpenAI Realtime session creation failed (${response.status}): ${errorBody}`);
  }

  const data = await response.json();

  // TODO: confirmar la forma exacta de la respuesta contra la documentación vigente
  // (client_secret puede venir como objeto { value, expires_at } en vez de string plano).
  return {
    mode: 'realtime',
    provider: 'openai-realtime',
    clientSecret: data.client_secret?.value ?? data.client_secret,
    expiresAt: data.client_secret?.expires_at ?? new Date(Date.now() + 5 * 60_000).toISOString(),
    model: config.openai.realtimeModel,
  };
}
