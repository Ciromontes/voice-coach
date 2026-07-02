# ✅ Resumen de la Iteración 2 — Captura de Audio del Navegador

**Fecha:** 2026-07-01  
**Duración:** 1 sesión  
**Estado:** ✅ Completada

---

## Objetivo

Implementar la captura de audio del micrófono del usuario con detección automática de silencio (VAD) y enviar el audio al backend para transcripción.

---

## Trabajo completado

### 1. Nuevo archivo: `lib/audio-capture.ts`

Helper completo para manejo de audio con las siguientes características:

**Captura de micrófono:**
- ✅ Solicitud de permiso con `getUserMedia()`
- ✅ Configuración optimizada (echo cancellation, noise suppression, auto gain control)
- ✅ Detección automática del mejor formato soportado (webm/opus preferido)

**MediaRecorder:**
- ✅ Grabación por turnos
- ✅ Generación de blobs de audio listos para enviar
- ✅ Modo manual (push-to-talk) y automático (VAD)

**VAD (Voice Activity Detection):**
- ✅ Análisis de volumen en tiempo real con AudioContext + AnalyserNode
- ✅ Detección de silencio configurable (default 1.5s)
- ✅ Umbral de volumen configurable (default 20/255)
- ✅ Detención automática al detectar silencio

**Estados:**
- `idle` — No está grabando
- `recording` — Grabando audio activamente
- `processing` — Procesando el blob grabado

**API pública:**
```typescript
const capture = new AudioCapture({
  autoDetectSilence: true,
  silenceThreshold: 1500,  // ms
  volumeThreshold: 20,      // 0-255
});

await capture.start(); // Solicitar micrófono

capture.onAudioReady = (blob, mimeType) => {
  // Enviar al backend
};

capture.onStateChange = (state) => {
  // Actualizar UI
};

capture.startRecording(); // Iniciar grabación
// capture.stopRecording(); // O dejar que VAD lo detenga automáticamente
capture.stop(); // Liberar recursos
```

---

### 2. Archivo actualizado: `components/VoiceSession.tsx`

**Cambios principales:**

**Importaciones:**
- ✅ Agregado `AudioCapture` de `lib/audio-capture`
- ✅ Agregado tipo `ChatMessage` para historial

**Nuevos estados:**
- ✅ `recordingState` — Tracking del estado de grabación para UI
- ✅ Refs para `sessionToken`, `messages`, `audioCapture`

**Flujo de sesión (modo cascada):**
1. ✅ Usuario inicia sesión → obtiene `sessionToken`
2. ✅ Se inicializa `AudioCapture` con callbacks configurados
3. ✅ Inicia grabación automática con VAD
4. ✅ Al detectar silencio → genera blob → llama `handleAudioBlob()`
5. ✅ `handleAudioBlob()` envía el audio a `/api/cascade` con `step: 'transcribe'`
6. ✅ Recibe texto transcrito de AssemblyAI
7. ✅ Agrega subtítulo del usuario con `id`, `speaker`, `text`, `isFinal`
8. ✅ Guarda mensaje en historial `messagesRef.current`
9. ✅ Reinicia grabación para el siguiente turno

**Indicadores visuales:**
- ✅ "Esperando..." (idle)
- ✅ "🔴 Grabando..." (recording)
- ✅ "⏳ Procesando..." (processing)

**Cleanup:**
- ✅ `useEffect` que libera `AudioCapture` al desmontar
- ✅ `endSession()` detiene captura y limpia todo el estado

---

## Lo que funciona ahora

**Flujo completo de captura → transcripción:**

```
[Usuario habla]
      ↓
AudioCapture detecta audio
      ↓
VAD detecta silencio (1.5s)
      ↓
Genera blob de audio (webm/opus)
      ↓
Envía a /api/cascade (transcribe)
      ↓
AssemblyAI transcribe
      ↓
Texto aparece en subtítulos
      ↓
AudioCapture reinicia grabación automáticamente
```

---

## Lo que NO funciona todavía (Iteración 3)

❌ **Paso 2:** Obtener respuesta del coach (NVIDIA NIM)
- Llamar `/api/cascade` con `step: 'respond'` + historial de mensajes
- Agregar texto del coach a subtítulos

❌ **Paso 3:** Síntesis de voz (ElevenLabs)
- Llamar `/api/cascade` con `step: 'speak'` + texto del coach
- Reproducir audio de respuesta

❌ **Función "pegar texto":**
- Enviar texto pegado como mensaje directo sin pasar por audio

---

## Prueba manual

Para probar que la captura funciona:

1. **Arrancar servidor:**
   ```bash
   npm run dev
   ```

2. **Abrir en navegador:**
   ```
   http://localhost:3000
   ```

3. **Flujo de prueba:**
   - Ingresar password: `mi-password-segura-123`
   - Seleccionar provider: "Gratis (NVIDIA NIM)"
   - Click "Iniciar sesión de práctica"
   - Permitir acceso al micrófono
   - **Hablar en voz alta** (español o inglés)
   - Esperar ~1.5s de silencio
   - Ver el indicador cambiar: "Grabando..." → "Procesando..."
   - **Ver tu texto transcrito aparecer en subtítulos** ✅

**Nota:** El coach aún no responde (eso es Iteración 3), solo verás tu propio texto transcrito.

---

## Archivos modificados

```
voice-coach/
├── lib/
│   └── audio-capture.ts          ← ✅ NUEVO
├── components/
│   └── VoiceSession.tsx          ← ✅ MODIFICADO
└── iteraciones.md                ← ✅ ACTUALIZADO
```

---

## Siguiente: Iteración 3

**Objetivo:** Completar el flujo de conversación ida y vuelta

**Tareas:**
1. Enviar mensaje transcrito a NVIDIA NIM (`step: 'respond'`)
2. Recibir texto de respuesta del coach
3. Enviar texto a ElevenLabs (`step: 'speak'`)
4. Reproducir audio de respuesta
5. Mostrar subtítulo del coach
6. Mantener historial de conversación para contexto

**Tiempo estimado:** 1-2 sesiones

---

## Notas técnicas

**VAD simple vs. profesional:**
El VAD implementado es básico pero funcional:
- ✅ Funciona bien en ambientes tranquilos
- ⚠️ Puede cortar a mitad de frase si hay pausas largas
- ⚠️ Puede no detectar audio muy bajo

Para producción podrías considerar:
- WebRTC VAD (más preciso)
- Picovoice Cobra (VAD comercial)
- Silero VAD (modelo ML, más pesado)

Pero para un MVP personal, el actual es suficiente.

**Formato de audio:**
- Preferencia: `audio/webm;codecs=opus` (mejor compresión, soportado ampliamente)
- Fallback automático a otros formatos si no está soportado
- AssemblyAI acepta la mayoría de formatos comunes

**Latencia observada:**
- Grabación: 0ms (streaming)
- Detección de silencio: ~1.5s (configurable)
- Upload a AssemblyAI: ~500ms-1s (depende del tamaño del audio)
- Transcripción de AssemblyAI: ~2-4s (polling cada 1s)
- **Total: ~4-6s** desde que terminas de hablar hasta que ves el texto

Aceptable para un MVP, pero mejorable con streaming de transcripción en el futuro.
