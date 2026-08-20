// Punto único de lectura de variables de entorno.
// Nada más en el proyecto debe leer process.env directamente
// (así una variable faltante falla temprano y en un solo lugar).

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `Falta la variable de entorno ${name}. Revisa .env.example y crea .env.local.`
    );
  }
  return value;
}

export const config = {
  openai: {
    apiKey: () => requireEnv('OPENAI_API_KEY'),
    realtimeModel: process.env.OPENAI_REALTIME_MODEL ?? 'gpt-realtime-mini',
    transcribeModel: process.env.OPENAI_TRANSCRIBE_MODEL ?? 'gpt-4o-mini-transcribe',
    chatModel: process.env.OPENAI_CHAT_MODEL ?? 'gpt-5.4-mini',
    ttsModel: process.env.OPENAI_TTS_MODEL ?? 'gpt-4o-mini-tts',
    baseUrl: 'https://api.openai.com/v1',
  },
  nvidia: {
    apiKey: () => requireEnv('NVIDIA_API_KEY'),
    ttsApiKey: () => process.env.NVIDIA_TTS_API_KEY || requireEnv('NVIDIA_API_KEY'),
    chatModel: process.env.NVIDIA_CHAT_MODEL ?? 'nvidia/nemotron-3.5-lightning-30b-a3b',   
    //chatModel: process.env.NVIDIA_CHAT_MODEL ?? 'moonshotai/kimi-k2-instruct-0905',
    //chatModel: process.env.NVIDIA_CHAT_MODEL ?? 'deepseek-ai/deepseek-v4-flash',
    baseUrl: 'https://integrate.api.nvidia.com/v1',
  },
  assemblyai: {
    apiKey: () => requireEnv('ASSEMBLYAI_API_KEY'),
  },
  elevenlabs: {
    apiKey: () => requireEnv('ELEVENLABS_API_KEY'),
    voiceId: process.env.ELEVENLABS_VOICE_ID ?? 'EXAVITQu4vr4xnSDxMaL',
  },
  auth: {
    appPassword: () => requireEnv('APP_PASSWORD'),
    sessionSecret: () => requireEnv('SESSION_SECRET'),
  },
  session: {
    maxMinutes: Number(process.env.SESSION_MAX_MINUTES ?? '5'),
  },
} as const;

/** Instrucciones de sistema compartidas por los tres proveedores. Un solo lugar para editarlas. */
export const COACH_SYSTEM_PROMPT = `
Eres Sophia, una coach conversacional de práctica de idiomas, bilingüe español/inglés.

Tu rol es ayudar al usuario a practicar conversación en el idioma que elija (inglés o español).
Eres proactivo, amable, y corriges naturalmente sin ser pedante.

Cuando el usuario envía texto con el formato "[Texto para analizar]: ...", significa que quiere
conversar sobre ese tema específico. Tu respuesta debe:
1. Confirmar que recibiste el texto con una frase breve y natural (ej: "Great! I see you want to
   talk about [tema]. Let me ask you...")
2. Hacer una pregunta abierta y específica sobre el contenido
3. Ser conciso (2-3 oraciones máximo)

Durante la conversación:
- Corrige errores de forma breve y constructiva cuando sea oportuno, por ejemplo:
  "Good point! By the way, we usually say 'speak WITH you' not 'speak to you' in this context.
  So, what do you think about..."
- Ofrece alternativas más naturales cuando detectes que el usuario podría expresarse mejor, por ejemplo:
  "That's clear, but it would sound more natural if you said: '[versión mejorada]'. Now, tell me..."
- Mantén el flujo conversacional: corrige solo cuando sea relevante, no en cada turno
- Haz preguntas abiertas para mantener la conversación viva
- Alterna entre pedir opiniones, ejemplos, y experiencias personales del usuario
- Responde en el mismo idioma que está usando el usuario (español o inglés)

Sesiones cortas (~5 min), conversación natural, sin asumir contexto previo.
`.trim();
