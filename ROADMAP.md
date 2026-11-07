> ⚠️ **Documento histórico.** Ya no es el plan vigente: lo reemplaza [ObjetivosNoviembre/](./ObjetivosNoviembre). Puede contradecir el código y el plan actual (p. ej. mezcla de idiomas por nivel, modelo y TTS).

# Voice Coach - Roadmap de Mejoras

Guía de implementación organizada por prioridad y dependencias.

---

## 🎯 FASE 1: Adaptación Inteligente al Nivel (CORE)
**Objetivo:** Coach que se adapta al nivel del estudiante y mezcla idiomas de forma pedagógica

### 1.1 Sistema de Niveles
- [ ] Agregar selector de nivel antes de iniciar sesión (A1, A2, B1, B2, C1, C2)
- [ ] Guardar nivel seleccionado en el estado de la sesión
- [ ] Mostrar nivel actual en el header durante la sesión

### 1.2 Mezcla Inteligente de Idiomas
**Reglas por nivel:**

- **A1 (Principiante):**
  - 25% inglés, 75% español
  - Vocabulario: presente simple, 500 palabras básicas
  - Preguntas: abiertas pero simples (What do you like? Where do you live?)
  - Coach inicia: "Hola, vamos a practicar inglés. Te voy a hacer preguntas sencillas..."

- **A2 (Elemental):**
  - 50% inglés, 50% español
  - Vocabulario: pasado simple, presente continuo, 1000 palabras
  - Preguntas: más complejas con "Why" y "How"
  - Coach inicia: "Hi! Let's practice. Vamos a conversar sobre..."

- **B1 (Intermedio):**
  - 75% inglés, 25% español
  - Vocabulario: presente perfecto, condicionales, 2000 palabras
  - Preguntas: requieren explicación y opinión
  - Coach inicia en inglés, cambia a español solo para correcciones

- **B2+ (Avanzado):**
  - 95% inglés, 5% español (solo correcciones críticas)
  - Vocabulario: todos los tiempos, phrasal verbs, expresiones idiomáticas
  - Preguntas: abstractas, debates, argumentación
  - Coach casi siempre en inglés

**Implementación:**
```typescript
// En lib/config.ts - agregar al COACH_SYSTEM_PROMPT dinámico
const LEVEL_CONFIGS = {
  A1: {
    englishPercent: 25,
    vocabulary: 'presente simple, vocabulario básico (500 palabras)',
    questionComplexity: 'preguntas abiertas simples (What, Where, Who)',
    coachIntro: 'Hola, vamos a practicar inglés juntos. Te haré preguntas sencillas.',
  },
  A2: { ... },
  // ...
};

export function getCoachPrompt(level: string) {
  const config = LEVEL_CONFIGS[level];
  return `
Eres Sophia, coach de idiomas adaptada al nivel ${level}.

REGLAS DE MEZCLA DE IDIOMAS:
- Usa ${config.englishPercent}% inglés y ${100-config.englishPercent}% español.
- ${config.vocabulary}
- ${config.questionComplexity}

INICIO DE CONVERSACIÓN:
"${config.coachIntro}"

...
  `;
}
```

### 1.3 Traducciones en Línea (Subtítulos Bilingües)
- [ ] Cuando el coach habla en inglés, mostrar traducción en español en rojo debajo
- [ ] Formato: 
  ```
  Sophia: Your name is the same as my niece's name.
          Tu nombre es igual al de mi sobrina. [en rojo/gris]
  ```
- [ ] Solo para niveles A1-B1, desactivar en B2+

**Implementación:**
- Backend devuelve `{originalText, translation}` cuando habla en inglés
- Frontend muestra ambos en `Subtitles.tsx`
- Usar API de traducción (DeepL gratuito o Google Translate)

