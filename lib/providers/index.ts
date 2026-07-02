import { openaiCascadeProvider } from './openai-cascade';
import { nvidiaCascadeProvider } from './nvidia-cascade';
import { createRealtimeSession } from './openai-realtime';
import type { CascadeProvider, ProviderId } from './types';

export { createRealtimeSession };
export type { ProviderId, CascadeProvider, ChatMessage, SessionInit } from './types';

/**
 * Único punto de entrada para obtener un proveedor en modo cascada.
 * app/api/cascade/route.ts llama a esto — nunca debe importar
 * openai-cascade.ts o nvidia-cascade.ts directamente.
 */
export function getCascadeProvider(id: 'openai-cascade' | 'nvidia-cascade'): CascadeProvider {
  switch (id) {
    case 'openai-cascade':
      return openaiCascadeProvider;
    case 'nvidia-cascade':
      return nvidiaCascadeProvider;
    default: {
      const _exhaustive: never = id;
      throw new Error(`Proveedor cascada desconocido: ${_exhaustive}`);
    }
  }
}

export function isValidProviderId(value: string): value is ProviderId {
  return value === 'openai-realtime' || value === 'openai-cascade' || value === 'nvidia-cascade';
}
