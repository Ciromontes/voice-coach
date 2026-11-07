# CLAUDE.md — Cómo es Voice Coach HOY

Contexto operativo para cualquier sesión de agente. **Describe solo lo que existe y lo que
está decidido.** Los planes, ideas y arquitectura futura viven en
[`ObjetivosNoviembre/`](./ObjetivosNoviembre) y son *propuestas*, no hechos.
Si algo de aquí contradice el código, el código manda: dilo y actualiza este archivo.

## Qué es

Coach conversacional de voz (Sophia) para practicar inglés/español. **Uso privado** (~4 personas),
sesiones de ~5 min, sin cuentas, sin base de datos, sin memoria entre sesiones.

## Dónde está cada documento

| Documento | Para qué |
|---|---|
| `CLAUDE.md` (este) | Estado vigente, decisiones y restricciones |
| `ObjetivosNoviembre/estadoActual.md` | Diagnóstico detallado y hallazgos verificados |
| `ObjetivosNoviembre/ObjetivosYVision.md` | Hacia dónde vamos (lenguaje natural) |
| `ObjetivosNoviembre/PasosObjetivo.md` | Roadmap y **arquitectura propuesta (hipótesis)** |
| `docs/arquitectura.md`, `docs/SETUP.md` | Diseño original y puesta en marcha |
| `ROADMAP.md`, `ROADMAP2.md`, `iteraciones.md`, `RESUMEN-ITERACION-*.md` | **Histórico**; no seguir como plan |

## Decisiones vigentes (no reabrir sin una razón nueva)

1. **Cascada de proveedores gratuitos**, siempre por el backend como proxy:
   AssemblyAI (ASR) → NVIDIA NIM (LLM) → TTS elegido. Coste objetivo ≈ $0.
2. **Ninguna API key llega al frontend.** Viven solo en variables de entorno del servidor.
3. **Sin login.** Una contraseña compartida (`APP_PASSWORD`) autoriza a emitir un token de sesión firmado.
4. **Sin persistencia de conversaciones.** El contenido vive en memoria mientras dura la sesión y
   se descarta. Cualquier exportación futura debe generarse en el navegador.
5. **Sesiones de 5 minutos.** El backend es la fuente de verdad (expiración del token); el
   temporizador del frontend es solo UX.
6. **Hosting:** Next.js (App Router) en Vercel; el backend son Route Handlers serverless en
   `app/api/**/route.ts`. Sin servidor 24/7.
7. NVIDIA NIM solo se usa para texto (REST). Sus modelos de audio exigen self-hosting con
   gRPC/Docker, incompatible con serverless.

## No construir salvo petición explícita

Cuentas/login/OAuth/JWT de usuario · suscripciones o pagos · base de datos de contenido
conversacional · memoria entre sesiones · servidores tradicionales siempre encendidos.

## La app funciona hoy y la usan personas reales — guardarraíles

No romper lo que funciona. Hasta que `ObjetivosNoviembre/PasosObjetivo.md` lo habilite **por escrito**:

- No eliminar, desactivar ni ocultar motores de voz que funcionan (Fish Audio, Deepgram, Cartesia, Kokoro,
  ElevenLabs) ni el selector de motores. No cambiar el motor de voz por defecto antes de medir.
- No eliminar Magpie (`nvidia-tts.ts`): es una hipótesis **sin validar**, no un código roto.
- No crear `lib/pipeline/`, registro de proveedores, respaldo automático, *circuit breaker*, `/api/turn`
  ni streaming: aún no se sabe dónde está el cuello de botella.
- No leer ni commitear `.claude/settings.local.json` (contiene una clave y una contraseña; está en `.gitignore`).
- Trabajar en una rama por fase y dejar un punto de retorno (etiqueta de Git) antes de empezar.

## Stack y flujo actuales (verificado en código)

Por turno, el navegador hace **tres llamadas en serie** y reproduce el audio al final:

