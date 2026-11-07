# Roadmap de ejecución — Voice Coach (noviembre)

Complementa [estadoActual.md](./estadoActual.md) (dónde estamos) y
[ObjetivosYVision.md](./ObjetivosYVision.md) (a dónde vamos).
**Este documento es un plan: no se ha cambiado código todavía.**

## 0. Conclusiones que guían el plan

1. **Medir antes de optimizar.** Ya hay logs `⏱️`; la línea base manda sobre las suposiciones.
2. **Lo pedagógico va primero** (niveles, brevedad, corrección implícita): cuesta $0, es de bajo
   riesgo y además **reduce la latencia** (menos tokens y menos audio).
3. **La latencia es un problema de arquitectura**, no de un solo proveedor: serie de 3 llamadas,
   sin streaming, ASR por sondeo. Cambiar de modelo sin cambiar el flujo apenas ayuda.
4. **Gemini entra como un proveedor más**, tras un benchmark, dentro de una cadena con respaldo.
5. **Cada mejora respeta las decisiones fijas**: sin BD, sin cuentas, sin persistir
   conversaciones, keys solo en servidor, proveedores de voz gratuitos.
6. **Un cambio a la vez**, con criterio de aceptación medible y reversible (flags por variable de entorno).
7. **"Hablar con apoyo" es de alta prioridad y entra en la Fase 1**, no después. Para no pagar una
   llamada extra ni retrasar el audio, el modelo devuelve **en una sola respuesta** varias secciones
   con etiquetas: lo que Sophia **dice** (va al TTS), su **traducción**, las **ayudas** y su traducción,
   y el **vocabulario**. Solo la sección hablada se sintetiza; el resto es solo texto en pantalla.
8. **Todo se traduce al español en todos los niveles.** Lo que cambia por nivel es el valor por
   defecto (abierto/plegado), no la disponibilidad. Esto reemplaza la idea inicial de un
   `/api/translate` en la ruta crítica: la traducción de Sophia sale en la misma respuesta.

## 1. Arquitectura propuesta (hipótesis por validar)

> **Estado: propuesta, no decisión.** Nada de esta sección existe en el código ni está validado.
> Es la mejor apuesta *actual*; cada pieza tiene una compuerta de validación (1.0) y se descarta
> o se cambia si la medición dice otra cosa. Lo vigente está en [CLAUDE.md](../CLAUDE.md).

### 1.0 Hipótesis y cómo se validan

| # | Hipótesis (no verificada) | Cómo se valida | Si falla |
|---|---|---|---|
| H1 | La mayor parte de la latencia está en ASR y en respuestas largas, no solo en el LLM | Línea base de 10 turnos (Fase 0) | Reordenar prioridades de la Fase 2 |
| H2 | Respuestas cortas por nivel recortan latencia notable sin perder calidad | Fase 1 + re-medición (2A) | Atacar ASR/TTS primero |
| H3 | `nemotron-3.5-lightning` sigue bien un formato con etiquetas (`say`/`say_es`/`support`) | **Prueba de concepto en Fase 0** con 20 turnos en 4 niveles | JSON estricto, o 2 llamadas (habla / ayudas) |
| H4 | Gemini (u otro) mejora latencia o calidad frente a NVIDIA | Benchmark 2B con las mismas entradas | Se mantiene NVIDIA |
| H5 | Otro ASR mejora tiempo y precisión con acento hispanohablante | Benchmark 2B | Se mantiene AssemblyAI |
| H6 | El streaming por frases compensa su complejidad | Compuerta tras 2A/2B: solo si no se cumple la meta | Se omite 2C |
| H7 | Cadenas con respaldo por etapa son necesarias con 4 usuarios | Observar fallos/cuotas reales en uso | Solo respaldo en TTS |
| H8 | El ZIP en navegador es viable en móviles con ~5 audios | Prueba en iOS y Android en Fase 3 | Descargas sueltas |

### 1.1 Principios

