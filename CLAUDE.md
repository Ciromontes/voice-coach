# CLAUDE.md — Contexto del proyecto para Claude Code

Este archivo existe para que cualquier sesión de Claude Code tenga el contexto completo
sin tener que releer el proyecto entero ni volver a preguntar decisiones ya tomadas.
Léelo primero. Si algo aquí contradice lo que ves en el código, el código manda y
este archivo necesita actualizarse (dilo explícitamente si lo notas).

## Qué es este proyecto

Coach conversacional de voz bilingüe (español/inglés) para practicar idiomas.
**Uso personal**, no es un producto comercial. Sesiones cortas (~5 min), sin
memoria persistente entre sesiones, sin sistema de cuentas.

La especificación de arquitectura completa está en `docs/arquitectura.md`.
Ese documento es la fuente de verdad para decisiones de diseño; este `CLAUDE.md`
es un resumen operativo para no tener que releerlo entero en cada sesión.

## Decisiones de arquitectura ya tomadas (no las reabras sin razón nueva)

1. **Proveedor actual (MVP):** Stack híbrido gratuito, modo cascada:
   - `nvidia-cascade` → **AssemblyAI** (ASR, transcripción) → **NVIDIA NIM**
     `nvidia/nemotron-3.5-lightning-30b-a3b` (razonamiento/coach, configurable en
     `lib/config.ts`) → **ElevenLabs** (TTS, `ELEVENLABS_VOICE_ID`).
     Costo $0 con tiers gratuitos de cada servicio.
   - Motores TTS alternativos (solo síntesis, no ASR ni LLM), seleccionables en
     `TTSSelector` y servidos por `POST /api/tts-benchmark`: Fish Audio, Deepgram
     Aura-2, Cartesia Sonic, Kokoro/fal.ai. Gemini aparece en la UI como
     "Próximamente" y no es seleccionable.
   - **Razón:** NVIDIA NIM solo ofrece modelos de texto vía REST (`integrate.api.nvidia.com`).
     Los modelos de audio (Canary ASR, Riva TTS) requieren self-hosting con gRPC/Docker,
     incompatible con arquitectura serverless en Vercel.

2. **Proveedores futuros (cuando se tenga acceso a OpenAI):**
   - `openai-realtime` → OpenAI Realtime API, modelo `gpt-realtime-mini`. Voz-a-voz nativa,
     baja latencia. Será el modo **principal recomendado** (mejor fluidez). ~$0.03-0.05/min.
   - `openai-cascade` → OpenAI en cascada: `whisper` (ASR) → `gpt-4o-mini` (razonamiento) 
     → `tts-1` (TTS). Modo económico. ~$0.02/min.
3. **Ninguna API key toca el frontend, nunca.** Todas las llamadas (AssemblyAI, NVIDIA,
   ElevenLabs, y futuras OpenAI) pasan por el backend como proxy. Las keys viven solo
   en variables de entorno del servidor.
4. **Sin login de usuarios.** Auth mínima: una password compartida (`APP_PASSWORD` en
   variables de entorno) que el backend valida antes de emitir cualquier token de sesión.
5. **Sin persistencia de conversaciones.** El contenido de cada sesión vive solo en
   memoria del cliente/servidor mientras dura la sesión (~5 min) y se descarta al
   cerrarla. No hay base de datos de contenido conversacional. Si en el futuro se
   agregan contadores de uso (minutos por token de usuario), eso es aparte del
   contenido y no debe mezclarse.
6. **Sesiones de 5 minutos**, con corte forzado tanto en frontend (temporizador) como
   en backend (expiración del token de sesión) — el backend es la fuente de verdad,
   el frontend es solo UX.
7. **Hosting: Next.js en Vercel** (App Router). El "backend" son Route Handlers de
   Next.js (`app/api/**/route.ts`), ejecutados como funciones serverless — no hay
   servidor corriendo 24/7.

