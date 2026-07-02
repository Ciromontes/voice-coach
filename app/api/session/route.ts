import { NextRequest, NextResponse } from 'next/server';
import { timingSafeEqual } from 'node:crypto';
import { config } from '@/lib/config';
import { createRealtimeSession, isValidProviderId, type ProviderId } from '@/lib/providers';
import { signSessionToken } from '@/lib/session-token';

// TODO: reemplazar por rate limiting real (por IP) antes de compartir la URL con nadie.
// Placeholder simple para dejar el punto de extensión marcado.
function checkRateLimit(_req: NextRequest): boolean {
  return true;
}

function passwordMatches(candidate: string): boolean {
  const expected = config.auth.appPassword();
  const a = Buffer.from(candidate);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(req: NextRequest) {
  if (!checkRateLimit(req)) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  }

  const body = await req.json().catch(() => null);
  const password: unknown = body?.password;
  const provider: unknown = body?.provider;

  if (typeof password !== 'string' || !passwordMatches(password)) {
    return NextResponse.json({ error: 'invalid_password' }, { status: 401 });
  }

  if (typeof provider !== 'string' || !isValidProviderId(provider)) {
    return NextResponse.json({ error: 'invalid_provider' }, { status: 400 });
  }

  const providerId = provider as ProviderId;

  if (providerId === 'openai-realtime') {
    const session = await createRealtimeSession();
    return NextResponse.json(session);
  }

  // openai-cascade | nvidia-cascade: no hace falta llamar a ningún proveedor todavía,
  // solo emitir el token que autoriza los siguientes pasos en /api/cascade.
  const sessionToken = signSessionToken(providerId, config.session.maxMinutes);
  return NextResponse.json({
    mode: 'cascade',
    provider: providerId,
    sessionToken,
    expiresAt: new Date(Date.now() + config.session.maxMinutes * 60_000).toISOString(),
  });
}