- **Una interfaz por etapa**, no un "proveedor cascada" monolítico: `ASR`, `LLM`, `TTS`.
  Hoy `CascadeProvider` junta las tres y `lib/tts/` va aparte.
- **Cadena con respaldo por etapa**: lista ordenada de motores + *timeout* + reintento + salto
  al siguiente (con un *circuit breaker* simple en memoria; sin BD).
- **El servidor es la fuente de verdad**: nivel, modo y límites viajan **firmados en el token**;
  el cliente no puede inyectar prompts ni roles.
- **Un solo endpoint de turno con streaming** (`/api/turn`) en lugar de tres viajes.
- **Prompts como código versionado**, generados por `nivel × modo`, con pruebas.
- **UI separada de la lógica**: hooks para sesión y audio, componentes puros para presentación.

### 1.2 Flujo propuesto de un turno (depende de H3 y H6)

```mermaid
sequenceDiagram
    participant U as Navegador
    participant T as /api/turn (stream NDJSON)
    participant A as ASR (cadena)
    participant L as LLM (cadena, streaming)
    participant V as TTS (cadena)

    U->>T: audio + token (nivel, modo, historial recortado)
    T->>A: transcribir
    A-->>T: texto
    T-->>U: evento {transcript}
    T->>L: prompt(nivel, modo) + historial, stream
    L-->>T: tokens...
    T-->>U: eventos {text_delta}
    Note over T: al completar cada frase → TTS
    T->>V: frase 1
    V-->>T: audio 1
    T-->>U: evento {audio, seq:1}  ← el usuario ya oye a Sophia
    T->>V: frase 2 ...
    T-->>U: eventos {audio, seq:n} y {done}
    U-->>T: (opcional, aparte) /api/translate · /api/vocab
```

**Formato de la respuesta del LLM (una sola llamada, con orden pensado para la latencia):**
la sección que se habla va **primero**, para que el TTS arranque mientras el modelo sigue escribiendo
traducción y ayudas, que no están en la ruta crítica del audio.

```
<say>      texto que Sophia dice (idioma meta)  →  TTS                     </say>
<say_es>   traducción al español                →  solo pantalla           </say_es>
<support>                                          (solo si "Hablar con apoyo" está activo)
  <idea>     sugerencia 1 (idioma meta)  <es>traducción</es> </idea> ...
  <vocab>    palabra = significado </vocab> ...
</support>
```

- El servidor analiza el flujo de forma incremental y emite eventos `say`, `say_es`, `support`.
- **Tolerancia a fallos:** si el modelo rompe el formato, se usa todo el texto como `say`, se
  marca `support: null` y se pide la traducción a demanda (`/api/translate`). Nunca se lee en voz alta una etiqueta ni una traducción.
- El nombre exacto de las etiquetas y si se usa JSON o etiquetas se decide en la Fase 1 con `eval-coach`
  (las etiquetas se parsean mejor en streaming; JSON es más estricto).
- `/api/translate` se conserva **solo** para lo que no pasa por esta respuesta: frases del usuario
  y texto pegado, y el caso de respaldo anterior.

### 1.3 Estructura de código propuesta (se construye por fases, no de golpe)

Regla de oro: **no crear una capa hasta que una fase la necesite**. En Fase 1 solo hacen falta
`lib/coach/*`; `pipeline/`, nuevos proveedores y `/api/turn` esperan a su compuerta.

