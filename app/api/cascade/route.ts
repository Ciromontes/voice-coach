import { mentor } from '@/lib/mentor';
import { bilingualHelp } from '@/lib/bilingual';
import { converse } from '@/lib/dialogue';
import { lessonLevel, readingBody } from '@/lib/lesson';
import { NextRequest, NextResponse } from 'next/server';
import { getCascadeProvider } from '@/lib/providers';
import { verifySessionToken } from '@/lib/session-token';
import type { ChatMessage } from '@/lib/providers/types';

/**
 * Un solo endpoint que despacha a transcribe/respond/speak según el body,
 * usando el proveedor cascada que quedó fijado en el token de sesión
 * (así el cliente no puede cambiar de proveedor a mitad de sesión).
 *
 * Body esperado (JSON, salvo transcribe que usa FormData):
 *   { sessionToken, step: 'respond', messages: ChatMessage[] }
 *   { sessionToken, step: 'speak', text: string }
 * transcribe usa multipart/form-data: sessionToken, step='transcribe', file
 */
export async function POST(req: NextRequest) {
  const contentType = req.headers.get('content-type') ?? '';

  if (contentType.includes('multipart/form-data')) {
    const form = await req.formData();
    const sessionToken = String(form.get('sessionToken') ?? '');
    const step = String(form.get('step') ?? '');
    const file = form.get('file');

    const payload = verifySessionToken(sessionToken);
    if (!payload) return NextResponse.json({ error: 'invalid_or_expired_session' }, { status: 401 });
    if (step !== 'transcribe' || !(file instanceof Blob)) {
      return NextResponse.json({ error: 'invalid_request' }, { status: 400 });
    }

    try {
      const provider = getCascadeProvider(payload.provider);
      const audioBuffer = await file.arrayBuffer();
      const text = await provider.transcribe(audioBuffer, file.type || 'audio/webm');
      return NextResponse.json({ text });
    } catch (err) {
      console.error('[cascade/route] Error en transcribe:', err);
      return NextResponse.json(
        { error: err instanceof Error ? err.message : 'transcription_failed' },
        { status: 500 }
      );
    }
  }

  const body = await req.json().catch(() => null);
  const sessionToken = body?.sessionToken;
  const step = body?.step;

  if (typeof sessionToken !== 'string') {
    return NextResponse.json({ error: 'invalid_request' }, { status: 400 });
  }

  const payload = verifySessionToken(sessionToken);
  if (!payload) return NextResponse.json({ error: 'invalid_or_expired_session' }, { status: 401 });

  const provider = getCascadeProvider(payload.provider);

  try {
    if (step === 'respond' || step === 'hint') {
      const messages = body?.messages as ChatMessage[] | undefined;
      if (!Array.isArray(messages) || !messages.length || messages.some(m => !['assistant','user'].includes(m?.role) || typeof m.content !== 'string')) {
        return NextResponse.json({ error: 'invalid_messages' }, { status: 400 });
      }
      const selected = lessonLevel(body.level, messages);
      if (body.paired) {
        const seconds = Math.max(0, Math.min(300, Number(body.seconds) || 0));
        const hint = step === 'hint';
        if (hint && (seconds <= 30 || messages.at(-1)?.role !== 'assistant')) return NextResponse.json({ answers: [] });
        const pairs = await mentor(provider, messages, selected.level, body.examples, seconds,
          hint ? 'answers' : seconds <= 30 ? 'close' : 'coach');
        return NextResponse.json(hint ? { answers: pairs } : {
          coach: pairs, text: pairs.map(p=>p.en).join(' '), effectiveLevel: selected.level,
        });
      }
      const level = selected.instruction;
      if (step === 'hint') {
        if (messages.at(-1)?.role !== 'assistant') {
          return NextResponse.json({ error: 'missing_question' }, { status: 400 });
        }
        const question = messages.at(-1)!.content.slice(0, 2400);
        const context = messages.slice(-3, -1).filter(m => m.role === 'user')
          .map(m => readingBody(m.content).slice(0, 1800)).join('\n');
        const replyLevel = level + (body.retry ? ' Give a different concrete reply.' : '');
        return NextResponse.json(await bilingualHelp(provider, question, body.suggest !== false, replyLevel, context, body.retry === true));
      }
      const text = await converse(provider, messages, level, body.focus);
      if (!text) return NextResponse.json({ error: 'empty_response' }, { status: 502 });
      return NextResponse.json({ text, effectiveLevel: selected.level });
    }

    if (step === 'speak') {
      const text = body?.text;
      const ttsProvider = body?.ttsProvider || 'nvidia'; // nvidia | elevenlabs | gemini
      if (typeof text !== 'string') {
        return NextResponse.json({ error: 'invalid_text' }, { status: 400 });
      }

      // Log para debugging
      console.log('[cascade/route] TTS request:', {
        provider: payload.provider,
        ttsProvider,
        textLength: text.length,
        preview: text.substring(0, 50),
      });

      const audio = await provider.speak(text, ttsProvider);
      return new NextResponse(audio, { headers: { 'Content-Type': 'audio/mpeg' } });
    }

    return NextResponse.json({ error: 'unknown_step' }, { status: 400 });
  } catch (err) {
    console.error(`[cascade/route] Error en ${step}:`, err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : `${step}_failed` },
      { status: 500 }
    );
  }
}
