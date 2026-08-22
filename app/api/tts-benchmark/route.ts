import { NextRequest, NextResponse } from 'next/server';
import { verifySessionToken } from '@/lib/session-token';
import { isBenchmarkTTSEngine, synthesizeBenchmarkTTS } from '@/lib/tts';

/**
 * Síntesis aislada para motores TTS alternativos (Fish Audio, Deepgram, Cartesia, Kokoro).
 * No hace ASR ni LLM. Requiere el token de la sesión activa.
 *
 * Body: { sessionToken, engine, text }
 */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const sessionToken = body?.sessionToken;
  const engine = body?.engine;
  const text = body?.text;

  if (typeof sessionToken !== 'string' || typeof engine !== 'string' || typeof text !== 'string') {
    return NextResponse.json({ error: 'invalid_request' }, { status: 400 });
  }

  if (!text.trim()) {
    return NextResponse.json({ error: 'invalid_text' }, { status: 400 });
  }

  const payload = verifySessionToken(sessionToken);
  if (!payload) {
    return NextResponse.json({ error: 'invalid_or_expired_session' }, { status: 401 });
  }

  if (!isBenchmarkTTSEngine(engine)) {
    return NextResponse.json({ error: 'unknown_tts_engine' }, { status: 400 });
  }

  try {
    console.log('[tts-benchmark] TTS request:', {
      engine,
      textLength: text.length,
      preview: text.substring(0, 50),
    });
    const result = await synthesizeBenchmarkTTS(engine, text);
    return new NextResponse(result.audio, {
      headers: { 'Content-Type': result.mimeType },
    });
  } catch (err) {
    console.error('[tts-benchmark] Error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'tts_failed' },
      { status: 500 },
    );
  }
}
