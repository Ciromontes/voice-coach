> ⚠️ **Documento histórico.** Ya no es el plan vigente: lo reemplaza [ObjetivosNoviembre/](./ObjetivosNoviembre). Puede contradecir el código y el plan actual (p. ej. mezcla de idiomas por nivel, modelo y TTS).

# Voice Coach - ROADMAP 2: Integración TTS Alternativo

Plan de implementación para integrar proveedores de TTS gratuitos y resolver el problema de límite de créditos de ElevenLabs.

---

## 🎯 Objetivo

Tener **tres opciones de TTS** configurables para que el usuario decida cuál usar según disponibilidad de créditos:

1. **NVIDIA Magpie TTS** (gratuito, sin límites) - **PRIORITARIO**
2. **Google Gemini TTS** (gratuito con límites diarios)
3. **ElevenLabs** (premium, solo cuando haya créditos)

---

## 📋 FASE 1: Integrar NVIDIA Magpie TTS Multilingual (PRIORIDAD ALTA)

### ✅ Ventajas
- **Costo:** $0, sin límite de créditos en tier gratuito
- **API Key:** Ya la tienes (`NVIDIA_API_KEY`) - cero configuración nueva
- **Idiomas:** en-US y es-US nativos - exactamente lo que necesitas
- **Voces:** Masculina y femenina por idioma
- **Calidad:** Natural y clara, suficiente para práctica conversacional
- **Endpoint:** `build.nvidia.com` (mismo que usas para traducción)

### 🔧 Implementación

#### 1.1 Investigar la API de NVIDIA Magpie TTS
**Tarea:** Buscar documentación oficial en `build.nvidia.com/magpie-tts-multilingual`

**Información a obtener:**
- Endpoint exacto de la API
- Formato de la petición (JSON body esperado)
- Parámetros disponibles: idioma, voz, velocidad, etc.
- Formato de respuesta: ¿PCM raw? ¿WAV? ¿Qué sample rate?
- Límites del tier gratuito (requests por minuto/día)

**Ejemplo esperado de petición (validar contra docs):**
```json
{
  "text": "Hello, how are you?",
  "language": "en-US",
  "voice": "female", // o el nombre específico de la voz
  "sample_rate": 22050
}
```

#### 1.2 Crear el proveedor NVIDIA TTS en el código

**Archivo:** `lib/providers/nvidia-tts.ts`

```typescript
import { config } from '@/lib/config';

interface NvidiaTTSOptions {
  text: string;
  language: 'en-US' | 'es-US';
  voice: 'male' | 'female';
}

export async function nvidiaTTS(options: NvidiaTTSOptions): Promise<ArrayBuffer> {
  const response = await fetch('https://build.nvidia.com/...[ENDPOINT_A_CONFIRMAR]', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${config.nvidia.apiKey()}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      text: options.text,
      language: options.language,
      voice: options.voice,
      // ... otros parámetros según docs
    }),
  });

  if (!response.ok) {
    throw new Error(`NVIDIA TTS failed (${response.status}): ${await response.text()}`);
  }

  // Si devuelve PCM raw, puede necesitar conversión a WAV/MP3
  return response.arrayBuffer();
}
```

#### 1.3 Actualizar la interfaz CascadeProvider

**Archivo:** `lib/providers/types.ts`

```typescript
export interface CascadeProvider {
  transcribe(audio: ArrayBuffer, mimeType: string): Promise<string>;
  respond(messages: ChatMessage[]): Promise<string>;
  
  // Nuevo: speak ahora acepta idioma para seleccionar voz correcta
  speak(text: string, options?: { language?: 'en' | 'es'; voice?: 'male' | 'female' }): Promise<ArrayBuffer>;
}
```

#### 1.4 Detectar idioma del texto para TTS

**Archivo:** `lib/language-detector.ts`

