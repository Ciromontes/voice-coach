# Roadmap de ejecución — Voice Coach (noviembre)

Complementa [estadoActual.md](./estadoActual.md) (dónde estamos) y
[ObjetivosYVision.md](./ObjetivosYVision.md) (a dónde vamos).
**Este documento es un plan: todavía no se ha cambiado código.**
Revisado tras la auditoría técnica del 2026-11-07 (resumen de decisiones en el [Anexo A](#anexo-a--registro-de-la-auditoría-2026-11-07)).

## 0. Conclusiones que guían el plan

1. **Medir antes de optimizar**, pero con el sistema **estable**: un turno que se solapa o un TTS que
   agota su cuota falsean cualquier medición. Primero se corrige lo roto (Fase 0A), luego se mide (0B).
2. **Lo pedagógico va primero** (niveles, brevedad, corrección implícita): cuesta $0 y probablemente
   *reduce* la latencia (menos tokens y menos audio) — hipótesis H2, a confirmar con medición.
3. **La latencia es un problema de arquitectura**, no de un solo proveedor: serie de 3 llamadas,
   sin streaming, ASR por sondeo. Cambiar de modelo sin cambiar el flujo apenas ayuda.
4. **Gemini entra como candidato**, evaluado con un benchmark en scripts, no con una refactorización.
5. **Cada mejora respeta las decisiones fijas**: sin BD, sin cuentas, sin persistir
   conversaciones, keys solo en servidor, proveedores de voz gratuitos.
6. **Un cambio a la vez**, con criterio de aceptación medible y reversible.
7. **"Hablar con apoyo" y la traducción son prioridad alta, pero se entregan en la Fase 1B**, después de
   los niveles (1A). **Sin streaming sí añaden algo de latencia**; el objetivo es que sea mínima y se mide
   (ver 1B). La eliminación total depende del streaming (2C), que es condicional.
8. **Todo se traduce al idioma contrario al de la conversación, en todos los niveles** (inglés → español;
   español → inglés). Lo que cambia por nivel es el valor por defecto (abierto/plegado), no la disponibilidad.
9. **No construir infraestructura sin hipótesis que la justifique.** Si una pieza no tiene compuerta de
   validación en 1.0, no entra al plan cercano (ver Anexo B).
10. **La app funciona hoy y la usan personas reales: no romper lo que funciona.** Se distingue entre
    **problemas reales** (algo falla, engaña al usuario o expone seguridad) y **arquitectura idealizada**
    (mejoras técnicamente correctas que aún no hacen falta). Lo primero se corrige ya; lo segundo espera a
    que una medición lo justifique. "No está validado" **no** significa "está roto".

### 0.1 Prioridades de la auditoría

| Prioridad | Qué | Estado |
|---|---|---|
| **P0** | Añadir `.claude/settings.local.json` a `.gitignore` | ✅ Hecho (2026-11-07) |
| **P0** | Rotar la clave de AssemblyAI (y `APP_PASSWORD`) | ⏸️ **Pospuesto por decisión del usuario** (#11); riesgo aceptado, no está en Git |
| **P0** | Quitar "Fluidez (OpenAI)" de la UI | Pendiente → 0A |
| **P0** | Corregir el bug del estado `processing` (turnos solapados) | Pendiente → 0A |
| **P0** | Confirmar qué TTS usa realmente la UI | ✅ **Verificado:** cada opción suena el motor que dice; solo el valor por defecto es ElevenLabs. Tabla en [estadoActual.md](./estadoActual.md#incoherencias-código--documentación) (hallazgo 13) |
| **P1** | Decidir el idioma que se practica (#2) | ✅ **Resuelto (ajustado 2026-11-07):** inglés por defecto, español si el usuario lo pide; el nivel aplica igual |
| **P1** | Validar Magpie como **hipótesis** (H9), sin eliminarlo | Pendiente → 0B |
| **P1** | Dividir la Fase 1 en 1A / 1B | ✅ Hecho en este documento |
| **P2** | Todo lo demás (límites de entrada, timeouts, documentación, restos…) | Según 0A/0C, **sin** tocar proveedores |

### 0.2 Guardarraíles (para quien programe: persona o agente)

Hasta que una compuerta del plan lo habilite **por escrito**, **no** hacer lo siguiente:

- ❌ Eliminar, desactivar u ocultar **motores de voz que funcionan** (Fish Audio, Deepgram, Cartesia,
  Kokoro, ElevenLabs) ni el selector de motores. Primero se mide latencia, calidad y estabilidad de cada uno.
- ❌ Eliminar Magpie: se **valida** (H9); si falla, pasa a backlog documentado.
- ❌ Crear `lib/pipeline/`, registro de proveedores, respaldo automático, *circuit breaker*, `/api/turn`
  o streaming. Aún no se sabe dónde está el cuello de botella; ese es el propósito de la Fase 0B.
- ❌ Cambiar el valor por defecto del motor de voz antes de tener la medición.
- ❌ Tocar claves o contraseñas, o leer/commitear `.claude/settings.local.json`.

Lo que **sí** se puede hacer desde ya está en la Fase 0A y es deliberadamente pequeño y reversible.

## 1. Arquitectura propuesta (hipótesis por validar)

> **Estado: propuesta, no decisión.** Nada de esta sección existe en el código ni está validado.
> Cada pieza tiene una compuerta (1.0) y se descarta o cambia si la medición dice otra cosa.
> Lo vigente está en [CLAUDE.md](../CLAUDE.md).

### 1.0 Hipótesis y cómo se validan

| # | Hipótesis (no verificada) | Cómo se valida | Si falla |
|---|---|---|---|
| H1 | La mayor parte de la latencia está en ASR y en respuestas largas, no solo en el LLM | Línea base de 10 turnos con el **prompt actual** (0B) | Reordenar la Fase 2 |
| H2 | Respuestas cortas por nivel recortan latencia notable sin perder calidad | Re-medición tras 1A | Atacar ASR/TTS primero |
| H3 | El modelo sigue bien un formato estructurado (habla + traducción + ayudas) y no arruina la latencia | PoC al inicio de 1B: 20 turnos, **una llamada vs. dos llamadas en paralelo**, midiendo tiempo al primer audio | Elegir la variante que cumpla; si ninguna, apoyo bajo demanda |
| H4 | Gemini (u otro LLM) mejora latencia o calidad frente a NVIDIA | Script `bench-llm` con las mismas entradas (2B) | Se mantiene NVIDIA |
| H5 | Otro ASR de **una sola petición** (sin subir y sondear) mejora tiempo y precisión con acento hispano | Prueba en **2A**; script `bench-asr` en 2B | Se mantiene AssemblyAI con timeout |
| H6 | El streaming compensa su complejidad | Compuerta tras 2A/2B: solo si no se cumple la meta | Se omite 2C |
| H7 | Hace falta respaldo automático entre proveedores | Observar fallos/cuotas reales | Solo respaldo en TTS, sin estado |
| H8 | El ZIP en navegador es viable en móviles con ~5 audios | Prueba en iOS y Android en Fase 3 | Descargas sueltas |
| H9 | **Magpie (NVIDIA TTS) hospedado funciona vía REST con nuestra clave** | Prueba de ≤ 1 h en 0B (una petición real) | Magpie pasa a backlog y se elimina el fallback silencioso |
| H10 | `nemotron-3.5-lightning` no emite razonamiento (`<think>`) que rompa el tope de tokens | Comprobar en 0A con 10 respuestas | Filtrar `<think>` y subir el tope |

### 1.1 Principios

- **Una interfaz por etapa** (ASR / LLM / TTS) **solo cuando haya un segundo proveedor real**. Hasta
  entonces se mantiene `CascadeProvider`.
- **Sin estado en memoria entre peticiones**: en serverless cada instancia tiene su propia memoria y la
  pierde en cada arranque en frío. Por eso **no hay circuit breaker ni rate limit "en memoria"**.
  Un respaldo es *por petición*: probar el principal con timeout y, si falla, el siguiente.
- **El servidor es la fuente de verdad**: el prompt se construye en el servidor a partir de `level`,
  `mode` y `supportOn` recibidos en cada petición y **validados contra listas cerradas**
  (4 niveles, 2 modos). No se firman en el token (no hay nada que proteger: son opciones del propio usuario).
  El historial sí viene del cliente, así que se **filtra**: solo `user`/`assistant`, con límites de tamaño y de turnos.
- **Prompts como código versionado**, generados por `nivel × modo`, con evaluación.
- **UI separada de la lógica** desde el principio de la Fase 1A: hooks para grabación y sesión.

### 1.2 Flujo de un turno hoy y variantes propuestas

Hoy (verificado): `transcribe → respond → speak`, tres llamadas en serie, sin streaming.

Variantes para 1B (se elige con el PoC de H3; **no hay streaming en Fase 1**):

```mermaid
flowchart LR
  subgraph A[Variante A: una llamada con secciones]
    A1[LLM genera habla + traducción + ayudas] --> A2[TTS solo de 'habla']
  end
  subgraph B[Variante B: dos llamadas en paralelo]
    B1[LLM 1: solo habla] --> B2[TTS]
    B1 -. mismo historial .-> B3[LLM 2: traducción + ayudas]
  end
```

- **A** cuesta una sola petición, pero el TTS espera a que termine toda la respuesta (más tokens ⇒ más espera).
- **B** protege la latencia del audio (el audio solo depende de la llamada corta), pero **duplica las
  peticiones** al LLM: hay que comprobar los límites del plan gratuito de NVIDIA.
- **Plan C si ninguna cumple:** el apoyo y la traducción se piden **bajo demanda** (botón) mientras suena
  el audio del turno.

Reglas comunes: al TTS **solo** llega el texto hablado; nunca etiquetas ni traducciones. En el historial
que se reenvía al modelo entra solo la parte hablada. Si el modelo rompe el formato, se muestra el texto
sin traducción y un botón "Traducir" que usa `/api/translate` (endpoint pequeño que nace en 1B).

*(Streaming por frases y `/api/turn`: ver 2C, condicional. Alternativa más simple que se evaluará primero:
streaming de texto y que el cliente pida el TTS frase por frase, sin audio en base64.)*

### 1.3 Estructura de código propuesta (se construye por fases)

Regla de oro: **no crear una capa hasta que una fase la necesite**.

```
Fase 0A / 1A (necesario)
  lib/coach/guards.ts      ← filtra roles, longitudes y nº de turnos del cliente
  lib/coach/levels.ts      ← A1..B2: palabras, estilo, max_tokens
  lib/coach/modes.ts       ← 'free' | 'daily-text'
  lib/coach/prompts.ts     ← buildCoachPrompt(level, mode) · buildReviewPrompt(level)
  hooks/useRecorder.ts     ← grabación + turno bloqueado (sin estilos)
  hooks/useVoiceSession.ts ← orquestación del turno + historial consistente
  scripts/eval-coach.ts    ← evaluación de prompts (ver 1A)

Fase 1B
  lib/coach/support.ts         ← reglas de "Hablar con apoyo" por nivel
  lib/coach/response-format.ts ← parser (variante A) con respaldo si el formato falla
  app/api/translate/route.ts   ← traducción puntual (respaldo y texto pegado)

Fase 3
  app/api/vocab/route.ts   ← "3 palabras" (con traducción); lo usan el resumen y el botón
  lib/export/session-zip.ts← session.zip en el navegador

Solo si pasa su compuerta (no se crean antes)
  lib/pipeline/*           ← interfaces ASR/LLM/TTS + respaldo por petición (H4/H5/H7)
  app/api/turn/route.ts    ← streaming (H6)
  hooks/useAudioQueue.ts   ← cola de audio por frases (solo con 2C)
```

### 1.4 Reglas por nivel (borrador; se calibra con `eval-coach`)

> **Idiomas (decisión #2, resuelta y ajustada 2026-11-07):** idiomas soportados: **inglés y español**.
> **Por defecto, inglés** (idioma principal de aprendizaje). **El idioma de la conversación puede cambiar según la
> preferencia explícita del usuario**, en cualquier momento y sentido ("Hablemos en español", "Háblame en
> inglés", "Explícamelo en español"); Sophia se adapta de forma natural, **no hay "modos" que encierren al usuario**.
> **El nivel A1–B2 regula la complejidad en ambos idiomas.** El audio de cada turno va en **un solo idioma**; la
> mezcla de idiomas dentro de una frase hablada queda fuera del plan.
>
> **Regla de traducción (decisión #9): siempre al idioma contrario de la conversación.** Inglés → español;
> español → inglés. Las ayudas de "Hablar con apoyo" se muestran en el idioma de la conversación (*qué decir*) y
> **debajo de cada una, su traducción al idioma contrario** (*qué significa*). Lo mismo con el vocabulario:
> `word = significado`. Los nombres de campo `say_es` etc. son provisionales: deben pasar a un nombre neutro
> (p. ej. `say_tr`) porque la traducción ya no es siempre al español.
>
> Implicaciones técnicas (a cerrar en 1A/1B): el idioma de la conversación debe ser un **dato explícito por turno**
> (idioma declarado por el modelo o fijado por la preferencia del usuario) que elige la **voz** y el sentido de la
> traducción; no se debe depender de la heurística `detectLanguage`. El idioma del **ASR** se mantiene con detección
> automática. Pendiente en 1A: cómo se detecta el cambio (petición hablada, selector, o ambos).

| Nivel | Palabras habladas por turno | Estilo |
|---|---|---|
| A1 | **10–15** | Vocabulario básico; reconocimiento brevísimo ("Good!") + una pregunta concreta ("Why was Hezekiah sad?") |
| A2 | 15–25 | Preguntas "why/how" simples |
| B1 | 25–35 | Opinión y explicación |
| B2 | 35–50 | Debate, matices, retos amables |

**"Hablar con apoyo"** (ver [ObjetivosYVision.md](./ObjetivosYVision.md#hablar-con-apoyo-alta-prioridad)):

| Nivel | Ayudas | Traducción por defecto | Vocabulario |
|---|---|---|---|
| A1 | 2–3 respuestas cortas completas | Abierta | 2–4 palabras clave |
| A2 | 2–3 ideas/comienzos de frase más abiertos | Plegada | 3–5 palabras útiles |
| B1 | Solo pistas + 1 pregunta complementaria; **sin** respuestas completas | Plegada | 2–3 expresiones |
| B2 | **Nada por defecto**; si se activa: conceptos clave/vocabulario avanzado | Plegada | 2–3 términos avanzados |

Todos los niveles: la traducción **siempre está disponible** con un toque. Las ayudas ≈ 1 línea cada una,
sin párrafos ni resolver la pregunta entera. Reglas comunes: **una sola pregunta**, corrección implícita
(reformular bien la frase), a lo sumo una explicación gramatical corta por turno, tono cálido.
Los límites van al prompt **y** a `max_tokens` como tope duro (con margen si H10 resulta cierta).

### 1.5 Robustez (diseño sin sobreconstruir)

- Límites en el servidor: nº de turnos, tamaño de audio, longitud de mensajes, de texto pegado y de
  texto a sintetizar (`speak`, `tts-benchmark`, `feedback`).
- `maxDuration` y región cercana a los proveedores en cada handler; **timeout** en el sondeo de ASR.
- Errores hacia el cliente **sanitizados** (hoy se devuelve el texto crudo del proveedor).
- Rate limit **no en memoria**: evaluar el firewall de Vercel (reglas por IP) o aceptar el riesgo con una
  contraseña larga; decisión en 0A.
- Observabilidad: logs estructurados + cabecera `Server-Timing` y un panel de depuración opcional
  (`?debug=1`) para poder medir **en el móvil**, donde no hay consola.
- Etiquetas por usuario (`APP_USERS`) y contadores sin contenido: backlog.

## 2. Hoja de ruta por fases

> Duraciones orientativas. Cada fase termina en algo desplegable y con un punto de retorno en Git.

**Orden:** 0A → 0B → 0C → 1A → 1B → 2A → 2B → 3 → 2C (condicional) → 4 → 5.
La Fase 3 **no espera** a 2C: las funciones de aprendizaje no deben quedar detrás de una fase opcional.

### Fase 0A — Estabilidad y seguridad (1–2 días)

**Objetivo:** que la app no se rompa, no se agote y no se pueda abusar **antes** de medirla.

- [ ] **Turnos solapados (C4).** Hoy `AudioCapture.handleRecordingStop` llama a `onAudioReady` sin
      esperar y pone `idle` enseguida, así que el 🎤 reaparece mientras corren ASR, LLM y TTS.
      Arreglo: el estado `processing` dura **hasta que el turno completo termina** (incluida la reproducción);
      un único candado de turno (`turnBusy`) en la lógica de sesión; el micrófono queda inhabilitado
      y el texto pegado también.
- [ ] **Historial consistente.** Añadir el mensaje del usuario al historial solo cuando el turno se completa
      (o revertirlo si `respond` falla); si falla el TTS, el turno queda en pantalla **y** en el historial.
      Nunca dos mensajes `user` seguidos.
- [ ] **Sondeo de ASR con tope de tiempo** (hoy `while(true)`) y cancelación; `export const maxDuration`
      y región en todos los handlers.
- [ ] **Entradas validadas** (`lib/coach/guards.ts`): `/api/cascade` solo `user`/`assistant`; límites de
      turnos y de caracteres; `speak`, `tts-benchmark` y `feedback` con tope de texto; tope de tamaño de audio.
- [ ] **Quitar de la UI "Fluidez (OpenAI)" y el botón Gemini "Próximamente".** `/api/session` deja de
      llamar a `createRealtimeSession`; el código OpenAI queda como backlog. (Hoy da 500 sin clave o
      crea una sesión de pago que luego falla.)
- [ ] **Errores sanitizados** hacia el cliente; mensajes humanos en la UI.
- [ ] **`<think>` (H10).** Comprobar con 10 respuestas si `nemotron` lo emite; en `respond` filtrar los
      bloques `<think>` igual que ya hace `session-review.ts`.
- [ ] **TTS: no cambiar nada todavía.** La UI es coherente (cada opción suena el motor que dice). El valor
      por defecto sigue siendo ElevenLabs hasta que 0B tenga datos; mientras tanto se **vigila su cuota**
      (10k caracteres/mes) y se anota el motor usado en cada turno medido.
- [ ] Mover las lecturas de `process.env` fuera de `config.ts` (`ELEVENLABS_API_KEY`, `NVIDIA_TTS_ENDPOINT`).
- [ ] **Contraseña / fuerza bruta:** decidir entre reglas del firewall de Vercel y aceptar el riesgo con una
      `APP_PASSWORD` larga (no un rate limit en memoria).

**Aceptación:** dos toques seguidos no crean dos turnos; un cliente no puede enviar rol `system` ni textos
sin límite; el sondeo termina por tiempo; la UI no ofrece opciones que fallan; `typecheck` y `build` verdes.

### Fase 0B — Línea base y pruebas rápidas (1 día)

- [ ] **Línea base de latencia con el prompt actual** (los niveles aún no existen): 10 turnos en PC y
      10 en móvil real, por etapa (ASR / LLM / TTS / total). Para el móvil, activar `Server-Timing` y
      `?debug=1`. Guardar en `ObjetivosNoviembre/lineaBase.md`.
- [ ] **Prueba de Magpie (H9), máximo 1 h:** una petición real al endpoint con la clave. Si no funciona:
      Magpie pasa a backlog y se elimina el fallback silencioso a ElevenLabs en `nvidia-cascade.ts`.
- [ ] **Mini-benchmark de TTS** (latencia, calidad percibida y estabilidad): tiempo al primer byte, fallos y
      una escucha comparada de los motores **ya integrados** (ElevenLabs, Deepgram, Cartesia, Kokoro, Fish;
      Magpie si pasa H9), con las mismas frases en inglés. **Ningún motor se elimina**; solo se decide cuál es
      el **valor por defecto** y cuál es la reserva. Si cambia el defecto, es un cambio de una línea y reversible.
- [ ] Medir cuánto tarda de verdad cada etapa y decidir con H1 qué toca primero en la Fase 2.

**Aceptación:** `lineaBase.md` con tablas PC y móvil; TTS por defecto decidido con datos; H9 y H10 resueltas.

### Fase 0C — Orden de la casa (½ día)

- [ ] Corregir lo que contradice al código: `README.md` (npm, "JWT", iteraciones pendientes, DeepSeek),
      `docs/SETUP.md` (DeepSeek, sondeo de 1 s, npm), `.env.example` (modelo EOL; ElevenLabs "solo fallback"
      frente a lo que el código hace).
- [ ] Eliminar `arquitectura-coach-voz-bilingue.md` (copia idéntica de `docs/arquitectura.md`),
      `types/ProximosPasos.md`, `test-backend.js` y `app/test/` si no se usan.
- [ ] `iteraciones.md`, `ROADMAP.md` y `ROADMAP2.md` **no se corrigen**: son históricos y ya llevan aviso.
- [ ] `package.json`: quitar el script `lint` (no hay ESLint) o instalar ESLint.
- [ ] Quitar el alias no documentado `FISH_API_KEY` o documentarlo.
- [ ] Actualizar `CLAUDE.md` y `estadoActual.md` con lo resuelto.

### Fase 1A — Cerebro adaptativo (2–3 días) · *costo $0, sin cambiar el formato de la respuesta*

**Bloqueada solo por la decisión #1** (TTS por defecto, que sale de 0B). El idioma (#2) ya está resuelto.

- [ ] **Extraer `useRecorder` y `useVoiceSession`** (solo lógica, sin estilos) **antes** de añadir funciones:
      el componente de ~570 líneas no puede seguir creciendo.
- [ ] `lib/coach/levels.ts`, `modes.ts`, `prompts.ts`; el servidor valida `level`/`mode` recibidos.
- [ ] Selector de nivel y de modo (libre / Texto Diario) en la pantalla inicial, provisional; nivel recordado
      en el dispositivo (decisión #3).
- [ ] Respuestas cortas: instrucción explícita de brevedad, **una sola pregunta** y `max_tokens` por nivel.
- [ ] Corrección implícita en el prompt; modo `daily-text` con su prompt propio.
- [ ] Recorte de historial (últimos N turnos; el texto pegado se conserva como contexto fijo).
- [ ] **El idioma de la voz viene de la configuración de la sesión**, no de la heurística de
      `language-detector.ts` (que falla con acentos y frases cortas).
- [ ] Prompt de feedback consciente del nivel.
- [ ] `scripts/eval-coach.ts`: ~12 entradas × 4 niveles. Verifica nº de palabras, una sola pregunta,
      ausencia de listas, idioma. **Se ejecuta solo al cambiar el prompt** (48 llamadas; ojo con los límites
      gratuitos de NVIDIA) y con revisión humana de una muestra.

**Aceptación:** A1 responde 10–15 palabras con una pregunta en ≥ 90 % de las entradas de prueba y B2 ≥ 35
con pregunta de opinión; la latencia **no empeora** respecto a `lineaBase.md` (y se anota cuánto mejora).

### Fase 1B — Traducción, "Hablar con apoyo" y vocabulario de ayuda (3–5 días)

- [ ] **PoC de H3 (primer día):** 20 turnos (4 niveles × 5) comparando variante A (una llamada) y B (dos en
      paralelo); medir % de formato correcto, palabras habladas y **tiempo al primer audio**. Elegir variante
      (o plan C: apoyo bajo demanda).
- [ ] **Traducción de cada turno del coach**, en los 4 niveles; no se lee en voz alta.
- [ ] **"Hablar con apoyo":** interruptor visible en sesión (se aplica desde el siguiente turno y viaja como
      `supportOn` en cada petición); ideas + traducción + vocabulario según 1.4; panel provisional bajo
      la pregunta; las ayudas **no** entran al TTS ni al historial.
- [ ] `lib/coach/response-format.ts` (si variante A) con respaldo; `/api/translate` mínimo para el botón
      "Traducir" cuando el formato falla.
- [ ] `eval-coach` ampliado: apoyo on/off; nº de ideas por nivel; B1/B2 sin respuestas completas;
      100 % de turnos con traducción; ninguna etiqueta llega al TTS.

**Aceptación:** con apoyo activo, A1 muestra 2–3 ideas traducidas en ≥ 90 % de los turnos; el tiempo al primer
audio con apoyo es **≤ 1 s mayor** que en 1A (si no, plan B o C); nada de traducción/ayudas se sintetiza.

### Fase 2A — Victorias rápidas de latencia (1–2 días)

- [ ] Probar un **ASR de una sola petición** (Groq Whisper, Deepgram) frente a AssemblyAI (H5): sin subir
      y sondear. Es la sospecha número uno de H1.
- [ ] Transcripción propia visible de inmediato; estados claros de espera (🎤 → "Transcribiendo" →
      "Sophia piensa" → "Sophia habla").
- [ ] **Autoplay en iOS:** crear/desbloquear el elemento de audio **dentro del toque** del micrófono; probar
      en un iPhone y un Android (hoy `play()` ocurre segundos después, con riesgo de bloqueo).
- [ ] Re-medir. **Compuerta:** si se cumple la meta (≈ 3–5 s al primer audio), se omite 2C.

### Fase 2B — Benchmark en scripts (1–2 días, sin refactorizar producción)

- [ ] `scripts/bench-llm.ts`, `bench-asr.ts`, `bench-tts.ts` con las **mismas entradas**: p50/p95, errores,
      calidad anotada. LLM: NVIDIA actual vs. Gemini Flash/Flash-Lite (confirmar límites y nombres vigentes
      en la consola y los términos de datos del nivel gratuito — decisión #5).
- [ ] Documentar en `ObjetivosNoviembre/benchmark.md`. Si un ganador mejora claramente, se cambia **por
      configuración** (`lib/config.ts`), sin crear `lib/pipeline/*`.
- [ ] Respaldo automático: **solo para TTS**, por petición y sin estado (H7).

### Fase 3 — Funciones de aprendizaje (1 semana)

- [ ] **Traducción en todo:** 3 palabras, vocabulario, resumen final y comentarios del coach; interruptor
      global mostrar/ocultar con valor por defecto por nivel (A1 abierta) y toque por turno.
- [ ] **"Enséñame 3 palabras"** unificado: un solo `/api/vocab` que usan el resumen final y el botón en sesión
      `{word, meaningEs, exampleFromText, exampleUse, exampleUseEs}`. (El vocabulario de las ayudas de 1B es
      distinto: ayuda a **responder la pregunta del turno**.)
- [ ] **Feedback final v2:** nivel, fortalezas, 2–3 mejoras con original→mejorada, 3 palabras, cierre; con traducción.
- [ ] ⬇️ por turno: descargar el audio. El `Content-Type` real del motor se respeta (hoy `/api/cascade`
      devuelve siempre `audio/mpeg`, aunque el motor entregue WAV) y la extensión sale de ahí.
- [ ] Liberar las URLs `blob:` (`revokeObjectURL`) al terminar la sesión.
- [ ] **`session.zip` al final de la fase:** `audio/response-NN.*`, `session.md`, `vocabulary.md`, `summary.md`,
      generado en el navegador; librería de ZIP mínima; tope de turnos por sesión por memoria en móviles.
- [ ] (Opcional) historial de vocabulario en `localStorage`.

**Aceptación:** la traducción no retrasa el audio; `session.zip` se descarga, se abre y contiene los 3 `.md` y
los audios en orden; las 3 palabras tienen significado, uso y traducción coherentes; nada queda en el servidor.

### Fase 2C — Streaming (condicional, 3–5 días)

Solo si, tras 2A/2B/3, no se cumple la meta de latencia (H6).
- [ ] Primero evaluar la alternativa simple: **streaming de texto** y TTS **frase por frase** pedido por el cliente
      (sin audio en base64 ni protocolo propio).
- [ ] Solo si hace falta más: `/api/turn` con eventos NDJSON, `useAudioQueue`, cancelación limpia.
- [ ] `/api/cascade` se conserva detrás de una bandera hasta validar.

**Aceptación:** p50 al primer audio ≤ 4 s (A1/A2) y ≤ 5 s (B1/B2) con conexión móvil normal; p95 ≤ 8 s.

### Fase 4 — Rediseño del frontend (diseño desde 1A; implementación tras la 3)

Ver sección 3.
- [ ] 4A Brief + tokens + 2–3 variantes de la pantalla principal (en paralelo a 1A/1B).
- [ ] 4B Sistema de diseño (variables CSS + CSS Modules).
- [ ] 4C Pantallas: acceso, configuración (nivel/modo), sesión (con panel de apoyo y control de traducción), resumen.
      El **selector de motores de voz se mantiene visible**; solo se decidirá reubicarlo (p. ej. "modo
      avanzado") cuando haya datos de uso reales, y nunca se eliminan motores que funcionan.
- [ ] 4D Accesibilidad (foco, contraste, etiquetas, `aria-live`) y pruebas en móvil real.

*(El refactor a hooks ya se hizo en 1A; aquí solo se restila.)*

**Aceptación:** Lighthouse móvil ≥ 90 en Accesibilidad; sin estilos *inline* críticos; una persona nueva
completa una sesión sin instrucciones.

### Fase 5 — Robustez y operación (2–3 días)

- [ ] Respaldo de TTS probado apagando proveedores a propósito.
- [ ] Mensajes de error humanos con reintento; logs estructurados y guía corta de diagnóstico en `docs/`.
- [ ] Pruebas mínimas: guards, prompts (`eval-coach`), token, humo del flujo.
- [ ] Revisión de privacidad de los niveles gratuitos y de las variables de entorno en Vercel.

### Fase 6 — Backlog (no comprometido)

OpenAI Realtime / Gemini Live (voz-a-voz) · Magpie (si H9 falla) · saludo pregrabado por nivel ·
`/api/translate` para frases del usuario · VAD manos libres · pronunciación real · PWA ·
programa de aprendizaje de español como idioma meta (niveles propios) · `APP_USERS` y contadores sin contenido ·
capa `lib/pipeline/*` con varios proveedores (solo si H4/H5/H7 lo justifican).

## 3. Diseño del frontend: qué herramienta usar

**Recomendación: Antigravity como herramienta principal; Figma no es necesario para esta app.**

- Es **una sola pantalla con 4 estados**, hecha por una persona: Figma añade un paso que no se amortiza.
  Antigravity edita el código real, puede abrir el navegador y itera rápido con tus créditos.
- Los créditos de **OpenRouter** guárdalos para **pruebas de modelos** (2B) y como reserva.
- **Gemini / AI Studio** sirve para explorar ideas visuales; llévalas después a Antigravity.

**Proceso para elegir un buen diseño sin ser diseñador:**
1. **Brief de una página**: público (4 personas, móvil), tono (cálido, calmado), 3 pantallas y los 4 estados del turno.
2. **Tokens primero**: 1 color de acento + neutros, 1 tipografía, espaciados y radios.
3. **Pedir 3 variantes** de la sesión (*minimal centrada en el micrófono*, *estilo chat*, *tarjetas grandes*)
   y compararlas en tu celular con una frase real.
4. **Elegir con criterios**: ¿se entiende en 3 segundos?, ¿el botón se alcanza con el pulgar?, ¿se lee con luz de día?
5. Implementar la ganadora con CSS Modules y variables CSS; revisar contraste y accesibilidad.

## 4. Decisiones pendientes

| # | Decisión | Opciones | Antes de |
|---|---|---|---|
| 1 | **TTS por defecto** | Se decide con datos en 0B (latencia, calidad, estabilidad). **No se elimina ningún motor.** *(Magpie solo entra si pasa H9.)* | 1A |
| 2 | **Idioma que se practica** | ✅ **Resuelta (ajustada 2026-11-07): inglés y español soportados; inglés por defecto; el idioma de la conversación cambia según la preferencia explícita del usuario (Sophia se adapta, sin "modos"); el nivel aplica igual.** Mecanismo de detección del cambio en 1A | — |
| 3 | Nivel recordado en el dispositivo | `localStorage` (recomendado) · preguntar siempre | 1A |
| 4 | Etiquetas por usuario | No (hoy) | Backlog |
| 5 | Términos de datos del nivel gratuito de Gemini | Aceptar / Gemini solo para pruebas | 2B |
| 6 | Historial de vocabulario en el dispositivo | Sí (`localStorage`) / No | 3 |
| 7 | Descarga | ✅ **Resuelta: `session.zip`** | — |
| 8 | "Hablar con apoyo" activado por defecto | Activado en A1/A2, desactivado en B1/B2 (recomendado) | 1B |
| 9 | Traducción | ✅ **Resuelta (ajustada 2026-11-07): siempre al idioma contrario de la conversación (inglés → español; español → inglés), en todos los niveles** | — |
| 10 | Formato de la respuesta del LLM | *Ya no es decisión tuya:* se decide con el PoC de H3 en 1B (variante A, B o plan C) | 1B |
| 11 | **Rotación de la clave de AssemblyAI y de `APP_PASSWORD`** | ⏸️ **Pospuesta por el usuario.** Riesgo aceptado: están en texto plano en `.claude/settings.local.json` (ya ignorado por Git, nunca commiteado). Rotar **antes** de compartir el equipo o el repositorio, o si ese archivo llegara a un commit | Antes de compartir |
| 12 | Rate limit / fuerza bruta | Reglas del firewall de Vercel · contraseña larga y aceptar el riesgo | 0A |

## 5. Riesgos y mitigaciones

| Riesgo | Mitigación |
|---|---|
| Medir con turnos solapados o con la cuota de ElevenLabs agotándose falsea la línea base | 0A (candado de turno) **antes** de 0B; anotar el motor de cada turno y vigilar la cuota de ElevenLabs |
| Romper algo que hoy funciona para usuarios reales | Guardarraíles 0.2; una rama por fase; punto de retorno en Git antes de cada fase; cambios pequeños y reversibles |
| Perder tiempo integrando Magpie si el endpoint no existe | H9: una petición real, máximo 1 h; si falla, backlog |
| Fase 1 demasiado grande | Partida en 1A (niveles) y 1B (traducción + apoyo) |
| El formato estructurado alarga la respuesta (sin streaming) | PoC de H3: una llamada vs. dos en paralelo vs. bajo demanda; criterio ≤ +1 s |
| Dos llamadas en paralelo agotan el límite gratuito de NVIDIA | Medir tasa de peticiones en el PoC; si se excede, plan C |
| `max_tokens` estricto + posible razonamiento interno (`<think>`) | H10 en 0A; filtrar `<think>`; margen en el tope |
| Idioma ambiguo ⇒ prompts, voz y traducción sobre supuestos distintos | ✅ Resuelto (#2): inglés por defecto, español si se pide. El idioma de la conversación es un dato explícito que fija prompt, voz y `eval-coach` (evaluar ambos idiomas) |
| Voz equivocada con frases cortas/acentos (heurística) | El idioma sale de la configuración de la sesión |
| Autoplay bloqueado en iOS | Desbloquear el audio dentro del toque; probar en iPhone |
| Medir en móvil sin consola | `Server-Timing` + `?debug=1` |
| Estado en memoria en serverless (circuit breaker, rate limit) | No se usa; respaldo por petición; firewall de Vercel |
| Cuotas gratuitas cambian o se agotan | Topes por sesión; benchmark repetible; ElevenLabs solo de reserva |
| `eval-coach` consume el límite gratuito | Solo al cambiar el prompt; muestra reducida |
| Las ayudas se vuelven muleta | Reglas por nivel (B2 sin ayudas), ~1 línea por idea, interruptor |
| Clave en `.claude/settings.local.json` | Ignorado en Git; rotación pospuesta (decisión #11) |
| ZIP consume memoria en móviles | Pocos audios, liberar `Blob`/URLs, generar solo al pulsar |

## 6. Orden recomendado (resumen ejecutable)

```mermaid
flowchart LR
  F0A[0A Estabilidad\ny seguridad] --> F0B[0B Línea base\n+ TTS + Magpie]
  F0B --> F0C[0C Orden\nde la casa]
  F0C --> F1A[1A Niveles\n+ prompts + hooks]
  F1A --> F1B[1B Traducción\n+ Hablar con apoyo]
  F1B --> F2A[2A Victorias\nrápidas + ASR]
  F2A --> F2B[2B Benchmark\nen scripts]
  F2B --> F3[3 Aprendizaje\n+ session.zip]
  F3 --> F4[4 Diseño]
  F4 --> F5[5 Robustez]
  F2B -. solo si no se cumple la meta .-> F2C[2C Streaming]
  F2C -.-> F3
  F1A -. en paralelo .-> F4A[4A Brief + variantes]
  F4A --> F4
```

**Siguiente paso concreto:** cerrar la decisión **#12** (fuerza bruta) y empezar la **Fase 0A** en una rama propia.

---

## Anexo A — Registro de la auditoría (2026-11-07)

Auditoría de solo lectura hecha con Antigravity (Opus 5.5). Veredicto sobre cada punto y dónde se aplicó.

| ID | Hallazgo | Veredicto | Aplicado en |
|---|---|---|---|
| C1 | Magpie choca con la decisión 7 y su endpoint nunca se validó | ✅ Verificado; ⚠️ **parcial**: no se elimina del plan, se **valida (H9, ≤ 1 h)** y, si falla, va a backlog | 0B, H9, #1 |
| C2 | "Las ayudas no retrasan el audio" es falso sin streaming | ✅ **Aceptado**; se reformula (objetivo ≤ +1 s, medido) y se compara 1 llamada vs. 2 vs. bajo demanda | 0.7, 1.2, 1B |
| C3 | Idioma sin decidir y contradicciones (mezcla vs. audio monolingüe) | ✅ **Aceptado y resuelto** (#2, ajustado 2026-11-07): inglés por defecto, español si el usuario lo pide; audio de un solo idioma por turno; el nivel aplica en ambos | 1.4, #2 |
| C4 | Estado `processing` se pierde; turnos pueden solaparse | ✅ **Verificado en código** (`audio-capture.ts`, `handleRecordingStop`); P0 | 0A |
| C5 | Clave real en `.claude/settings.local.json` | ✅ Verificado. **Ignorado en Git** ya hecho; **rotación pospuesta por el usuario** (#11) | #11 |
| — | Sondeo `while(true)` y sin `maxDuration` | ✅ Aceptado | 0A |
| — | ElevenLabs por defecto agota su cuota; `speak` sin tope | ⚠️ **Parcial:** el tope de texto se hace en 0A; **el valor por defecto no cambia hasta medir** (0B) | 0A, 0B |
| — | Ocultar el selector de motores TTS | ❌ **Rechazado por ahora**: los motores funcionan; se decide con datos | 4C, Anexo B |
| — | "Fluidez (OpenAI)" da 500 o crea sesión de pago | ✅ Aceptado: quitar de la UI | 0A |
| — | `/api/feedback` acepta `system` | ⚠️ **Matizado**: `session-review.ts` descarta el rol `system`; el riesgo real es un proxy LLM sin tope | 0A, estadoActual |
| — | Fuerza bruta sin rate limit | ✅ Aceptado; sin memoria local (serverless) | 0A, #12 |
| — | Historial desincronizado al fallar | ✅ Aceptado | 0A |
| — | Circuit breaker y rate limit en memoria no sirven en serverless | ✅ Aceptado: se retiran del plan | 1.1 |
| — | Fase 1 depende de `/api/translate` (Fase 3) | ✅ Aceptado: nace en 1B | 1B |
| — | `max_tokens` + posible `<think>` | ✅ Aceptado | H10, 0A |
| — | Refactor a hooks llega tarde | ✅ Aceptado: pasa al inicio de 1A | 1A |
| — | Línea base pide niveles inexistentes | ✅ Aceptado: línea base con el prompt actual | 0B |
| — | H7 contradice "sesión continúa con otro proveedor" | ✅ Aceptado: respaldo solo en TTS | 2B, ObjetivosYVision |
| — | Fase 0 sobrecargada | ✅ Aceptado: 0A / 0B / 0C | 2 |
| — | Fase 1 demasiado grande | ✅ Aceptado: 1A / 1B | 2 |
| — | ASR debe probarse en 2A, no en 2B | ✅ Aceptado | 2A |
| — | Fase 3 no debe esperar a 2C | ✅ Aceptado: orden 2A → 2B → 3 → 2C | 2 |
| — | Límites de entrada en Fase 0, no en 5 | ✅ Aceptado | 0A |
| — | Tensión en A1 con 8–12 palabras | ✅ Aceptado: A1 = 10–15 | 1.4 |
| — | Autoplay en iOS frágil | ✅ Aceptado | 2A |
| — | Logs solo en consola del navegador | ✅ Aceptado: `Server-Timing` + `?debug=1` | 1.5, 0B |
| — | Detector de idioma con `\b` sin flag `u` | ✅ Aceptado: se reemplaza por idioma de la sesión | 1A |
| — | `Content-Type` fijo `audio/mpeg`; `blob:` sin liberar | ✅ Aceptado | 3 |
| — | Documentos desfasados (README, SETUP, `.env.example`, duplicado, restos) | ✅ Aceptado | 0C |
| — | "Corregir" `iteraciones.md` (es histórico) | ✅ Aceptado: no se corrige, solo lleva aviso | 0C |
| — | `lint` sin ESLint | ✅ Aceptado | 0C |
| — | Commit citado en `estadoActual` y numeración de hallazgos | ✅ Corregido | estadoActual |

## Anexo B — Qué se recortó o aplazó (complejidad innecesaria)

| Elemento | Decisión | Motivo |
|---|---|---|
| Magpie / `nvidia-tts.ts` | **Se valida (H9); backlog si falla** | Endpoint sin verificar; no se elimina a ciegas |
| OpenAI realtime/cascade en la UI; botón Gemini TTS | **Quitar de la UI** (código a backlog) | No funcionan; coste potencial |
| Nivel y modo firmados en el token | **Eliminado** | No hay nada que proteger; se validan contra listas cerradas |
| `registry` + `fallback` + circuit breaker | **Aplazado** (solo si H4/H5/H7 lo exigen) | Estado en memoria inútil en serverless; benchmark por scripts |
| `/api/turn` NDJSON con audio | **Condicional** (2C) | Base64 +33 %, límites de duración, cliente complejo |
| "3 palabras" por turno + `/api/vocab` + vocabulario del resumen | **Unificado** | Un solo endpoint y un solo flujo |
| `/api/translate` para frases del usuario | **Aplazado** | Fuera del objetivo principal (el endpoint nace solo como respaldo) |
| Saludo pregrabado por nivel | **Backlog** | No existe hoy; función nueva |
| Selector visible de 5 motores de voz | **Se mantiene.** La auditoría proponía ocultarlo; se rechaza por ahora | Los motores funcionan y la comparación sigue siendo útil; se reevalúa con datos de uso |
| `session.zip` | **Se mantiene, al final de la Fase 3** | Preferencia del usuario; no bloquea nada |
| `APP_USERS`, historial en `localStorage` | **Backlog** | Opcionales |
