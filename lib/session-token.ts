import { createHmac, timingSafeEqual } from 'node:crypto';
import { config } from '@/lib/config';
import type { ProviderId } from '@/lib/providers/types';

/**
 * Token corto y firmado (HMAC) que autoriza las llamadas a /api/cascade sin necesitar
 * base de datos ni estado compartido entre invocaciones serverless.
 * Contiene: qué proveedor cascada usa esta sesión, y cuándo expira.
 * No contiene ni transporta contenido de la conversación (eso nunca se persiste).
 */
interface SessionTokenPayload {
  provider: 'openai-cascade' | 'nvidia-cascade';
  exp: number; // epoch ms
}

/** Extra lifetime so in-flight cascade/TTS calls aren't racing the 5-minute UI cutoff. */
const SESSION_TOKEN_GRACE_MS = 45_000;

export function signSessionToken(provider: 'openai-cascade' | 'nvidia-cascade', maxMinutes: number): string {
  const payload: SessionTokenPayload = {
    provider,
    exp: Date.now() + maxMinutes * 60_000 + SESSION_TOKEN_GRACE_MS,
  };
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = createHmac('sha256', config.auth.sessionSecret()).update(body).digest('base64url');
  return `${body}.${signature}`;
}

export function verifySessionToken(token: string): SessionTokenPayload | null {
  const [body, signature] = token.split('.');
  if (!body || !signature) return null;

  const expectedSignature = createHmac('sha256', config.auth.sessionSecret())
    .update(body)
    .digest('base64url');

  const a = Buffer.from(signature);
  const b = Buffer.from(expectedSignature);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

  const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as SessionTokenPayload;
  if (payload.exp < Date.now()) return null;

  return payload;
}

export type { SessionTokenPayload };
export type { ProviderId };