1. `POST /api/cascade` `step=transcribe` (FormData, webm) → AssemblyAI: sube el audio, crea la
   transcripción (`language_detection: true`) y sondea cada 250 ms.
2. `POST /api/cascade` `step=respond` (historial completo) → NVIDIA NIM `chat/completions`,
   modelo `nvidia/nemotron-3.5-lightning-30b-a3b` (configurable con `NVIDIA_CHAT_MODEL`).
   Sin streaming, sin `max_tokens`.
3. Síntesis de voz según el motor elegido en `TTSSelector`:
   - `cascade` → `POST /api/cascade` `step=speak` con `ttsProvider: 'elevenlabs'` fijado por la UI.
   - `fish-audio` · `deepgram` · `cartesia` · `kokoro` → `POST /api/tts-benchmark`.
   - `gemini`: visible en la UI pero **no seleccionable** (no implementado).

Otras piezas:
- **Prompt único** de Sophia (`COACH_SYSTEM_PROMPT` en `lib/config.ts`); **no hay niveles**.
- Captura: `MediaRecorder`, **toque para hablar / toque para parar** (el VAD existe pero está desactivado).
- Se puede pegar un texto ("Enviar texto para analizar") que se manda como `[Texto para analizar]: …`.
- Al terminar: `POST /api/feedback` (autenticado con la contraseña) devuelve un JSON de revisión de idioma.
- Token de sesión: HMAC con `{provider, exp}`; vigencia = `SESSION_MAX_MINUTES` + 45 s de gracia.
- Los proveedores OpenAI (`openai-cascade`, `openai-realtime`) son andamiaje **sin probar**;
  el modo realtime lanza "no implementado" aunque el selector lo ofrece.

## Desviaciones y deudas conocidas (detalle en `estadoActual.md`)

- **Turnos solapables (bug real):** `AudioCapture.handleRecordingStop` pone `idle` sin esperar a que
  terminen ASR, LLM y TTS, así que el 🎤 reaparece durante la espera y se puede grabar otro turno. El
  historial también puede quedar desincronizado si un paso falla.
- **TTS:** cada opción del selector suena el motor que dice. La opción por defecto "Cascada NVIDIA +
  ElevenLabs" envía ElevenLabs (cuota gratuita de 10k caracteres/mes). Magpie (`nvidia-tts.ts`) es el valor
  por defecto del *provider* pero **no es alcanzable desde la UI** y su endpoint **no está validado**.
- El sondeo de AssemblyAI es `while (true)` sin timeout y ningún handler define `maxDuration`.
- "Fluidez (OpenAI)" sigue seleccionable: sin `OPENAI_API_KEY` da 500 y con ella el frontend lanza error.
- Sin rate limit real y con contraseña única; los errores devuelven al cliente el texto crudo del proveedor.
- `/api/cascade` acepta `messages` del cliente sin validar roles ni tamaño (incluido `system`);
  `/api/feedback` los acepta pero `session-review.ts` descarta `system`; `speak` y `/api/tts-benchmark`
  no limitan la longitud del texto.
- `process.env` se lee fuera de `lib/config.ts` en `nvidia-cascade.ts` (`ELEVENLABS_API_KEY`) y
  `nvidia-tts.ts` (`NVIDIA_TTS_ENDPOINT`), contra la convención.
- Rate limit en `/api/session` es un *placeholder* (siempre permite).
- `SessionTimer` recibe `maxMinutes={5}` fijo, ignorando `SESSION_MAX_MINUTES`.
- `.env.example` sugiere `NVIDIA_CHAT_MODEL=deepseek-ai/deepseek-v4-flash`, modelo dado de baja (410),
  y marca ElevenLabs como "solo fallback" mientras es el motor por defecto de la UI.
- `README.md` y `docs/SETUP.md` están desfasados (DeepSeek, `npm`, "JWT", funciones "pendientes").
- `.claude/settings.local.json` contiene una clave de AssemblyAI y la contraseña de la app en texto plano:
  nunca se commiteó y ya está ignorado; **la rotación está pospuesta por decisión del usuario**.