```
lib/
  coach/
    levels.ts          ← A1..B2: límites de palabras, mezcla de idioma, vocabulario, estilo
    support.ts         ← reglas de "Hablar con apoyo" por nivel (nº de ideas, tipo de pista, traducción por defecto)
    modes.ts           ← 'free' | 'daily-text'
    prompts.ts         ← buildCoachPrompt(level, mode, supportOn) · buildReviewPrompt(level)
    response-format.ts ← tipos + parser incremental de <say>/<say_es>/<support>, con respaldo si falla
    guards.ts          ← sanea mensajes del cliente (solo user/assistant, longitudes, nº de turnos)
  pipeline/
    types.ts           ← ASRProvider · LLMProvider · TTSProvider
    registry.ts        ← cadenas por etapa, leídas de config (orden, timeouts)
    fallback.ts        ← ejecución con timeout + salto + circuit breaker en memoria
    timing.ts          ← medición por etapa → logs y cabecera Server-Timing
  providers/
    asr/      assemblyai.ts · groq-whisper.ts? · deepgram.ts? · gemini-audio.ts?
    llm/      nvidia-nim.ts · gemini.ts · openai.ts (ya existe, sin probar)
    tts/      (se reutiliza lib/tts + magpie + elevenlabs bajo la misma interfaz)
  config.ts            ← única lectura de env (se mantiene)
app/api/
  session/route.ts     ← token incluye { provider, level, mode, exp }
  turn/route.ts        ← NUEVO: ASR→LLM→TTS en stream
  translate/route.ts   ← NUEVO (solo frases del usuario, texto pegado y respaldo)
  vocab/route.ts       ← NUEVO ("3 palabras", con traducción)
  feedback/route.ts    ← usa nivel
  cascade/route.ts     ← se conserva hasta que /api/turn sea estable, luego se retira
hooks/
  useVoiceSession.ts · useAudioQueue.ts · useRecorder.ts · useSessionExport.ts
lib/export/
  session-zip.ts       ← arma session.zip en el navegador (audio/, session.md, vocabulary.md, summary.md)
components/            ← presentacionales + nuevo sistema de diseño (ver Fase 4)
scripts/
  bench-asr.ts · bench-llm.ts · bench-tts.ts · eval-coach.ts
```

Los `?` son **candidatos** a evaluar en el benchmark, no decisiones.

### 1.4 Reglas por nivel (borrador inicial; se calibra con `eval-coach`)

| Nivel | Palabras por turno | Idioma | Estilo |
|---|---|---|---|
| A1 | 8–12 | Mezcla con apoyo en español, vocabulario básico | Una pregunta concreta y cerrada/semi-cerrada ("¿Por qué estaba triste Ezequías?") |
| A2 | 15–20 | Mayormente inglés, español para aclarar | Preguntas con "why/how" simples |
| B1 | 25–35 | Inglés; español solo en correcciones | Opinión y explicación |
| B2 | 35–50 | Inglés | Debate, matices, retos amables |