```typescript
/**
 * Detecta si el texto está principalmente en inglés o español.
 * Método simple basado en palabras comunes (suficiente para este caso).
 */
export function detectLanguage(text: string): 'en' | 'es' {
  const spanishWords = /\b(el|la|los|las|de|que|es|en|y|a|un|una|por|con|para|como|pero|hola|bien|muy|todo|hacer|estar|tener|ser)\b/gi;
  const englishWords = /\b(the|is|are|you|your|to|of|and|a|in|it|for|on|with|as|at|be|this|have|from|or|one|had|but|what|all|were|we|when|there|can|an)\b/gi;
  
  const spanishMatches = (text.match(spanishWords) || []).length;
  const englishMatches = (text.match(englishWords) || []).length;
  
  return spanishMatches > englishMatches ? 'es' : 'en';
}
```

#### 1.5 Actualizar nvidia-cascade.ts para usar NVIDIA TTS

**Archivo:** `lib/providers/nvidia-cascade.ts`

```typescript
import { nvidiaTTS } from './nvidia-tts';
import { detectLanguage } from '@/lib/language-detector';

async speak(text: string): Promise<ArrayBuffer> {
  console.log('[nvidia-cascade] Generando TTS con NVIDIA Magpie:', {
    textLength: text.length,
    preview: text.substring(0, 50),
  });

  // Detectar idioma del texto
  const language = detectLanguage(text);
  const nvidiaLang = language === 'es' ? 'es-US' : 'en-US';
  
  // Truncar si es muy largo (validar límites de NVIDIA)
  const maxLength = 2000;
  const textToSpeak = text.length > maxLength ? text.substring(0, maxLength) : text;

  // Usar NVIDIA TTS en lugar de ElevenLabs
  const audio = await nvidiaTTS({
    text: textToSpeak,
    language: nvidiaLang,
    voice: 'female', // TODO: hacer configurable
  });

  console.log('[nvidia-cascade] TTS exitoso con NVIDIA');
  return audio;
}
```

#### 1.6 Manejar formato de audio PCM (si es necesario)

Si NVIDIA devuelve PCM raw y el frontend espera WAV/MP3:

**Opción A:** Convertir PCM a WAV en el backend
```typescript
import { Readable } from 'stream';
import ffmpeg from 'fluent-ffmpeg';

async function pcmToWav(pcmBuffer: ArrayBuffer, sampleRate: number): Promise<ArrayBuffer> {
  // Usar ffmpeg o librería similar para convertir
  // ...
}
```

**Opción B:** Reproducir PCM directamente en el frontend
```typescript
// En el cliente, usar Web Audio API
const audioContext = new AudioContext();
const audioBuffer = await audioContext.decodeAudioData(arrayBuffer);
```

#### 1.7 Probar con audio de prueba

```bash
# Crear script de prueba
node scripts/test-nvidia-tts.js
```

**Contenido del script:**
```javascript
const { nvidiaTTS } = require('./lib/providers/nvidia-tts');

async function test() {
  console.log('Probando NVIDIA TTS...');
  
  // Prueba en inglés
  const audioEn = await nvidiaTTS({
    text: "Hello! I'm Sophia, your English coach.",
    language: 'en-US',
    voice: 'female',
  });
  console.log('Audio EN generado:', audioEn.byteLength, 'bytes');
  
  // Prueba en español
  const audioEs = await nvidiaTTS({
    text: "Hola, soy Sophia y voy a ayudarte a practicar inglés.",
    language: 'es-US',
    voice: 'female',
  });
  console.log('Audio ES generado:', audioEs.byteLength, 'bytes');
}

test().catch(console.error);
```

---

## 📋 FASE 2: Integrar Google Gemini TTS (PRIORIDAD MEDIA)

### ✅ Ventajas
- **Costo:** $0 en tier gratuito
- **API Key:** Ya la tienes (`GEMINI_API_KEY=AIzaSyCXSRhCgBUgjRpdiwcTd_vWZew_Pv4D3T0`)
- **Idiomas:** Más de 70, incluidos en-US y es-US
- **Control de estilo:** Instrucciones en lenguaje natural ("tono paciente y alentador")
- **Calidad:** Alta, comparable a servicios premium

### ⚠️ Consideraciones
- Límites de requests por minuto/día en tier gratuito
- Necesita manejo de error 429 con fallback
- Formato PCM 16-bit (requiere conversión si frontend espera MP3)

### 🔧 Implementación

