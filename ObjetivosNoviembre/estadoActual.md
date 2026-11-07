# Estado actual de Voice Coach (corte: noviembre 2026)

> Resumen **verificado leyendo el código** (commit `59f4af4`, etiqueta `punto-docs-listos-2026-11-06`) y
> **auditado el 2026-11-07**: los hallazgos 24 a 40 vienen de esa auditoría y se comprobaron en el código.
>
> **Principio al leer este documento: la app funciona hoy y la usan personas reales.** Aquí se separan
> los **problemas reales** (algo falla o engaña al usuario) de las **mejoras posibles** (arquitectura
> ideal). Que algo "no esté validado" no significa que esté roto.
> Donde el código y la documentación se contradicen, aquí manda el código y se marca con ⚠️.
>
> **Cómo leer las etiquetas:** 🟢 *Verificado* = comprobado en el código · 🟡 *Hipótesis* = causa probable
> **sin medir** (se valida con la línea base de la Fase 0). Nada aquí describe el futuro; para eso
> ver [PasosObjetivo.md](./PasosObjetivo.md).
>
> **No verificado todavía (no se ejecutó la app):** tiempos reales por etapa, qué motor de voz usa
> cada persona, estado de las cuotas gratuitas, comportamiento en móvil.

## 1. Qué es hoy la aplicación

Un coach de conversación por voz (Sophia) para practicar inglés/español.
Uso privado (~4 personas), sesiones de 5 minutos, sin cuentas, sin base de datos,
sin memoria entre sesiones. Next.js 15 (App Router) en Vercel; el "backend" son
Route Handlers serverless. Ninguna API key llega al navegador.

## 2. Cómo funciona una sesión

```mermaid
sequenceDiagram
    participant U as Navegador
    participant S as /api/session
    participant C as /api/cascade
    participant A as AssemblyAI
    participant N as NVIDIA NIM (LLM)
    participant T as TTS elegido

    U->>S: password + proveedor
    S-->>U: token firmado (HMAC, 5 min + 45 s de gracia)
    Note over U: Usuario toca 🎤, habla, toca ⏹️
    U->>C: (1) audio webm  [step=transcribe]
    C->>A: upload → crear transcripción → sondeo cada 250 ms
    A-->>C: texto
    C-->>U: texto del usuario
    U->>C: (2) historial completo [step=respond]
    C->>N: chat/completions (sin streaming, sin límite de tokens)
    N-->>C: respuesta completa
    C-->>U: texto del coach
    U->>C: (3) texto [step=speak]  (o /api/tts-benchmark)
    C->>T: síntesis completa
    T-->>U: audio completo → recién entonces se reproduce
```

Tres llamadas HTTP **en serie**; cada una espera a que la anterior termine
por completo. No hay streaming en ningún punto.

Al terminar (temporizador o botón) se llama a `/api/feedback`, que pide al mismo
modelo NVIDIA un JSON con fortalezas / mejoras / cierre. Nada se guarda en servidor.

## 3. Piezas y responsabilidades

| Área | Archivo(s) | Qué hace |
|---|---|---|
| Auth | [app/api/session/route.ts](../app/api/session/route.ts), [lib/session-token.ts](../lib/session-token.ts) | Password compartida → token HMAC que fija proveedor y expiración |
| Orquestación | [app/api/cascade/route.ts](../app/api/cascade/route.ts) | Despacha `transcribe` / `respond` / `speak` |
| LLM + ASR | [lib/providers/nvidia-cascade.ts](../lib/providers/nvidia-cascade.ts) | AssemblyAI + NVIDIA `nemotron-3.5-lightning-30b-a3b` |
| TTS (modo "Cascada") | [lib/providers/nvidia-tts.ts](../lib/providers/nvidia-tts.ts) y ElevenLabs | La opción **"Cascada NVIDIA + ElevenLabs"** envía ElevenLabs (así se llama en pantalla). Magpie (NVIDIA) es el valor por defecto *del provider*, pero **no es alcanzable desde la UI** y su endpoint **no está validado** |
| TTS alternativos | [lib/tts/](../lib/tts), [app/api/tts-benchmark/route.ts](../app/api/tts-benchmark/route.ts) | Fish Audio, Deepgram Aura-2, Cartesia, Kokoro (fal.ai) |
| Prompts | [lib/config.ts](../lib/config.ts) | `COACH_SYSTEM_PROMPT` y `SESSION_REVIEW_PROMPT` (únicos, sin nivel) |
| Revisión final | [lib/session-review.ts](../lib/session-review.ts), [app/api/feedback/route.ts](../app/api/feedback/route.ts) | JSON de feedback (temperature 0.3, 1600 tokens) |
| Audio cliente | [lib/audio-capture.ts](../lib/audio-capture.ts) | `MediaRecorder`; VAD existe pero está **desactivado** (toque para hablar / toque para parar) |
| UI | [components/VoiceSession.tsx](../components/VoiceSession.tsx) (orquestador, ~570 líneas) y componentes menores | Todo el flujo vive en este archivo |
| Proveedores OpenAI | [lib/providers/openai-*.ts](../lib/providers) | Andamiaje sin probar; realtime lanza error |