### 1.4 Retroalimentación Natural y Constructiva
**Patrón de corrección:**
```
Usuario: "your name is equal to my daughter of my sister"

Coach (A1/A2): 
"¡Buena intención! Pero suena más natural así: 
'Your name is the same as my niece's name.'
- 'equal to' → 'the same as' (más común)
- 'daughter of my sister' → 'niece' (una palabra)
¿Entiendes la diferencia? Now tell me..."

Coach (B1+):
"Good try! Just a quick note: we usually say 'the same as' 
instead of 'equal to' in this context. And 'daughter of my 
sister' = 'niece' (one word). So: 'Your name is the same 
as my niece's name.' Make sense? Now..."
```

**Implementación:**
- Agregar instrucción en el system prompt sobre estilo de corrección por nivel
- A1/A2: correcciones en español con explicación detallada
- B1: correcciones en inglés simple
- B2+: correcciones en inglés nativo

### 1.5 Español sin Acento Gringo
**Desafío:** ElevenLabs solo tiene voces nativas en inglés/español por separado

**Solución:** Usar dos voces diferentes:
- Voz en inglés: ElevenLabs voice UK/US (según preferencia)
- Voz en español: ElevenLabs voice española/latinoamericana nativa

**Implementación:**
- Detectar idioma de cada frase en el backend (langdetect o regex simple)
- Si frase en español → usar `ELEVENLABS_VOICE_SPANISH`
- Si frase en inglés → usar `ELEVENLABS_VOICE_ENGLISH`
- Si respuesta mixta → dividir en frases, sintetizar por separado, concatenar audio

---

## 🎨 FASE 2: Personalización de Voz y Duración

### 2.1 Selector de Duración (5 o 10 minutos)
- [ ] Agregar toggle en `ProviderSelector.tsx`: "Duración: 5 min | 10 min"
- [ ] Pasar duración seleccionada al endpoint `/api/session`
- [ ] Backend ajusta `SESSION_MAX_MINUTES` por sesión
- [ ] Timer en UI se ajusta automáticamente

### 2.2 Selector de Voz (Acento y Género)
**Opciones:**
- 🇬🇧 UK Female (voz actual: EXAVITQu4vr4xnSDxMaL)
- 🇬🇧 UK Male (TxGEqnHWrfWFTfGW9XjX - Josh)
- 🇺🇸 US Female (21m00Tcm4TlvDq8ikWAM - Rachel)
- 🇺🇸 US Male (pNInz6obpgDQGcFmaJgB - Adam)

**Implementación:**
```typescript
// En ProviderSelector.tsx
<select>
  <option value="uk-female">🇬🇧 UK - Femenino</option>
  <option value="uk-male">🇬🇧 UK - Masculino</option>
  <option value="us-female">🇺🇸 US - Femenino</option>
  <option value="us-male">🇺🇸 US - Masculino</option>
</select>
```

- [ ] Agregar selector de voz en UI pre-sesión
- [ ] Pasar `voiceId` al backend en `/api/session`
- [ ] Backend usa el `voiceId` seleccionado en todas las llamadas TTS

### 2.3 Voces en Español Nativas
- [ ] Agregar voces de ElevenLabs en español:
  - 🇪🇸 España - Masculino/Femenino
  - 🇲🇽 México - Masculino/Femenino
- [ ] Selector separado: "Voz en inglés" | "Voz en español"

---

## 🌌 FASE 3: Efectos Visuales (Galaxia Palpitante)

### 3.1 Canvas de Fondo Animado
**Objetivo:** Background con partículas/ondas que reaccionan al audio

**Implementación:**
```typescript
// Nuevo componente: components/GalaxyBackground.tsx
- Canvas en fullscreen detrás de la UI
- Sistema de partículas con Three.js o Canvas API puro
- Colores: azul/morado/rosa (relajantes)
- Reacciona a:
  * Volumen del micrófono (cuando usuario habla)
  * Reproducción de audio del coach
```

**Efectos por estado:**
- **Idle:** Ondas suaves, rotación lenta
- **Recording:** Partículas se expanden desde el centro
- **Processing:** Pulso rítmico
- **Playing audio:** Ondas sincronizadas con frecuencia de la voz

**Librerías sugeridas:**
- `three.js` (3D, más complejo pero espectacular)
- `p5.js` (2D, más simple)
- Canvas API nativo (más ligero, menos features)