## Estructura real del proyecto

```
voice-coach/
├── CLAUDE.md · README.md · package.json · tsconfig.json · next.config.js · .env.example
├── ObjetivosNoviembre/         ← estadoActual · ObjetivosYVision · PasosObjetivo
├── docs/                       ← arquitectura.md · SETUP.md
├── app/
│   ├── layout.tsx · page.tsx · globals.css · test/page.tsx
│   └── api/
│       ├── session/route.ts        ← valida contraseña, emite token
│       ├── cascade/route.ts        ← transcribe | respond | speak
│       ├── tts-benchmark/route.ts  ← TTS aislado (fish/deepgram/cartesia/kokoro)
│       └── feedback/route.ts       ← revisión de idioma al cerrar
├── lib/
│   ├── config.ts                   ← env + COACH_SYSTEM_PROMPT + SESSION_REVIEW_PROMPT
│   ├── session-token.ts · session-review.ts · audio-capture.ts · language-detector.ts
│   ├── providers/                  ← types · index (factory) · nvidia-cascade · nvidia-tts ·
│   │                                 openai-cascade · openai-realtime
│   └── tts/                        ← fishAudio · deepgram · cartesia · kokoro · index · types
├── components/                     ← PasswordGate · ProviderSelector · TTSSelector · SessionTimer ·
│                                     Subtitles · SessionFeedback · VoiceSession (orquestador, ~570 líneas)
├── types/session.ts                ← tipos y opciones compartidas
└── scripts/                        ← pruebas manuales (test-nvidia, test-live-session, …)
```

## Convenciones

- TypeScript estricto; no `any` sin comentario que lo justifique.
- App Router; Route Handlers en `app/api/**/route.ts`.
- Las llamadas a proveedores de IA viven solo en `lib/` (providers/tts); los componentes nunca
  llaman directo a NVIDIA/OpenAI/etc., siempre vía `app/api/**`.
- Las variables de entorno se leen solo en `lib/config.ts`.
- Modelos y voces como valores configurables en `lib/config.ts`, no hardcodeados en cada provider.
- Comentarios solo para decisiones no obvias (el porqué).

## Variables de entorno (ver `.env.example`)

- **Necesarias:** `NVIDIA_API_KEY`, `ASSEMBLYAI_API_KEY`, `APP_PASSWORD`, `SESSION_SECRET`
  (`openssl rand -hex 32`), `ELEVENLABS_API_KEY` (la UI usa ElevenLabs en el modo `cascade`).
- **Opcionales:** `SESSION_MAX_MINUTES` (def. 5), `NVIDIA_CHAT_MODEL`, `NVIDIA_TTS_API_KEY`,
  `NVIDIA_TTS_ENDPOINT`, `ELEVENLABS_VOICE_ID`, `OPENAI_API_KEY` (+ modelos `OPENAI_*`),
  `FISH_AUDIO_API_KEY`, `DEEPGRAM_API_KEY`, `CARTESIA_API_KEY`, `FAL_KEY` (+ voces/modelos por motor).

## Ya respondido (no volver a preguntar)

¿Login? No, contraseña compartida · ¿Base de datos? No · ¿Memoria entre sesiones? No ·
¿Un solo proveedor? No, intercambiables detrás de interfaces · ¿Hosting? Vercel, sin servidor 24/7 ·
¿Idioma? **Inglés y español soportados; inglés por defecto.** El idioma de la conversación puede cambiar
según la preferencia explícita del usuario (Sophia se adapta, sin "modos"). El nivel A1–B2 regula la
complejidad en ambos; el audio de cada turno va en un solo idioma. **Traducción: siempre al idioma contrario
de la conversación.** *Decisión tomada; el código ya es bilingüe ("responde en el idioma del usuario") y la
Fase 1A la formaliza con un idioma explícito por turno.*
