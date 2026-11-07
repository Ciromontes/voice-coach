> ⚠️ **Documento histórico.** Ya no es el plan vigente: lo reemplaza [ObjetivosNoviembre/](./ObjetivosNoviembre). Puede contradecir el código y el plan actual (p. ej. mezcla de idiomas por nivel, modelo y TTS).

# Plan de Iteraciones — Voice Coach MVP

## Estado actual

**Stack seleccionado:** Híbrido gratuito con servicios especializados

```
[Usuario habla]
      ↓
AssemblyAI (ASR - transcripción)
      ↓
NVIDIA NIM - DeepSeek V4 Flash (razonamiento/coach)
      ↓
ElevenLabs (TTS - síntesis de voz)
      ↓
[Usuario escucha]
```

**Razón:** NVIDIA NIM solo ofrece modelos de texto vía REST. Los modelos de audio (Canary ASR, Riva TTS) requieren self-hosting con gRPC, incompatible con arquitectura serverless en Vercel.

---

## Iteración 1: Endpoints verificados y provider actualizado ✅

**Completado:**
- ✅ Investigación de NVIDIA NIM: confirmado que solo chat/completions está disponible vía REST
- ✅ Selección de stack híbrido gratuito (AssemblyAI + NVIDIA + ElevenLabs)
- ✅ Actualización de `lib/config.ts` con nuevas API keys
- ✅ Implementación completa de `lib/providers/nvidia-cascade.ts`:
  - AssemblyAI para transcripción (upload + poll pattern)
  - NVIDIA NIM DeepSeek V4 para razonamiento
  - ElevenLabs para TTS con voz multilingual
- ✅ Actualización de `.env.example` con instrucciones para cada servicio

**Archivos modificados:**
- `lib/config.ts`
- `lib/providers/nvidia-cascade.ts`
- `.env.example`

**Siguiente paso:** Crear archivo `.env.local` con tus API keys reales antes de continuar.

---

## Iteración 2: Captura de audio por turnos en el frontend ✅

**Completado - Tiempo:** 1 sesión

**Tareas completadas:**
1. ✅ Implementar captura de micrófono con `getUserMedia()` en `VoiceSession.tsx`
2. ✅ Agregar `MediaRecorder` para grabar audio en formato compatible (webm/opus)
3. ✅ VAD simple del navegador (detección de silencio para cortar turnos automáticamente)
4. ✅ Enviar blob de audio a `/api/cascade` con `step: 'transcribe'`
5. ✅ Mostrar indicadores visuales de estado (esperando, grabando, procesando)

**Archivos creados/modificados:**
- ✅ `lib/audio-capture.ts` — Helper completo con MediaRecorder + VAD + análisis de volumen
- ✅ `components/VoiceSession.tsx` — Integración completa con captura de audio

**Entregable:** Usuario puede hablar, el sistema detecta automáticamente cuando termina (VAD), transcribe el audio con AssemblyAI, y muestra el texto en subtítulos.

---

## Iteración 3: Flujo cascada completo (ida y vuelta)

**Pendiente - Trabajo estimado:** 1-2 sesiones

**Tareas:**
1. Conectar el ciclo completo en `VoiceSession.tsx`:
   - Audio → transcribe → texto usuario en subtítulos
   - Texto usuario → respond → texto coach
   - Texto coach → speak → audio coach
   - Reproducir audio de respuesta
2. Mantener historial de mensajes en estado del componente (para contexto conversacional)
3. Actualizar subtítulos en tiempo real con cada turno
4. Manejar errores de cada paso (timeout, rate limit, etc.)
5. Descartar historial al cerrar sesión

**Archivos a modificar:**
- `components/VoiceSession.tsx` (orquestación del flujo)
- `components/Subtitles.tsx` (posibles mejoras de UX)

**Entregable:** Conversación funcional por turnos: hablas → esperas ~3-5s → escuchas respuesta del coach.

---

## Iteración 4: Pulido de UX y testing

**Pendiente - Trabajo estimado:** 1 sesión

**Tareas:**
1. Mejoras visuales:
   - Estados claros (idle, conectando, grabando, procesando, reproduciendo)
   - Indicador de tiempo restante más visible
   - Mejor layout de subtítulos (colores diferentes para usuario/coach)
2. Funcionalidad "pegar texto":
   - Conectar el textarea existente al flujo (enviar como mensaje de texto directo)
3. Manejo robusto de errores:
   - Timeouts de AssemblyAI (puede tardar 2-5s en transcribir)
   - Rate limits de ElevenLabs (10k chars/mes)
   - Mensajes de error claros al usuario
4. Testing end-to-end:
   - Sesión completa de 5 minutos
   - Cambio de idioma (español ↔ inglés)
   - Preguntas de traducción ("¿cómo se dice X?")
   - Texto pegado
5. CSS básico para que sea agradable de usar

**Archivos a modificar:**
- `components/VoiceSession.tsx`
- `components/Subtitles.tsx`
- `components/SessionTimer.tsx`
- `app/globals.css`

**Entregable:** App usable y agradable para sesiones reales de práctica.

---

## Iteración 5 (Futura): Integración de OpenAI

**Cuando tengas acceso a OpenAI API:**

**Tareas:**
1. Descomentar/verificar `lib/providers/openai-realtime.ts`
2. Descomentar/verificar `lib/providers/openai-cascade.ts`
3. Actualizar `components/ProviderSelector.tsx` para mostrar 3 opciones:
   - Fluido (OpenAI Realtime) — ~$0.03-0.05/min
   - Económico (OpenAI Cascade) — ~$0.02/min
   - Gratis (Stack híbrido actual) — $0 pero con más latencia
4. Testing de ambos modos OpenAI
5. Actualizar documentación

**Archivos a modificar:**
- `lib/providers/openai-realtime.ts`
- `lib/providers/openai-cascade.ts`
- `components/ProviderSelector.tsx`
- `components/VoiceSession.tsx` (agregar lógica WebRTC para Realtime)
- `CLAUDE.md` y `docs/arquitectura.md`

---

## Resumen del progreso

| Iteración | Estado | Archivos listos | Falta |
|---|---|---|---|
| 1 - Endpoints verificados | ✅ Completa | `config.ts`, `nvidia-cascade.ts`, `.env.example` | Nada |
| 2 - Captura de audio | ✅ Completa | `audio-capture.ts`, `VoiceSession.tsx` | Nada |
| 3 - Flujo completo | ⏸️ Pendiente | — | Pasos respond + speak |
| 4 - Pulido UX | ⏸️ Pendiente | — | Todo |
| 5 - OpenAI (futuro) | ⏸️ Futuro | — | Todo |

**Próximos pasos inmediatos:**
1. ✅ `.env.local` configurado con las 3 API keys
2. ✅ Captura de audio y transcripción funcionando
3. **Siguiente:** Iteración 3 — Completar flujo (respond + speak + reproducir audio)
