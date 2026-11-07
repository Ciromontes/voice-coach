/**
 * Verificación puntual de los dos bugs: parseo JSON del revisor y margen de gracia del token.
 * Uso: pnpm tsx --env-file=.env.local scripts/test-session-fixes.ts
 */
import { extractJsonObject } from '../lib/session-review';
import { signSessionToken, verifySessionToken } from '../lib/session-token';

const sampleReview = {
  strengths: ['Usa preguntas abiertas'],
  improvements: [
    {
      original: 'I have 25 years',
      improved: 'I am 25 years old',
      note: 'Edad se expresa con "to be", no con "have".',
    },
  ],
  closing: 'Buen ritmo. Sigue practicando esas estructuras.',
};

function assertEqual(actual: unknown, expected: unknown, label: string) {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a !== b) {
    throw new Error(`${label}: esperado ${b}, obtuvo ${a}`);
  }
  console.log(`  OK  ${label}`);
}

function testJsonExtraction() {
  console.log('\n[1] extractJsonObject');

  assertEqual(
    extractJsonObject(JSON.stringify(sampleReview)),
    sampleReview,
    'JSON puro',
  );

  assertEqual(
    extractJsonObject('```json\n' + JSON.stringify(sampleReview, null, 2) + '\n```'),
    sampleReview,
    'cercado con ```json',
  );

  assertEqual(
    extractJsonObject('Aquí va el resumen:\n```json\n' + JSON.stringify(sampleReview) + '\n```\nListo.'),
    sampleReview,
    'texto alrededor + fences',
  );

  assertEqual(
    extractJsonObject('Prefacio del modelo\n' + JSON.stringify(sampleReview) + '\nGracias.'),
    sampleReview,
    'primer { ... } con texto alrededor',
  );

  assertEqual(
    extractJsonObject('<think>razonando { "no": true }</think>\n' + JSON.stringify(sampleReview)),
    sampleReview,
    'descarta bloque <think>',
  );

  let threw = false;
  const originalError = console.error;
  console.error = () => {};
  try {
    extractJsonObject('esto no es json');
  } catch (err) {
    threw = err instanceof Error && err.message === 'El revisor no devolvió JSON válido';
  } finally {
    console.error = originalError;
  }
  if (!threw) throw new Error('garbage debería lanzar el error actual');
  console.log('  OK  garbage lanza el error actual');
}

function testTokenGrace() {
  console.log('\n[2] margen de gracia del token');

  const token = signSessionToken('nvidia-cascade', 0);
  const payload = verifySessionToken(token);
  if (!payload) {
    throw new Error('token con maxMinutes=0 debería seguir válido por el margen de gracia');
  }
  const remainingMs = payload.exp - Date.now();
  if (remainingMs < 30_000 || remainingMs > 46_000) {
    throw new Error(`gracia inesperada: remainingMs=${remainingMs}`);
  }
  console.log(`  OK  maxMinutes=0 sigue válido (~${Math.round(remainingMs / 1000)}s de gracia)`);

  const fiveMin = signSessionToken('nvidia-cascade', 5);
  const fivePayload = verifySessionToken(fiveMin);
  if (!fivePayload) throw new Error('token de 5 min inválido');
  const fiveRemaining = fivePayload.exp - Date.now();
  const expectedMin = 5 * 60_000 + 30_000;
  const expectedMax = 5 * 60_000 + 46_000;
  if (fiveRemaining < expectedMin || fiveRemaining > expectedMax) {
    throw new Error(`exp de 5 min inesperada: remainingMs=${fiveRemaining}`);
  }
  console.log(
    `  OK  SESSION_MAX_MINUTES=5 expira ~${(fiveRemaining / 1000).toFixed(0)}s (5:45, no 5:00)`,
  );
}

testJsonExtraction();
testTokenGrace();
console.log('\nUnit checks OK');