## Qué NO construir a menos que se pida explícitamente

- Sistema de cuentas, login, JWT de usuario, OAuth.
- Suscripciones, planes, pasarelas de pago.
- Base de datos de contenido conversacional (transcripciones, historiales).
- Memoria persistente entre sesiones (resúmenes automáticos, perfiles de usuario, etc.).
- Servidores tradicionales (Express standalone, etc.) corriendo continuamente — todo
  vive en Route Handlers de Next.js salvo que haya una razón concreta para cambiarlo.

## Estructura del proyecto

```
voice-coach/
├─│   ├── globals.css
─ CLAUDE.md                    ← este archivo
├── docs/
│   └── arquitectura.md          ← especificación completa (fuente de verdad de diseño)
├── app/
│   ├── layout.tsx
│   ├── page.tsx                 ← pantalla única: password gate + sesión de práctica
│   └── api/
│       ├── session/route.ts     ← POST: valida password, abre sesión (realtime o cascada)
│       ├── cascade/route.ts     ← POST: orquesta un paso de cascada (transcribe/respond/speak)
│       ├── tts-benchmark/route.ts ← POST: TTS aislado (fish-audio/deepgram/cartesia/kokoro)
│       └── feedback/route.ts    ← POST: resumen de idioma al cerrar la sesión
├── lib/
│   ├── config.ts                ← lectura y validación de variables de entorno
│   ├── session-token.ts         ← firma/verifica el token corto de sesión (sin BD)
│   ├── session-review.ts        ← llama al modelo de texto con el prompt de revisor
│   ├── tts/                     ← motores TTS alternativos (solo síntesis)
│   └── providers/
│       ├── types.ts             ← interfaces ProviderId, CascadeProvider, ChatMessage
│       ├── openai-realtime.ts   ← crea sesión Realtime + client_secret efímero
│       ├── openai-cascade.ts    ← implementa CascadeProvider con modelos OpenAI
│       ├── nvidia-cascade.ts    ← implementa CascadeProvider con modelos NVIDIA NIM
│       └── index.ts             ← factory: getCascadeProvider(id), createRealtimeSession(...)
├── components/
│   ├── PasswordGate.tsx         ← pantalla de acceso con password compartida
│   ├── ProviderSelector.tsx     ← toggle "Fluidez (OpenAI)" / "Gratis (NIM)"
│   ├── TTSSelector.tsx          ← motor de síntesis (cascade / fish / deepgram / cartesia / kokoro)
│   ├── SessionTimer.tsx         ← cuenta regresiva de 5 min, dispara cierre
│   ├── SessionFeedback.tsx      ← resumen de idioma tras "Sesión terminada."
│   ├── Subtitles.tsx            ← panel de subtítulos en vivo (usuario + IA)
│   └── VoiceSession.tsx         ← orquestador de UI que consume la sesión activa
├── types/
│   └── session.ts               ← tipos compartidos frontend/backend
├── .env.example
├── package.json
├── tsconfig.json
└── next.config.js
```

## Estado actual del código (qué está implementado vs. qué falta)

**✅ Implementado (Iteración 1 completa):**
- ✅ Interfaz `CascadeProvider` con proveedor `nvidia-cascade` funcional usando:
  - AssemblyAI para ASR (upload + poll pattern implementado)
  - NVIDIA NIM (`nvidia/nemotron-3.5-lightning-30b-a3b`) para razonamiento
  - ElevenLabs para TTS multilingual (opción por defecto del selector)
  - Motores TTS alternativos en `lib/tts/` + `POST /api/tts-benchmark`
  - Resumen de feedback al cerrar la sesión (`POST /api/feedback`), no bloquea el cierre
- ✅ `POST /api/session`: valida password y emite token de sesión firmado para modo cascada
- ✅ `POST /api/cascade`: verifica token y ejecuta el paso pedido (`transcribe` | `respond` | `speak`)
- ✅ `lib/config.ts` actualizado con configuración del stack híbrido gratuito
- ✅ `.env.example` actualizado con instrucciones para las 3 API keys necesarias
- ✅ Componentes de UI con estructura y props definidas (sin lógica de audio todavía)