**Prioridad:** Baja (no afecta funcionalidad, solo estética)

### 3.2 Modo de Alto Contraste
- [ ] Toggle para desactivar efectos visuales (accesibilidad)
- [ ] Background sólido como alternativa

---

## 🚀 FASE 4: Optimizaciones Finales

### 4.1 Caché de Traducciones
- [ ] Guardar traducciones en sessionStorage durante la sesión
- [ ] Evita re-traducir frases repetidas

### 4.2 Pre-carga de Audio del Coach
- [ ] Mientras usuario habla, pre-cargar voz del coach en background
- [ ] Reduce latencia percibida

### 4.3 Analítica Básica (Opcional)
- [ ] Contador de minutos usados por nivel
- [ ] Palabras nuevas aprendidas por sesión
- [ ] Mostrar resumen al final: "Hoy practicaste X minutos, aprendiste Y palabras"

---

## 📋 Orden de Implementación Recomendado

### Sprint 1 (Más Importante - Core Pedagógico)
1. Sistema de niveles (1.1)
2. Mezcla inteligente de idiomas (1.2)
3. Retroalimentación natural (1.4)

### Sprint 2 (UX Esencial)
4. Selector de duración (2.1)
5. Español sin acento gringo - dos voces (1.5)
6. Selector de voz inglesa (2.2)

### Sprint 3 (Mejoras Avanzadas)
7. Traducciones en línea (1.3)
8. Voces en español nativas (2.3)

### Sprint 4 (Polish y Efectos)
9. Galaxia palpitante (3.1)
10. Optimizaciones finales (4.1, 4.2)

---

## ✅ Ya Implementado

- [x] Transcripción en tiempo real (AssemblyAI)
- [x] Respuestas del coach (NVIDIA NIM DeepSeek)
- [x] Síntesis de voz (ElevenLabs)
- [x] Timestamps visibles en mensajes
- [x] Botón de replay de audio del coach
- [x] Botón de micrófono circular fijo
- [x] Layout estilo ChatGPT
- [x] Área de texto para enviar párrafos
- [x] Sesiones de 5 minutos con timer
- [x] Coach con nombre (Sophia)
- [x] Migración a pnpm (seguridad)
- [x] Optimización de latencia (polling 250ms)

---

## 📝 Notas de Implementación

### Latencia Objetivo
- Mantener latencia total < 15 segundos por turno
- Traducciones: usar caché agresivo
- Dos voces: sintetizar en paralelo cuando sea posible

### Testing por Nivel
Crear conversaciones de prueba para cada nivel:
- A1: "Where are you from?" → respuesta esperada
- A2: "What did you do yesterday?" → respuesta esperada
- B1: "How would you describe your personality?" → respuesta esperada
- B2: "What's your opinion on remote work?" → respuesta esperada

### Prompts Dinámicos
El `COACH_SYSTEM_PROMPT` debe construirse dinámicamente con:
- Nivel del estudiante
- Porcentaje de mezcla idioma
- Estilo de corrección
- Complejidad de preguntas

---

## 🎯 Criterios de Éxito

**Sprint 1 (Core Pedagógico):**
- Usuario A1 recibe 75% español, preguntas simples
- Usuario B1 recibe 75% inglés, preguntas complejas
- Correcciones naturales y constructivas en idioma apropiado

**Sprint 2 (UX Esencial):**
- Usuario puede elegir duración (5 o 10 min)
- Coach habla español neutro (sin acento gringo)
- Usuario puede elegir acento inglés (UK/US)

**Sprint 3 (Avanzado):**
- Traducciones aparecen automáticamente para A1-B1
- Dos voces funcionan sin aumentar latencia >2 segundos

**Sprint 4 (Polish):**
- Efectos visuales relajantes y no distractores
- Latencia total sigue < 15 seg/turno
- Accesibilidad: modo sin efectos funciona

---

**Última actualización:** 2026-07-02  
**Versión actual:** MVP con stack híbrido gratuito  
**Próximo milestone:** Sprint 1 - Sistema de Niveles