**"Hablar con apoyo" por nivel** (ver [ObjetivosYVision.md](./ObjetivosYVision.md#hablar-con-apoyo-alta-prioridad)):

| Nivel | Ayudas | Traducción por defecto | Vocabulario |
|---|---|---|---|
| A1 | 2–3 respuestas cortas completas | Abierta | 2–4 palabras clave |
| A2 | 2–3 ideas/comienzos de frase más abiertos | Plegada | 3–5 palabras útiles |
| B1 | Solo pistas + 1 pregunta complementaria; **sin** respuestas completas | Plegada | 2–3 expresiones |
| B2 | **Nada por defecto**; si se activa: solo conceptos clave/vocabulario avanzado | Plegada | 2–3 términos avanzados |

Todos los niveles: la traducción **siempre está disponible** con un toque. Las ayudas nunca superan
~1 línea cada una, no forman párrafos y no resuelven la pregunta entera. El `max_tokens` se calcula
como presupuesto de la parte hablada **más** traducción y ayudas, pero el límite de palabras
**habladas** sigue siendo el de la tabla anterior.

Reglas comunes: **una sola pregunta**, corrección implícita (reformular bien la frase),
máximo una explicación gramatical corta por turno, tono cálido y motivador.
Estos números se pasan al prompt **y** a `max_tokens` como tope duro.

### 1.5 Robustez (diseño para crecer sin sobreconstruir)

- Límites por sesión en el token y el servidor: nº máximo de turnos, tamaño de audio,
  longitud de texto pegado y de mensajes, tope de caracteres para TTS.
- Rate limit real por IP (contador efímero; evaluar la protección de Vercel antes que añadir un servicio).
- Observabilidad: logs estructurados con `requestId`, etapa, proveedor, ms, éxito.
- `export const maxDuration` y región cercana a los proveedores en los handlers.
- Si un día hay más usuarios: etiquetas por usuario (`APP_USERS`) y contadores de uso
  **sin contenido**, tal como permite `CLAUDE.md`. Fuera del alcance de noviembre.

## 2. Hoja de ruta por fases

> Duraciones orientativas para una persona trabajando a ratos. Cada fase termina en algo desplegable.

### Fase 0 — Línea base y orden de la casa (1–2 días)

**Objetivo:** partir de verdad, no de suposiciones.

- [ ] **Auditoría de documentos (solo lectura)** antes de programar — ver 2.1 al final de esta fase.
- [ ] **Prueba de concepto de H3**: 20 turnos (4 niveles × 5 entradas) con el modelo actual pidiendo
      el formato etiquetado; medir % de respuestas bien formadas y palabras habladas por nivel.
- [ ] Tomar la **línea base**: 10 turnos en cada nivel de uso real (móvil y PC), anotando
      transcripción / LLM / TTS / total desde los logs `⏱️`. Guardar tabla en `ObjetivosNoviembre/lineaBase.md`.
- [ ] Corregir incoherencias: `.env.example` (modelo EOL), `README.md` e `iteraciones.md` (dicen
      DeepSeek/ElevenLabs), borrar o mover `types/ProximosPasos.md` y
      `arquitectura-coach-voz-bilingue.md` (duplicado). *(Ya hecho: `CLAUDE.md` reescrito como "solo
      lo de hoy" y avisos de "histórico" en `ROADMAP.md`, `ROADMAP2.md` e `iteraciones.md`.)*
- [ ] Mover las lecturas de `process.env` fuera de `config.ts` (`ELEVENLABS_API_KEY`,
      `NVIDIA_TTS_ENDPOINT`) a `lib/config.ts`.
- [ ] Decidir y arreglar el **TTS "Cascada"** (hallazgo 13): ¿Magpie primero y ElevenLabs de respaldo?
- [ ] Ocultar/desactivar "Fluidez (OpenAI)" mientras no funcione.
- [ ] `maxDuration` y región en los handlers; validar `messages` (solo `user`/`assistant`, tamaño/turnos).
- [ ] Tomar las **decisiones pendientes** (sección 4).

**Aceptación:** tabla de línea base creada; resultado de H3 documentado; informe de auditoría sin
contradicciones abiertas; build/typecheck verdes; ningún cliente puede enviar rol `system`
(en `/api/cascade` **y** `/api/feedback`) ni textos sin límite (incluido `/api/tts-benchmark`).

#### 2.1 Auditoría con Antigravity (solo lectura, antes de programar)

Prompt sugerido:

```
Lee, en este orden:
- CLAUDE.md
- ObjetivosNoviembre/estadoActual.md
- ObjetivosNoviembre/ObjetivosYVision.md
- ObjetivosNoviembre/PasosObjetivo.md

No programes y no modifiques archivos. Haz una auditoría completa e identifica:
- contradicciones entre documentos
- incoherencias con el código actual (verifícalas leyendo el código)
- deuda técnica
- riesgos
- complejidad innecesaria o arquitectura especulativa sin hipótesis que la justifique
Entrega un informe ordenado por gravedad, con archivo y línea cuando aplique.
```

Después se corrigen los documentos según el informe y recién entonces se empieza la Fase 1.

### Fase 1 — Cerebro adaptativo (2–4 días) · *mayor impacto percibido, costo $0*

- [ ] `lib/coach/levels.ts`, `modes.ts`, `prompts.ts` (prompt en inglés/español según nivel).
- [ ] El token de sesión incluye `level` y `mode`; `/api/session` los valida.
- [ ] Selector de nivel y modo en pantalla inicial (provisional, sin rediseño).
- [ ] `max_tokens` por nivel + instrucción explícita de brevedad y **una sola pregunta**.
- [ ] Corrección implícita en el prompt; modo `daily-text` con su prompt propio
      (preguntas sobre el texto, aplicación personal).
- [ ] Recorte de historial (últimos N turnos; el texto pegado se conserva como contexto fijo).
- [ ] Prompt de feedback consciente del nivel.
- [ ] **Formato de respuesta estructurado** (`response-format.ts`): `say` / `say_es` / `support`,
      con parser y respaldo si el modelo rompe el formato. Primera versión sin streaming
      (se analiza la respuesta completa); en 2C pasa a incremental.
- [ ] **Traducción de cada turno del coach** en la misma respuesta (`say_es`), para los 4 niveles.
- [ ] **"Hablar con apoyo"** — alta prioridad:
  - [ ] Interruptor visible durante la sesión (activar/desactivar en cualquier momento; el cambio aplica
        desde el **siguiente** turno y se envía en cada petición, no queda guardado en el servidor).
  - [ ] Generación de ideas + traducción + vocabulario según la tabla por nivel (1.4).
  - [ ] Panel bajo la pregunta con el texto de ejemplo "Possible answers / Traducción / Vocabulary"
        (diseño provisional ahora, rediseño en la Fase 4); traducción abierta/plegada según nivel.
  - [ ] Las ayudas **no se leen en voz alta** ni entran al TTS.
  - [ ] Las ayudas de turnos anteriores no se reenvían como contexto al modelo (ahorra tokens y evita
        que el coach "se copie" a sí mismo): solo la parte `say` entra al historial.
- [ ] `scripts/eval-coach.ts`: ~12 entradas fijas × 4 niveles × apoyo on/off; verifica nº de palabras
      habladas, una sola pregunta, ausencia de listas largas, idioma esperado, **presencia de traducción**,
      y para apoyo: nº de ideas por nivel, que en B1/B2 no haya respuestas completas y que no se
      generen párrafos. Revisión humana de una muestra.

**Aceptación:** A1 responde ≤ 12 palabras con una pregunta en ≥ 90 % de los casos de prueba;
B2 ≥ 35 palabras con pregunta de opinión; la latencia **no empeora** (probablemente mejora);
el 100 % de los turnos del coach tiene traducción; con apoyo activo en A1 aparecen 2–3 ideas con
traducción en ≥ 90 % de los turnos; el audio **no** espera a que terminen traducción y ayudas
(medido: tiempo al primer audio igual con apoyo on u off, ±0,5 s).

### Fase 2 — Latencia sin perder calidad (1–2 semanas) · *se hace en tres pasos medibles*

**2A. Victorias rápidas (1–2 días).** Con la Fase 1 hecha:
- [ ] Reducir sondeo/overhead de ASR; confirmar `max_tokens`; evitar modos de "razonamiento"
      del modelo si los hubiera (verificar que `nemotron-3.5-lightning` no emite pensamiento largo).
- [ ] Mostrar la transcripción propia de inmediato y estados claros de espera.
- [ ] Re-medir. **Compuerta:** si se cumple la meta, el resto de la fase se puede posponer.

**2B. Capa de proveedores y benchmark (3–4 días).**
- [ ] Introducir `ASRProvider` / `LLMProvider` / `TTSProvider` y `registry`/`fallback` sin cambiar comportamiento.
- [ ] Añadir candidatos y **compararlos con el mismo conjunto de audios y frases**
      (`bench-*.ts`: p50/p95 de latencia, tasa de error, calidad subjetiva anotada):
  - **LLM:** NVIDIA actual vs. Gemini Flash/Flash-Lite (clave de AI Studio; confirmar límites
    gratuitos y nombres de modelo vigentes en la consola).
  - **ASR:** AssemblyAI actual vs. Groq Whisper (tier gratuito) vs. Deepgram (crédito gratuito)
    vs. Gemini con audio de entrada (podría fusionar ASR+respuesta; probar calidad con
    acento hispanohablante y mezcla ES/EN).
  - **TTS:** medir *tiempo al primer byte* de los motores gratuitos ya integrados; ordenar la cadena por eso.
- [ ] Elegir cadena por etapa (principal + respaldo) y documentar resultados en `ObjetivosNoviembre/benchmark.md`.

**2C. Pipeline en streaming (3–5 días).**
- [ ] `/api/turn` que entrega eventos NDJSON (`transcript`, `say_delta`, `say_es`, `support`, `audio`, `done`, `error`).
- [ ] LLM por *streaming*; parser incremental de las secciones; cortar `say` por frases y enviar al TTS
      **solo** `say`, en paralelo con la generación de traducción y ayudas.
- [ ] Cliente: `useAudioQueue` reproduce los fragmentos en orden sin huecos molestos;
      cancelación limpia al terminar la sesión.
- [ ] Saludo inicial por nivel **pregrabado/en caché** para que el arranque sea instantáneo.
- [ ] Mantener `/api/cascade` como respaldo detrás de una *feature flag* hasta validar.

**Aceptación Fase 2:** p50 hasta primer audio ≤ 4 s (A1/A2) y ≤ 5 s (B1/B2) en Vercel
con conexión móvil normal; p95 ≤ 8 s; calidad evaluada igual o mejor en `eval-coach`.

### Fase 3 — Funciones de aprendizaje (1 semana)

- [ ] **Traducción en todo** (la de cada turno del coach y las ayudas ya llega desde la Fase 1):
  - [ ] `/api/translate` para lo restante: frases del usuario (a demanda), texto pegado y respaldo.
  - [ ] Traducción también en: 3 palabras nuevas, vocabulario, resumen final y comentarios del coach.
  - [ ] Interruptor global mostrar/ocultar traducción, con valor por defecto por nivel (A1 abierta)
        y toque individual por turno. La traducción **no se lee en voz alta**.
- [ ] **Descargas (todo en el navegador, sin persistir):**
  - [ ] ⬇️ por turno: audio de esa respuesta.
  - [ ] **"Descargar sesión" → `session.zip`**:
        `audio/response-01.mp3…`, `session.md` (transcripción, con traducción opcional),
        `vocabulary.md`, `summary.md` (resumen + 3 palabras + comentarios del coach).
  - [ ] Los audios se conservan como `Blob` en memoria durante la sesión y se liberan al
        empezar otra o al cerrar la pestaña (no se envían ni guardan en el servidor).
  - [ ] Extensión del archivo según el audio real que devuelva el motor de voz (si es WAV, `.wav`);
        se normaliza a `.mp3` solo si el motor ya lo entrega así.
  - [ ] Cuidar memoria en móviles: tope de turnos por sesión (~5 min ⇒ pocos audios) y liberar `URL.createObjectURL`.
  - [ ] Dependencia mínima para ZIP (p. ej. una librería pequeña sin dependencias); decisión #7 resuelta: ZIP.
- [ ] **"Enséñame 3 palabras":** `/api/vocab` recibe nivel + texto pegado/últimos turnos y devuelve
      JSON `{word, meaningEs, exampleFromText, exampleUse, exampleUseEs}`; opción de que Sophia las lea en voz alta.
- [ ] **Feedback final v2:** nivel, fortalezas, 2–3 mejoras con frase original→mejorada, **3 palabras nuevas**,
      cierre; todo con traducción.
- [ ] (Opcional) "Mi vocabulario" en `localStorage` con exportar/copiar; sin servidor.

**Aceptación:** la traducción aparece sin retrasar el audio del coach; `session.zip` se descarga,
se abre y contiene los 3 `.md` y los audios en orden; las 3 palabras tienen significado, uso y
traducción coherentes con el nivel; nada de la sesión queda en el servidor.

### Fase 4 — Rediseño del frontend (en paralelo: diseño desde la Fase 1, implementación tras la 3)

Ver sección 3 (recomendación de herramientas).
- [ ] 4A Brief + tokens de diseño + 2–3 variantes de la pantalla principal (paralelo a Fases 1–2).
- [ ] 4B Implementar sistema de diseño (variables CSS + CSS Modules, sin nuevas dependencias salvo necesidad).
- [ ] 4C Pantallas: acceso, configuración (nivel/modo/voz), sesión, resumen final.
      La sesión incluye el **panel "Hablar con apoyo"** (plegable, junto a la pregunta, legible de un
      vistazo, con el interruptor siempre a mano) y el control de traducción por turno.
- [ ] 4D Refactor de `VoiceSession.tsx` a hooks + componentes; estados visuales del turno.
- [ ] 4E Accesibilidad (foco, contraste, etiquetas, `aria-live` en subtítulos) y pruebas en móvil real.

**Aceptación:** Lighthouse móvil ≥ 90 en Accesibilidad; sin estilos *inline* críticos;
una persona nueva completa una sesión sin instrucciones.

### Fase 5 — Robustez y operación (3–5 días)

- [ ] Cadenas con respaldo activas y probadas apagando proveedores a propósito.
- [ ] Rate limit real, límites por sesión, topes de costo/uso (caracteres TTS, turnos).
- [ ] Mensajes de error humanos en la UI (no `Error: TTS falló (500)`), con reintento.
- [ ] Logs estructurados y guía corta de diagnóstico en `docs/`.
- [ ] Pruebas automáticas mínimas: prompts (eval), guards, token, fallback; humo E2E del flujo.
- [ ] Revisión de privacidad de tiers gratuitos y de la lista de variables de entorno en Vercel.

### Fase 6 — Backlog futuro (no comprometido)

OpenAI Realtime o Gemini Live (voz-a-voz) · VAD manos libres con interrupción ·
pronunciación real · PWA instalable · idioma meta configurable (practicar español) ·
etiquetas por usuario y contadores sin contenido · pruebas visuales automatizadas.

## 3. Diseño del frontend: qué herramienta usar

**Recomendación: Antigravity como herramienta principal; Figma no es necesario para esta app.**

- Es **una sola pantalla con 4 estados**, desarrollada por una persona: Figma añade un paso
  intermedio que no se amortiza. Antigravity edita el código real, puede abrir el navegador
  para ver el resultado y itera rápido con tus créditos.
- Los créditos de **OpenRouter** guárdalos para **pruebas de modelos** en el benchmark
  (probar LLMs alternativos con una sola clave) y como reserva, no para diseñar.
- **Gemini / AI Studio** (tu cuenta) sirve para explorar ideas visuales; si existe en tu cuenta
  una herramienta de prototipado de interfaces de Google, úsala para generar variantes y
  luego llévalas a Antigravity (verificar disponibilidad).

**Proceso para elegir un buen diseño sin ser diseñador:**
1. **Brief de una página**: público (4 personas, móvil), tono (cálido, calmado, sin recargar),
   3 pantallas y los 4 estados del turno, referencias (apps de meditación/idiomas que te gusten).
2. **Tokens primero**: paleta (1 color de acento + neutros), tipografía (1 familia),
   espaciados y radios. Es lo que más consistencia da.
3. **Pedir 3 variantes** de la pantalla de sesión (p. ej. *minimal centrada en el micrófono*,
   *estilo chat*, *tarjetas grandes*) y compararlas en tu celular con una frase real.
4. **Elegir con criterios**: ¿se entiende en 3 segundos?, ¿el botón se alcanza con el pulgar?,
   ¿se lee con luz de día?
5. Implementar la ganadora con CSS Modules y variables CSS; revisar contraste y accesibilidad.

## 4. Decisiones pendientes (necesito tu respuesta antes de la fase indicada)

| # | Decisión | Opciones | Fase |
|---|---|---|---|
| 1 | ¿Qué TTS por defecto? | Magpie→ElevenLabs de respaldo (recomendado) · ElevenLabs primero | 0 |
| 2 | ¿Idioma que se practica? | Solo inglés (usuarios hispanohablantes) · inglés y español | 1 |
| 3 | ¿Nivel por sesión o recordado en el dispositivo? | Recordar en `localStorage` (recomendado) · preguntar siempre | 1 |
| 4 | ¿Etiquetas por usuario? | No (hoy) · lista en env para logs/contadores | 5 |
| 5 | Aceptar términos de datos del tier gratuito de Gemini | Sí / No (entonces Gemini solo para pruebas) | 2B |
| 6 | ¿Historial de vocabulario en el dispositivo? | Sí (`localStorage`) · No | 3 |
| 7 | ¿Descarga como ZIP o archivos sueltos? | ✅ **Resuelta: `session.zip`** (preferencia del usuario) | 3 |
| 8 | ¿"Hablar con apoyo" arranca activado por defecto? | Activado en A1/A2 y desactivado en B1/B2 (recomendado) · siempre desactivado | 1 |
| 9 | ¿Las traducciones se muestran siempre al español? | ✅ **Resuelta: siempre al español**, en todos los niveles | 1 |
| 10 | Formato de respuesta del LLM | Etiquetas `<say>…` (mejor para streaming) · JSON estricto | 1 |

## 5. Riesgos y mitigaciones

| Riesgo | Mitigación |
|---|---|
| Cuotas gratuitas cambian o se agotan | Cadenas con respaldo; tope de uso por sesión; benchmark repetible |
| Gemini/Groq/Deepgram no rinden mejor que lo actual con acento hispano | El benchmark decide con evidencia; se conserva AssemblyAI |
| Streaming complica el cliente (huecos entre frases, cancelaciones) | Flag para volver a `/api/cascade`; pruebas en móvil; frases no demasiado cortas |
| Límites de tiempo de funciones en Vercel | `maxDuration`, medición, región cercana; confirmar plan/limites vigentes |
| Prompts por nivel "se desvían" | `eval-coach` en cada cambio de prompt; topes duros con `max_tokens` |
| La respuesta estructurada (traducción + ayudas) alarga la generación y rompe el formato a veces | La parte hablada va **primero**; el TTS arranca sin esperar el resto; parser con respaldo; `eval-coach` mide formato y latencia con apoyo on/off |
| Las ayudas se vuelven una muleta o resuelven la pregunta | Reglas por nivel (B2 sin ayudas por defecto), máximo ~1 línea por idea, revisión humana periódica; el estudiante puede apagarlas |
| El TTS lee traducciones o etiquetas por error | Al TTS solo llega la sección `say`; prueba automática que verifica que nada de `say_es`/`support` se envía al motor de voz |
| El ZIP consume memoria en móviles | Pocos audios por sesión (5 min), liberar `Blob`/URLs, generar el ZIP solo al pulsar descargar |
| Rediseño rompe el flujo de audio | Separar hooks de UI antes de restilar; cambios por PR pequeños |
| Autoplay de audio bloqueado en móviles | Iniciar la reproducción tras un gesto del usuario (el toque del micrófono ya lo es); probar en iOS/Android |

## 6. Orden recomendado (resumen ejecutable)

```mermaid
flowchart LR
  F0[Fase 0\nBase + orden] --> F1[Fase 1\nNiveles + prompts\n+ Hablar con apoyo\n+ traducción]
  F1 --> F2A[2A\nVictorias rápidas]
  F2A --> F2B[2B\nProveedores + benchmark]
  F2B --> F2C[2C\nStreaming]
  F2C --> F3[Fase 3\nTraducción · descargas · 3 palabras]
  F3 --> F4C[4B–4E\nImplementar diseño]
  F4C --> F5[Fase 5\nRobustez]
  F1 -. en paralelo .-> F4A[4A\nBrief + variantes]
  F4A --> F4C
```

**Siguiente paso concreto:** Fase 0 → medir la línea base (10 turnos) y responder las decisiones 1–3, 8 y 10.
