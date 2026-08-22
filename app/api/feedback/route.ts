import { NextRequest, NextResponse } from 'next/server';
import { timingSafeEqual } from 'node:crypto';
import { config } from '@/lib/config';
import { reviewSession } from '@/lib/session-review';
import type { ChatMessage } from '@/lib/providers/types';

function passwordMatches(candidate: string): boolean {
  const expected = config.auth.appPassword();
  const a = Buffer.from(candidate);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Resumen de feedback al terminar la sesión.
 * Autentica con la password compartida (el token de sesión puede haber expirado
 * justo al cortar los 5 minutos). No persiste el transcript.
 *
 * Body: { password, messages: ChatMessage[] }
 */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const password: unknown = body?.password;
  const messages: unknown = body?.messages;

  if (typeof password !== 'string' || !passwordMatches(password)) {
    return NextResponse.json({ error: 'invalid_password' }, { status: 401 });
  }

  if (!Array.isArray(messages)) {
    return NextResponse.json({ error: 'invalid_messages' }, { status: 400 });
  }

  const chatMessages = messages.filter((item): item is ChatMessage => {
    if (!item || typeof item !== 'object') return false;
    const row = item as { role?: unknown; content?: unknown };
    return (
      (row.role === 'user' || row.role === 'assistant' || row.role === 'system') &&
      typeof row.content === 'string'
    );
  });

  const userTurns = chatMessages.filter((message) => message.role === 'user');
  if (userTurns.length === 0) {
    return NextResponse.json({ error: 'empty_transcript' }, { status: 400 });
  }

  try {
    const review = await reviewSession(chatMessages);
    return NextResponse.json({ review });
  } catch (err) {
    console.error('[feedback] Error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'feedback_failed' },
      { status: 500 },
    );
  }
}