#### 2.1 Configurar Gemini SDK

```bash
npm install @google/generative-ai
```

**Archivo:** `.env.local`
```bash
GEMINI_API_KEY=AIzaSyCXSRhCgBUgjRpdiwcTd_vWZew_Pv4D3T0
GEMINI_TTS_MODEL=gemini-2.5-flash-tts  # Estable
```

#### 2.2 Crear el proveedor Gemini TTS

**Archivo:** `lib/providers/gemini-tts.ts`

```typescript
import { GoogleGenerativeAI } from '@google/generative-ai';
import { config } from '@/lib/config';

interface GeminiTTSOptions {
  text: string;
  language: 'en' | 'es';
  style?: string; // Instrucción de estilo en lenguaje natural
}

export async function geminiTTS(options: GeminiTTSOptions): Promise<ArrayBuffer> {
  const genAI = new GoogleGenerativeAI(config.gemini.apiKey());
  const model = genAI.getGenerativeModel({ model: config.gemini.ttsModel });

  // Construir prompt con estilo
  const styleInstruction = options.style || 
    'Lee esto con tono paciente y alentador, como un profesor de idiomas amigable';
  
  const prompt = `${styleInstruction}. Texto: "${options.text}"`;

  try {
    const result = await model.generateContent({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.7,
        // ... otros parámetros según docs
      },
    });

    // Extraer audio de la respuesta (formato a confirmar en docs)
    const audioData = result.response.audio(); // Método a validar
    return audioData;
    
  } catch (error: any) {
    if (error.status === 429) {
      throw new Error('QUOTA_EXCEEDED');
    }
    throw error;
  }
}
```

#### 2.3 Implementar fallback en caso de límite excedido

**Archivo:** `lib/providers/nvidia-cascade.ts`

```typescript
async speak(text: string): Promise<ArrayBuffer> {
  const language = detectLanguage(text);
  
  // Intentar primero con Gemini (si está configurado)
  if (config.tts.preferredProvider === 'gemini') {
    try {
      return await geminiTTS({ text, language });
    } catch (error: any) {
      if (error.message === 'QUOTA_EXCEEDED') {
        console.warn('[TTS] Gemini quota exceeded, falling back to NVIDIA');
        // Continuar con fallback
      } else {
        throw error;
      }
    }
  }
  
  // Fallback a NVIDIA TTS
  return await nvidiaTTS({
    text,
    language: language === 'es' ? 'es-US' : 'en-US',
    voice: 'female',
  });
}
```

---

## 📋 FASE 3: Mantener ElevenLabs como opción premium (PRIORIDAD BAJA)

### 🔧 Implementación

#### 3.1 Agregar selector de proveedor TTS

**Archivo:** `.env.local`
```bash
# Prioridad de proveedores: nvidia, gemini, elevenlabs
TTS_PROVIDER=nvidia
```

**Archivo:** `lib/config.ts`
```typescript
export const config = {
  // ...
  tts: {
    provider: process.env.TTS_PROVIDER ?? 'nvidia',
    preferredProvider: process.env.TTS_PROVIDER ?? 'nvidia',
  },
};
```

#### 3.2 Implementar switch de proveedores

**Archivo:** `lib/providers/nvidia-cascade.ts`

```typescript
async speak(text: string): Promise<ArrayBuffer> {
  const language = detectLanguage(text);
  const provider = config.tts.provider;

  switch (provider) {
    case 'nvidia':
      return await nvidiaTTS({ text, language: language === 'es' ? 'es-US' : 'en-US', voice: 'female' });
    
    case 'gemini':
      return await geminiTTS({ text, language });
    
    case 'elevenlabs':
      // Solo si hay créditos disponibles
      const voiceId = config.elevenlabs.voiceId;
      return await elevenLabsTTS({ text, voiceId });
    
    default:
      throw new Error(`Unknown TTS provider: ${provider}`);
  }
}
```

---

## 📋 FASE 4: Actualizar documentación

### 4.1 Actualizar CLAUDE.md

Agregar sección:

```markdown
## Proveedor de TTS

**Motor principal:** NVIDIA Magpie TTS Multilingual
- Gratuito, sin límite de créditos
- Misma API key que el resto de servicios NVIDIA
- Voces nativas en inglés (en-US) y español (es-US)

**Fallback:** Google Gemini TTS
- Gratuito con límites diarios
- Se activa automáticamente si NVIDIA falla

**Uso opcional:** ElevenLabs
- Solo cuando el usuario tenga créditos disponibles
- Se activa manualmente cambiando `TTS_PROVIDER=elevenlabs` en `.env.local`
- **NO usar en el coach conversacional por defecto** - reservado exclusivamente para otros proyectos

### ¿Por qué no usar ElevenLabs en el coach?

El coach conversacional consume muchos créditos porque genera audio constantemente durante sesiones de 5-10 minutos. NVIDIA y Gemini son gratuitos y suficientemente buenos para práctica conversacional. ElevenLabs queda reservado para casos donde la calidad "premium" es crítica (ej: doblaje de video).
```

### 4.2 Actualizar README.md

Agregar instrucciones:

```markdown
## Variables de Entorno

### TTS (Text-to-Speech)

El coach soporta tres proveedores de TTS. Configura `TTS_PROVIDER` según disponibilidad:

```bash
# Opción 1: NVIDIA (recomendado, gratis, sin límites)
TTS_PROVIDER=nvidia
NVIDIA_API_KEY=tu_key_de_nvidia

# Opción 2: Gemini (gratis con límites diarios)
TTS_PROVIDER=gemini
GEMINI_API_KEY=tu_key_de_gemini

# Opción 3: ElevenLabs (solo si tienes créditos)
TTS_PROVIDER=elevenlabs
ELEVENLABS_API_KEY=tu_key_de_elevenlabs
```

**Recomendación:** Usar NVIDIA como provider principal.
```

---

## ✅ Checklist de Implementación

### NVIDIA Magpie TTS (Prioridad 1)
- [ ] Investigar API oficial en build.nvidia.com
- [ ] Crear `lib/providers/nvidia-tts.ts`
- [ ] Crear `lib/language-detector.ts`
- [ ] Actualizar `nvidia-cascade.ts` para usar NVIDIA TTS
- [ ] Probar con script de prueba
- [ ] Manejar formato de audio (PCM → WAV si es necesario)
- [ ] Integrar al flujo completo del coach
- [ ] Probar conversación completa en inglés y español

### Gemini TTS (Prioridad 2)
- [ ] Instalar `@google/generative-ai`
- [ ] Crear `lib/providers/gemini-tts.ts`
- [ ] Implementar fallback en caso de quota exceeded
- [ ] Agregar variable `GEMINI_API_KEY` a `.env.local`
- [ ] Probar con script de prueba
- [ ] Integrar al flujo con fallback automático

### Selector de proveedores (Prioridad 3)
- [ ] Agregar variable `TTS_PROVIDER` a config
- [ ] Implementar switch en `nvidia-cascade.ts`
- [ ] Mantener ElevenLabs como opción manual

### Documentación (Prioridad 4)
- [ ] Actualizar `CLAUDE.md` con decisión de arquitectura
- [ ] Actualizar `README.md` con instrucciones
- [ ] Actualizar `.env.example`

---

## 🎯 Orden de Ejecución Recomendado

1. **Día 1:** Investigar y probar NVIDIA Magpie TTS (Fase 1.1 - 1.7)
2. **Día 2:** Integrar NVIDIA TTS al flujo completo (Fase 1.8)
3. **Día 3:** Probar Gemini TTS (Fase 2.1 - 2.3)
4. **Día 4:** Implementar selector de proveedores (Fase 3)
5. **Día 5:** Documentación y testing final (Fase 4)

---

## 🚀 Resultado Esperado

Al final de este roadmap, tendrás:

✅ Coach funcionando con TTS **100% gratuito** (NVIDIA)
✅ Fallback automático a Gemini si NVIDIA falla
✅ ElevenLabs disponible como opción manual cuando tengas créditos
✅ Documentación clara de por qué cada proveedor se usa en cada contexto
✅ Zero preocupación por quedarte sin créditos durante práctica