## 4. Funcionalidades que ya existen

- Conversación por turnos (voz → texto → respuesta → voz) con subtítulos en vivo.
- Pegar un texto ("Enviar texto para analizar") para que Sophia pregunte sobre él.
- Selector de motor de voz (5 opciones activas + Gemini "Próximamente").
- Corrección amable dentro de la conversación (instruida por prompt).
- Resumen de idioma al terminar; copiar la conversación al portapapeles.
- Cronómetro de 5 min; el backend expira el token.
- Logs de tiempos en consola del navegador (`⏱️` por etapa) — **base para medir latencia**.

## 4b. Hoy vs. adónde queremos llegar

| Aspecto | Hoy (🟢 código) | Queremos (ver plan) | Fase |
|---|---|---|---|
| Niveles | Ninguno; un prompt único | A1–B2 con reglas propias | 1 |
| Largo de respuesta | Sin límite (`max_tokens` ausente) | Tope por nivel | 1 |
| Corrección | Instruida en prompt, sin formato fijo | Implícita y consistente | 1 |
| Traducción | No existe | En todo, todos los niveles | 1 |
| Apoyo para responder | No existe | "Hablar con apoyo" | 1 |
| Latencia | 3 llamadas en serie, sin streaming (🟡 sin medir) | ≈ 3–5 s al primer audio | 2 |
| Proveedores | NVIDIA + AssemblyAI + TTS elegido, sin respaldo automático | Cadenas con respaldo (si la medición lo justifica) | 2/5 |
| Palabras nuevas | No existe | 3 por sesión, con traducción | 3 |
| Descargas | No existen (solo copiar texto) | `session.zip` en el navegador | 3 |
| Frontend | Estilos inline, componente de ~570 líneas | Sistema de diseño + hooks | 4 |
| Validación de entradas / rate limit | Parcial / placeholder | Real | 0 y 5 |

## 5. Hallazgos (lo que hoy frena el objetivo)

### Latencia (la queja principal) — causas 🟡 hipótesis hasta medir; la estructura en serie es 🟢
1. **ASR con subida + sondeo**: AssemblyAI se usa en modo "archivo pregrabado"
   (upload → crear → poll). Es probablemente la etapa más lenta. *Hipótesis: sin medir.*
2. **LLM sin límite de longitud**: no hay `max_tokens` ni regla de brevedad por turno;
   respuestas largas multiplican el tiempo de LLM **y** de TTS.
3. **Sin streaming**: el TTS espera el texto completo; el audio llega completo antes
   de reproducirse.
4. **Tres viajes en serie** navegador→Vercel (más posibles arranques en frío).
5. **Sin `maxDuration` ni región fijada** en ningún Route Handler (verificado):
   una transcripción lenta puede chocar con el límite por defecto de la función.
6. La línea base real **no está medida**: hay que sacarla de los logs `⏱️` antes de decidir.

### Pedagogía
7. **No hay niveles.** Un único prompt para todos; "2–3 oraciones" solo se pide al
   analizar texto pegado.
8. El prompt está en español y manda "responde en el idioma del usuario": un A1 puede
   recibir respuestas largas y complejas.
9. El feedback final no conoce el nivel ni extrae vocabulario nuevo.

### Seguridad / robustez
10. 🟢 `/api/cascade` acepta `messages` del cliente **sin validar roles ni tamaño**
    (un cliente podría inyectar mensajes `system`): ese es el riesgo real de inyección.
    *Corregido tras la auditoría:* `/api/feedback` acepta el rol `system` en la ruta, pero
    `session-review.ts` lo **descarta** antes de llamar al modelo; lo que preocupa ahí es que se
    autentica con la contraseña, sin caducidad ni tope de tamaño (equivale a un proxy LLM libre).
    `/api/tts-benchmark` y `/api/cascade` `speak` no limitan la longitud del texto.
11. Rate limit es un *placeholder* que siempre devuelve `true`.
12. Cuotas gratuitas compartidas entre 4 usuarios (ElevenLabs 10k caracteres/mes se
    agota rápido); no hay cadena de respaldo automática entre motores.

