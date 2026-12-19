/**
 * Simula una sesión corta (abrir → un turno de texto → resumen) contra el server local.
 * Uso: pnpm tsx --env-file=.env.local scripts/test-live-session.ts
 */
const BASE = 'http://localhost:3000';
const password = process.env.APP_PASSWORD;
if (!password) {
  throw new Error('Falta APP_PASSWORD');
}

async function postJson(path: string, body: unknown) {
  const res = await fetch(`${BASE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let parsed: unknown = text;
  try {
    parsed = JSON.parse(text);
  } catch {
    // keep raw
  }
  return { ok: res.ok, status: res.status, body: parsed };
}

async function main() {
  console.log('[live] abriendo sesión nvidia-cascade...');
  const session = await postJson('/api/session', {
    password,
    provider: 'nvidia-cascade',
  });
  if (!session.ok || typeof session.body !== 'object' || session.body === null) {
    throw new Error(`session failed (${session.status}): ${JSON.stringify(session.body)}`);
  }
  const sessionBody = session.body as { sessionToken?: string; expiresAt?: string };
  if (!sessionBody.sessionToken) {
    throw new Error('session no devolvió sessionToken');
  }
  console.log(`  OK  token emitido, expiresAt=${sessionBody.expiresAt}`);

  const messages = [
    { role: 'user', content: 'Hi Sophia, I have 25 years and I want practice my English.' },
  ];

  console.log('[live] turno respond (equivalente a un turno de conversación)...');
  const respond = await postJson('/api/cascade', {
    sessionToken: sessionBody.sessionToken,
    step: 'respond',
    messages,
  });
  if (!respond.ok || typeof respond.body !== 'object' || respond.body === null) {
    throw new Error(`respond failed (${respond.status}): ${JSON.stringify(respond.body)}`);
  }
  const respondBody = respond.body as { text?: string };
  if (typeof respondBody.text !== 'string' || respondBody.text.trim().length === 0) {
    throw new Error('respond no devolvió texto');
  }
  console.log(`  OK  coach respondió (${respondBody.text.length} chars)`);

  const transcript = [
    ...messages,
    { role: 'assistant', content: respondBody.text },
    { role: 'user', content: 'Yesterday I go to the park with my friends and we talk about work.' },
    {
      role: 'assistant',
      content: 'Nice! We usually say "I went to the park" and "we talked about work". What did you talk about?',
    },
  ];

  console.log('[live] pidiendo resumen /api/feedback (como al cerrar la sesión)...');
  const feedback = await postJson('/api/feedback', {
    password,
    messages: transcript,
  });
  if (!feedback.ok || typeof feedback.body !== 'object' || feedback.body === null) {
    throw new Error(`feedback failed (${feedback.status}): ${JSON.stringify(feedback.body)}`);
  }
  const feedbackBody = feedback.body as {
    review?: { strengths?: unknown; improvements?: unknown; closing?: unknown };
    error?: string;
  };
  const review = feedbackBody.review;
  if (!review || !Array.isArray(review.strengths) || !Array.isArray(review.improvements)) {
    throw new Error(`review inválido: ${JSON.stringify(feedback.body)}`);
  }
  if (typeof review.closing !== 'string') {
    throw new Error('review.closing no es string');
  }
  console.log('  OK  resumen generado');
  console.log(`      strengths: ${review.strengths.length}`);
  console.log(`      improvements: ${review.improvements.length}`);
  console.log(`      closing: ${String(review.closing).slice(0, 80)}`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});

export {};
