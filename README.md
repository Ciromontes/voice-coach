# Voice Coach 🎙️

Coach conversacional de voz bilingüe (ES/EN) para práctica de idiomas. Uso personal, sesiones de 5 minutos, sin persistencia entre sesiones.

## Stack actual (gratuito)

```
[Usuario habla]
      ↓
AssemblyAI (transcripción)
      ↓
NVIDIA NIM - DeepSeek V4 Flash (razonamiento)
      ↓
ElevenLabs (síntesis de voz)
      ↓
[Usuario escucha]
```

Todos los servicios tienen tier gratuito sin tarjeta de crédito.

## Quick Start

### 1. Obtener API Keys (gratis)

Ver guía completa en [`docs/SETUP.md`](docs/SETUP.md)

- **NVIDIA NIM**: https://build.nvidia.com
- **AssemblyAI**: https://www.assemblyai.com/dashboard/signup
- **ElevenLabs**: https://elevenlabs.io/sign-up

### 2. Configurar proyecto

```bash
# Instalar dependencias
npm install

# Crear archivo de configuración
cp .env.example .env.local

# Editar .env.local con tus API keys
# (ver .env.example para instrucciones)
```

### 3. Arrancar en desarrollo

```bash
npm run dev
```

Abre http://localhost:3000

### 4. Probar el backend

```bash
# Asegúrate de que npm run dev está corriendo en otra terminal
node test-backend.js
```

## Estado del proyecto

**✅ Iteración 1 completada** (backend funcional):
- Provider `nvidia-cascade` con las 3 APIs integradas
- Endpoints `/api/session` y `/api/cascade` listos
- Auth con password compartida
- Configuración y documentación actualizada

**✅ Iteración 2 completada** (captura de audio):
- Helper `AudioCapture` con MediaRecorder + VAD automático
- Detección de silencio para cortar turnos
- Transcripción funcionando (AssemblyAI)
- **Puedes hablar y ver tu texto transcrito en pantalla** 🎙️

**⏸️ Pendiente** (ver [`iteraciones.md`](iteraciones.md) para el plan completo):
- **Iteración 3**: Flujo completo ida y vuelta (respond con NVIDIA + speak con ElevenLabs)
- **Iteración 4**: Pulido de UX (indicadores, errores, CSS)
- **Iteración 5** (futuro): Integración de OpenAI cuando se tenga acceso

## Documentación

- [`CLAUDE.md`](CLAUDE.md) — Contexto completo del proyecto para sesiones de Claude Code
- [`docs/arquitectura.md`](docs/arquitectura.md) — Especificación de arquitectura (nota: desactualizada respecto a NVIDIA, ver CLAUDE.md)
- [`docs/SETUP.md`](docs/SETUP.md) — Guía detallada de configuración inicial
- [`iteraciones.md`](iteraciones.md) — Plan de desarrollo por iteraciones

## Estructura del proyecto

```
voice-coach/
├── app/
│   ├── api/
│   │   ├── session/route.ts    ← Crea sesión, valida password
│   │   └── cascade/route.ts    ← Orquesta transcribe/respond/speak
│   ├── layout.tsx
│   └── page.tsx                ← UI principal (pendiente lógica de audio)
├── lib/
│   ├── config.ts               ← Variables de entorno
│   ├── session-token.ts        ← JWT para sesiones
│   └── providers/
│       ├── types.ts            ← Interfaces
│       ├── nvidia-cascade.ts   ← ✅ Stack híbrido gratuito (AssemblyAI + NVIDIA + ElevenLabs)
│       ├── openai-realtime.ts  ← Scaffold (sin testear, requiere API key)
│       └── openai-cascade.ts   ← Scaffold (sin testear, requiere API key)
├── components/
│   ├── VoiceSession.tsx        ← Orquestador (pendiente captura de audio)
│   ├── PasswordGate.tsx
│   ├── ProviderSelector.tsx
│   ├── SessionTimer.tsx
│   └── Subtitles.tsx
└── docs/
    ├── arquitectura.md         ← Especificación original (parcialmente desactualizada)
    └── SETUP.md                ← Guía de configuración actual
```

## Hosting (cuando esté listo)

Este proyecto está diseñado para **Vercel** (Next.js App Router con Route Handlers serverless). No requiere servidor corriendo 24/7.

```bash
vercel deploy
```

Las API keys se configuran como variables de entorno en el dashboard de Vercel.

## Licencia

Uso personal. No es un producto comercial.
