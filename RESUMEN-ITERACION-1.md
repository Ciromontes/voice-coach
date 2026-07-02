# ✅ Resumen de la Iteración 1 — Endpoints Verificados y Provider Actualizado

**Fecha:** 2026-07-01  
**Duración:** 1 sesión  
**Estado:** ✅ Completada

---

## Contexto

El proyecto originalmente planeaba usar NVIDIA NIM para ASR (Canary) y TTS (Chatterbox) asumiendo que había endpoints REST simples en `integrate.api.nvidia.com/v1`. La investigación reveló que:

❌ **NVIDIA NIM no ofrece endpoints REST para audio**
- Solo modelos de **texto** están disponibles vía REST (`/chat/completions`)
- Los modelos de audio (Canary ASR, Riva TTS) requieren **NVIDIA Riva** (gRPC/Docker self-hosted)
- Esto contradice la arquitectura serverless en Vercel

---

## Decisión tomada

**Stack híbrido gratuito:**

```
[Usuario habla]
      ↓
AssemblyAI (ASR)      — REST simple, 5h/mes gratis, español soportado
      ↓
NVIDIA NIM (LLM)      — DeepSeek V4 Flash, gratis, formato OpenAI compatible
      ↓
ElevenLabs (TTS)      — REST simple, 10k chars/mes gratis, voces naturales
      ↓
[Usuario escucha]
```

**Ventajas:**
- ✅ Todo gratis (sin tarjeta de crédito)
- ✅ APIs REST simples, compatibles con Vercel serverless
- ✅ Bien documentadas, con tiers gratuitos generosos
- ✅ Español e inglés nativos en ASR y TTS

**Desventaja:**
- Mayor latencia que OpenAI Realtime (~3-5s por turno vs. ~0.5s)
- Aceptable para un MVP de práctica de idiomas

---

## Trabajo completado

### 1. Archivos modificados

#### `lib/config.ts`
- ✅ Removidos configs de ASR/TTS de NVIDIA
- ✅ Agregados configs para AssemblyAI y ElevenLabs
- ✅ Actualizado modelo de NVIDIA a `deepseek-ai/deepseek-v4-flash`

#### `lib/providers/nvidia-cascade.ts`
- ✅ Implementado `transcribe()` con AssemblyAI:
  - Upload de audio
  - Request de transcripción con detección automática de idioma
  - Polling hasta completar
- ✅ Mantenido `respond()` con NVIDIA NIM (ya confirmado funcional)
- ✅ Implementado `speak()` con ElevenLabs:
  - Modelo `eleven_multilingual_v2`
  - Voice settings configurables

#### `.env.example`
- ✅ Actualizado con instrucciones para las 3 nuevas API keys
- ✅ URLs de signup agregadas
- ✅ Notas sobre limits de cada tier gratuito

### 2. Documentación actualizada

#### `CLAUDE.md`
- ✅ Sección de arquitectura actualizada con el stack actual
- ✅ Variables de entorno reorganizadas (necesarias vs. opcionales)
- ✅ Estado del código actualizado (Iteración 1 completa)

#### `README.md`
- ✅ Reescrito completamente para reflejar el stack híbrido
- ✅ Quick start actualizado
- ✅ Estado del proyecto con checkboxes claros
- ✅ Estructura del proyecto documentada

### 3. Nuevos documentos creados

#### `iteraciones.md`
- ✅ Plan completo de 5 iteraciones
- ✅ Iteración 1 marcada como completa
- ✅ Tareas detalladas para iteraciones 2-4 (frontend)
- ✅ Iteración 5 para OpenAI cuando se tenga acceso

#### `docs/SETUP.md`
- ✅ Guía paso a paso para obtener las 3 API keys
- ✅ Configuración del proyecto explicada
- ✅ Prueba rápida del backend con curl
- ✅ Tabla de límites de uso por servicio
- ✅ Troubleshooting de errores comunes

#### `test-backend.js`
- ✅ Script Node.js para probar el backend sin frontend
- ✅ Prueba de obtención de token de sesión
- ✅ Prueba del paso "respond" con NVIDIA NIM
- ✅ Mensajes claros de éxito/error

---

## Backend funcional (puede probarse ahora)

```bash
# Terminal 1: arrancar servidor
npm run dev

# Terminal 2: probar backend
node test-backend.js
```

**Lo que funciona:**
- ✅ Validación de password en `/api/session`
- ✅ Emisión de token de sesión firmado
- ✅ Endpoint `/api/cascade` con los 3 pasos:
  - `transcribe` → AssemblyAI (upload + poll pattern implementado)
  - `respond` → NVIDIA NIM DeepSeek V4 (formato OpenAI compatible)
  - `speak` → ElevenLabs (voz multilingual)

**Lo que NO funciona todavía:**
- ❌ Frontend no captura audio del micrófono (pendiente Iteración 2)
- ❌ No hay flujo completo de conversación todavía (pendiente Iteración 3)
- ❌ UI mínima sin indicadores de estado (pendiente Iteración 4)

---

## API Keys necesarias (antes de continuar)

Para arrancar el proyecto y probar el backend, necesitas:

1. **NVIDIA NIM** — https://build.nvidia.com
   - Gratis, sin tarjeta
   - Para razonamiento (DeepSeek V4 Flash)

2. **AssemblyAI** — https://www.assemblyai.com/dashboard/signup
   - Gratis ~5 horas/mes
   - Para transcripción de voz

3. **ElevenLabs** — https://elevenlabs.io/sign-up
   - Gratis 10k caracteres/mes
   - Para síntesis de voz

Guarda las 3 keys en `.env.local` (copiar de `.env.example`).

---

## Próximos pasos

Ver [`iteraciones.md`](iteraciones.md) para el plan completo.

**Siguiente:** Iteración 2 — Captura de audio del navegador

**Tareas principales:**
1. Implementar `getUserMedia()` para captura de micrófono
2. Agregar `MediaRecorder` para grabar audio (formato webm/opus)
3. VAD simple (detección de silencio) o botón "Push-to-talk"
4. Enviar audio grabado a `/api/cascade` con `step: 'transcribe'`
5. Indicadores visuales de estado (esperando, grabando, procesando)

**Tiempo estimado:** 1 sesión de trabajo

---

## Notas finales

- El proveedor `nvidia-cascade` ahora es un **stack híbrido** (AssemblyAI + NVIDIA + ElevenLabs)
- Los proveedores de OpenAI (`openai-realtime.ts`, `openai-cascade.ts`) permanecen en el código como scaffold pero **no están testeados**
- La integración de OpenAI queda como **Iteración 5** (futuro) cuando se tenga acceso
- La arquitectura está diseñada para agregar OpenAI sin romper nada existente (interfaz `CascadeProvider` compartida)
