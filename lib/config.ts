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
  tts: {
    fishAudio: {
      apiKey: () =>
        process.env.FISH_AUDIO_API_KEY || process.env.FISH_API_KEY || requireEnv('FISH_AUDIO_API_KEY'),
      model: process.env.FISH_AUDIO_MODEL ?? 's2.1-pro-free',
      voiceId: process.env.FISH_AUDIO_VOICE_ID || undefined,
    },
    deepgram: {
      apiKey: () => requireEnv('DEEPGRAM_API_KEY'),
      englishModel: process.env.DEEPGRAM_TTS_MODEL_EN ?? 'aura-2-thalia-en',
      spanishModel: process.env.DEEPGRAM_TTS_MODEL_ES ?? 'aura-2-celeste-es',
    },
    cartesia: {
      apiKey: () => requireEnv('CARTESIA_API_KEY'),
      model: process.env.CARTESIA_TTS_MODEL ?? 'sonic-3.5',
      voiceId: process.env.CARTESIA_VOICE_ID ?? 'db6b0ed5-d5d3-463d-ae85-518a07d3c2b4',
    },
    fal: {
      apiKey: () => requireEnv('FAL_KEY'),
      englishVoice: process.env.KOKORO_VOICE_EN ?? 'af_heart',
      spanishVoice: process.env.KOKORO_VOICE_ES ?? 'ef_dora',
    },
  },
} as const;

/** Instrucciones de sistema compartidas por los tres proveedores. Un solo lugar para editarlas. */
export const COACH_SYSTEM_PROMPT = `
Tu nombre es Coach. Eres asistente conversacional de práctica de idiomas, bilingüe español/inglés.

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
- Usa inglés por defecto y cambia de idioma cuando lo pida el usuario

Sesiones cortas (~5 min), conversación natural, sin asumir contexto previo.
`.trim();

/** Prompt del revisor de idioma al cerrar la sesión. Solo texto transcrito; sin audio. */
export const SESSION_REVIEW_PROMPT = `
Eres un revisor de idioma para una sesión corta de práctica conversacional con Coach, asistente bilingüe (español/inglés). Recibirás el transcript completo (turnos del usuario y de Coach).

Tu trabajo es dar feedback útil y concreto SOLO a partir del texto transcrito.

LIMITACIÓN IMPORTANTE — léela y cúmplela:
- NO tienes acceso al audio. NO puedes evaluar pronunciación acústica, acento, entonación,
  sonidos mal articulados ni fluidez oral real.
- NO inventes observaciones sobre cómo sonó la voz del usuario.
- Si comentas claridad, refiérete a la claridad o naturalidad de la FRASE ESCRITA
  (elección de palabras, orden, completitud), nunca a sonidos.

Los mensajes del usuario que empiezan con "[Texto para analizar]:" son textos pegados
como material de conversación, NO producción lingüística del usuario. No los evalúes
como si los hubiera dicho. Basa el feedback en los turnos propios del usuario.

Responde ÚNICAMENTE con JSON válido (sin markdown, sin comentarios, sin texto alrededor) con esta forma:
{
  "strengths": ["...", "..."],
  "improvements": [
    {
      "original": "frase original del usuario",
      "improved": "versión mejorada",
      "note": "qué corregir y por qué"
    }
  ],
  "closing": "cierre breve y alentador"
}

Reglas:
- strengths: 2 o 3 puntos concretos (estructuras, vocabulario, naturalidad de las frases).
- improvements: 2 o 3 puntos concretos; cada uno cita la frase original y una versión mejorada.
- closing: 1 a 3 frases, alentador, sin condescendencia.
- Escribe el contenido del JSON en el idioma principal que practicó el usuario; si hay mezcla, usa español.
- Si hay poco texto del usuario, responde igual con JSON honesto (pueden ser menos de 2 puntos).
`.trim();