### Incoherencias código ↔ documentación
13. ⚠️ **Qué TTS usa realmente la UI** (verificado en
    [VoiceSession.tsx](../components/VoiceSession.tsx), `synthesizeCoachAudio`, y en
    [types/session.ts](../types/session.ts)):

    | Opción en pantalla | Ruta real | Motor que suena |
    |---|---|---|
    | Cascada NVIDIA + ElevenLabs (**valor por defecto**) | `/api/cascade` `speak` con `ttsProvider: 'elevenlabs'` fijo | ElevenLabs |
    | Fish Audio · Deepgram Aura-2 · Cartesia Sonic · Kokoro/fal.ai | `/api/tts-benchmark` con el `engine` elegido | El que se eligió |
    | Gemini | Deshabilitado (no seleccionable) | — |

    **No hay contaminación de mediciones:** elegir Fish, Deepgram, Cartesia o Kokoro suena realmente ese
    motor. Lo "forzado" es solo la opción por defecto, y su nombre ya dice ElevenLabs. Lo que sí es cierto:
    (a) ese valor por defecto gasta la cuota gratuita más escasa (ver 28) y (b) **Magpie no es alcanzable
    desde la UI** y es una hipótesis sin validar (ver 24). Si Magpie fallara, `nvidia-cascade.ts` saltaría
    **en silencio** a ElevenLabs.
14. ⚠️ `.env.example` trae `NVIDIA_CHAT_MODEL=deepseek-ai/deepseek-v4-flash`, modelo dado
    de baja (error 410, ver commit `7aca324`). Copiarlo rompe el LLM.
15. ✅ *Resuelto:* `CLAUDE.md` estaba desactualizado (iteraciones 2–3 "pendientes", árbol de carpetas
    corrupto, mezclaba plan con estado); se reescribió como "solo lo de hoy". `ROADMAP.md`,
    `ROADMAP2.md` e `iteraciones.md` ahora llevan aviso de **histórico**; `README.md` sigue
    diciendo DeepSeek/ElevenLabs (pendiente en Fase 0).
16. ⚠️ `ProviderSelector` ofrece "Fluidez (OpenAI)", que lanza *"Modo realtime no implementado"*.
17. Documentos duplicados/mal ubicados: `arquitectura-coach-voz-bilingue.md` es copia de
    `docs/arquitectura.md`; `types/ProximosPasos.md` es un volcado de chat.
18. El temporizador de la UI está fijo en 5 (`maxMinutes={5}`) aunque el token usa `SESSION_MAX_MINUTES`.

22. 🟢 `process.env` se lee fuera de `lib/config.ts` en `nvidia-cascade.ts` (`ELEVENLABS_API_KEY`) y
    `nvidia-tts.ts` (`NVIDIA_TTS_ENDPOINT`), contra la convención del proyecto.
23. 🟡 `detectLanguage` (en `lib/language-detector.ts`) decide la voz con una heurística de palabras
    comunes. Sin el flag `u`, `\b` falla con palabras acentuadas ("qué", "está", "cómo") y "a" figura
    en ambas listas. Con frases cortas o mixtas puede elegir mal la voz.

### Hallazgos de la auditoría del 2026-11-07
*(Clasificados: **R** = problema real que afecta hoy a usuarios o a la seguridad · **H** = hipótesis o
mejora que no está rota.)*

24. **H** 🟢 **Magpie sin validar.** `nvidia-tts.ts` llama a `/v1/audio/speech` con el comentario "a confirmar
    la URL exacta". Se sabe que **no está validado**; **no se sabe que esté roto**.
25. **R** 🟢 **Turnos que se pueden solapar (el más importante).** `audio-capture.ts` (`handleRecordingStop`)
    pone `processing`, llama a `onAudioReady` **sin esperar** y enseguida pone `idle`; `VoiceSession.tsx`
    copia ese estado, así que el 🎤 reaparece mientras siguen ASR, LLM y TTS y se puede grabar otro turno.
    Dos turnos simultáneos escriben en `messagesRef`. Además **falsea la percepción de latencia**: si
    Sophia tarda 8 s pero el micrófono parece listo a los 1 s, la app parece rota.
26. **R** 🟢 **Historial desincronizado al fallar:** el mensaje del usuario entra en `messagesRef` antes de
    `respond`; si `respond` falla, el siguiente turno manda dos `user` seguidos. Si falla el TTS en un
    turno de voz, la respuesta queda en el historial pero no en pantalla.