**⏸️ Pendiente (ver `iteraciones.md` para el plan detallado):**
- **Iteración 2:** Captura de micrófono (`getUserMedia`) + `MediaRecorder` + VAD simple
  para grabar audio por turnos desde `VoiceSession.tsx`
- **Iteración 3:** Conectar el flujo completo (grabar → transcribe → respond → speak → reproducir)
  + manejo de historial de mensajes + subtítulos en vivo
- **Iteración 4:** Pulido de UX (indicadores de estado, manejo de errores, CSS básico)
- **Iteración 5 (futuro):** Integración de OpenAI cuando se tenga acceso
  - Providers `openai-realtime` y `openai-cascade` (ya existen en scaffold, pendiente testing)
  - Selector de proveedor en UI (3 opciones: Realtime/Cascade/Gratis)
  - Lógica WebRTC para modo Realtime

**Nota:** Los proveedores de OpenAI (`openai-realtime.ts`, `openai-cascade.ts`) están en el
código como scaffold pero **no están testeados** porque no hay acceso a la API todavía.

## Convenciones de código

- TypeScript estricto (`strict: true`). No usar `any` salvo con comentario explicando por qué.
- Next.js App Router. Route Handlers en `app/api/**/route.ts`, no `pages/api`.
- Las llamadas a proveedores de IA viven **solo** en `lib/providers/`. Ningún componente
  de `components/` ni `app/page.tsx` debe hacer `fetch` directo a OpenAI o NVIDIA — siempre
  pasan por `app/api/**`.
- Variables de entorno se leen **solo** en `lib/config.ts`, no dispersas en el código.
- Nombres de modelo como *strings configurables* en `lib/config.ts`, no hardcodeados
  dentro de cada provider — así una actualización de versión de modelo es un solo cambio.
- Sin comentarios triviales; comentar solo decisiones no obvias (por qué, no qué).

## Variables de entorno (ver `.env.example`)

**Necesarias ahora (stack híbrido gratuito):**
- `NVIDIA_API_KEY` — https://build.nvidia.com (gratis, sin tarjeta)
- `ASSEMBLYAI_API_KEY` — https://www.assemblyai.com/dashboard/signup (gratis ~5h/mes)
- `ELEVENLABS_API_KEY` — https://elevenlabs.io/sign-up (gratis 10k chars/mes)
- `APP_PASSWORD` — password compartida de acceso a la app
- `SESSION_SECRET` — clave para firmar el token corto de sesión (genera con `openssl rand -hex 32`)
- `SESSION_MAX_MINUTES` — default `5`

**Opcionales (para el futuro):**
- `OPENAI_API_KEY` — cuando tengas acceso, para modos Realtime y Cascade de OpenAI
- `ELEVENLABS_VOICE_ID` — cambiar voz (default: voz femenina multilingual)
- `NVIDIA_CHAT_MODEL` — cambiar modelo de razonamiento (default: `nvidia/nemotron-3.5-lightning-30b-a3b`)
- `FISH_AUDIO_API_KEY`, `DEEPGRAM_API_KEY`, `CARTESIA_API_KEY`, `FAL_KEY` — solo si usas esos motores TTS

**Ninguna de estas keys debe exponerse al frontend.** Todas viven solo en el backend.

## Preguntas ya respondidas (no las vuelvas a hacer)

- ¿Login de usuarios? No, password compartida.
- ¿Base de datos? No, sin persistencia de conversaciones.
- ¿Un solo proveedor de IA? No, dos intercambiables (ver arriba).
- ¿Memoria entre sesiones? No, cada sesión empieza en blanco.
- ¿Dónde se hostea? Vercel (frontend + Route Handlers), sin servidor 24/7.