27. **R** 🟢 **Sondeo de AssemblyAI sin límite:** `while (true)` sin timeout ni cancelación (`nvidia-cascade.ts`).
28. **R** 🟢 **ElevenLabs es el valor por defecto de la UI** (`useState<TTSEngineId>('cascade')`); trunca a
    2000 caracteres por llamada, así que ~5 llamadas agotan los 10 000 del mes.
29. **R** 🟢 **"Fluidez (OpenAI)":** `session/route.ts` llama a `createRealtimeSession()` **sin try/catch**:
    sin `OPENAI_API_KEY` devuelve 500 sin manejar; con la clave crea una sesión de pago y luego el frontend
    lanza "no implementado". Su descripción promete ~$0.03–0.05/min, contra el objetivo de coste ≈ 0.
30. **R** 🟢 **Fuerza bruta:** sin rate limit real y con contraseña única, cualquiera con la URL puede probar
    contraseñas. Los errores devuelven al cliente el texto crudo de los proveedores.
31. **H** 🟢 **`<think>`:** `respond` no filtra bloques `<think>`, pero `session-review.ts` sí (señal de que ya
    se vieron). Importa **cuando se ponga `max_tokens`**: con un modelo que razona puede dar respuestas
    vacías o cortadas, o mandar `<think>` al TTS.
32. **H** 🟢 **`Content-Type: audio/mpeg` fijo** en `cascade/route.ts`, aunque el motor devuelva WAV
    (importa para nombrar archivos en una futura descarga).
33. **H** 🟢 **Las URLs `blob:` del audio nunca se liberan** (`revokeObjectURL`).
34. **H** 🟡 **Autoplay en iOS:** `play()` ocurre segundos después del toque y el elemento `Audio` se crea
    fuera del gesto; podría bloquearse. Sin probar en un iPhone.
35. **H** 🟢 **Los logs `⏱️` solo existen en la consola del navegador:** medir en el móvil exige depuración remota.
36. **R** 🟢 **Documentación desfasada:** `docs/SETUP.md` sigue anclado en la iteración 1 (DeepSeek, sondeo
    de 1 s, `npm`, "frontend pendiente"); `README.md` dice `npm install`, "JWT" y funciones "pendientes";
    `CLAUDE.md` pide `ELEVENLABS_API_KEY` y `.env.example` la marca "solo fallback".
37. **H** 🟢 **Restos sin uso:** `test-backend.js`, `app/test/page.tsx`; alias no documentado `FISH_API_KEY`;
    `arquitectura-coach-voz-bilingue.md` es **idéntico byte a byte** a `docs/arquitectura.md`.
38. **H** 🟢 **`npm run lint` no funciona:** no hay ESLint instalado.
39. **R** 🟢 **Secretos en un archivo local:** `.claude/settings.local.json` contiene una clave de AssemblyAI
    y la contraseña de la app dentro de comandos `curl` guardados. **Nunca se commiteó** y ya está en
    `.gitignore` (2026-11-07). La rotación está **pospuesta por decisión del usuario**
    (decisión #11 en [PasosObjetivo.md](./PasosObjetivo.md)).
40. **H** 🟡 **Tensión en el nivel A1:** con 8–12 palabras no caben a la vez reconocimiento, corrección
    implícita y pregunta (el plan lo sube a 10–15).

**Lo que la auditoría NO encontró roto:** los motores de voz alternativos (Fish, Deepgram, Cartesia,
Kokoro) y ElevenLabs funcionan y se enrutan correctamente. **No se tocan** hasta tener mediciones.

### Frontend
19. Estilos *inline* sin sistema de diseño; cuerpo oscuro (`#0b0d10`) con paneles blancos
    (`#fff`) en la sesión → aspecto inconsistente. Sin revisión móvil documentada.
20. Lógica de audio, red, estado y UI mezcladas en un solo componente grande.
21. Los audios del coach existen como `blob:` URL en memoria (`audioUrl`): descargarlos
    es técnicamente sencillo, pero hoy no hay botón.

## 6. Lo que está bien y se conserva

- Arquitectura serverless sin estado, token firmado, keys solo en servidor.
- Principio "sin persistencia de conversaciones".
- Interfaz `CascadeProvider` y carpeta `lib/tts/` ya separan proveedores.
- El flujo conversacional y las preguntas actuales (el usuario las valora mucho).
- Proveedores de voz gratuitos (no se cambian por otros de pago).

## 7. Datos que faltan para decidir bien

- Latencia real por etapa (promedio y peor caso) — ver Fase 0 en [PasosObjetivo.md](./PasosObjetivo.md).
- Qué motor de voz usa realmente cada usuario y si ElevenLabs ya se agotó.
- Dispositivos de los 4 usuarios (móvil vs. escritorio) y país/región.
