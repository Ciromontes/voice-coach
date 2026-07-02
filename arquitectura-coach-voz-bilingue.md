# Especificación de Arquitectura — Coach Conversacional de Voz Bilingüe (ES/EN)

**Tipo de proyecto:** herramienta personal de práctica de idiomas por voz
**Proveedores de IA:** dos proveedores intercambiables, seleccionables por el usuario o por configuración —
  1. **OpenAI API** (`gpt-realtime-mini` como motor principal)
  2. **NVIDIA NIM** (`build.nvidia.com`, catálogo gratuito de modelos abiertos — DeepSeek, Kimi, Canary, Chatterbox)
**Fecha de referencia de precios:** julio 2026 (verificar siempre en `platform.openai.com/docs/pricing` y `build.nvidia.com` antes de implementar; ambos catálogos cambian con frecuencia)

---

## 0. Resumen ejecutivo (recomendación)

Para tu caso —**1 usuario, sesiones de 5 minutos, uso personal, prioridad en fluidez y costo bajo**— la recomendación es una arquitectura **con dos proveedores intercambiables**, seleccionables mediante una variable de configuración (o un toggle en la UI), donde la app expone exactamente las mismas capacidades sin importar cuál esté activo:

> **Proveedor A — OpenAI (`gpt-realtime-mini`, Realtime API):** motor de máxima fluidez, voz-a-voz nativa, costo bajo pero no cero (~$0.03–0.05/min).
> **Proveedor B — NVIDIA NIM (modelos abiertos/chinos: Canary, DeepSeek/Kimi, Chatterbox):** costo $0 (créditos gratuitos, rate-limited), pero arquitectura en cascada (más pausas entre turnos, sin garantía de servicio).

Ambos se integran detrás de una **misma interfaz interna** en el backend (ver sección 2.1), así que el frontend, los subtítulos, el manejo de sesión de 5 minutos, el "pega un párrafo" y las consultas de traducción funcionan igual sin importar cuál proveedor esté activo. La diferencia que sí notará el usuario es la fluidez: Proveedor A se siente como una llamada real; Proveedor B se siente más por turnos, con una pequeña pausa entre que terminas de hablar y empieza la respuesta.

Razón corta para tener ambos: a tu volumen, la diferencia de costo entre usar solo OpenAI o solo NIM es de apenas 1–3 dólares al mes — no es la variable decisiva. Tener el selector te da lo mejor de los dos mundos: fluidez cuando la quieres, costo cero cuando prefieres no gastar nada (por ejemplo, para practicar mucho sin pensar en el presupuesto), y un plan B automático si algún proveedor falla o cambia condiciones. Más detalle justificado en las secciones 3 y 10.

---

## 1. Diagrama de flujo de datos (paso a paso)

### 1.1 Flujo con Realtime API (recomendado, modo principal)

```
[Usuario habla]
      │  (audio PCM16 capturado por el micrófono del navegador)
      ▼
[Frontend: WebRTC o WebSocket]
      │  streaming de audio en vivo
      ▼
┌───────────────────────────────────────────┐
│  OpenAI Realtime API                       │
│  Endpoint: v1/realtime                     │
│  Modelo: gpt-realtime-mini                 │
│                                             │
│  1) VAD (detección de silencio) detecta    │
│     fin de turno del usuario               │
│  2) El modelo transcribe internamente el   │
│     audio → emite evento de texto parcial  │
│     (para subtítulo del usuario)           │
│  3) El modelo razona sobre el turno con    │
│     las instrucciones de "coach" fijadas   │
│     en la sesión (system prompt)           │
│  4) Genera respuesta en audio + texto en   │
│     streaming (tokens de audio y texto     │
│     salen casi simultáneos)                │
└───────────────────────────────────────────┘
      │  eventos: response.audio.delta
      │           response.text.delta (o audio_transcript.delta)
      ▼
[Frontend]
   ├─► Reproduce audio en streaming (baja latencia, sin esperar la respuesta completa)
   └─► Pinta subtítulo en vivo (usuario y respuesta) token a token
```

Puntos clave de este flujo:
- **Un solo endpoint, una sola conexión persistente** por sesión (WebSocket o WebRTC).
- La transcripción para subtítulos **no es una llamada aparte**: viene incluida como eventos de la misma sesión Realtime (`conversation.item.input_audio_transcription` y los deltas de texto de la respuesta).
- El "pegar un párrafo para conversar sobre él" se envía como **evento de texto** (`conversation.item.create` con contenido tipo texto) dentro de la misma sesión — no requiere otro modelo.
- Las preguntas tipo *"¿cómo se dice esta frase en inglés?"* se resuelven con **instrucciones de rol** en el system prompt de la sesión (ver sección 4), no con un modelo aparte.

### 1.2 Flujo con arquitectura en cascada (modo alternativo / respaldo de bajo costo)

```
[Usuario habla]
      ▼
[Frontend graba audio en bloques cortos (ej. por turno de habla, con VAD del navegador)]
      ▼
┌─────────────────────────────┐
│ 1) Transcripción             │
│ Endpoint: v1/audio/transcriptions
│ Modelo: gpt-4o-mini-transcribe │
│ → texto del usuario (subtítulo #1)
└─────────────────────────────┘
      ▼
┌─────────────────────────────┐
│ 2) Razonamiento / respuesta  │
│ Endpoint: v1/responses (o chat/completions)
│ Modelo: gpt-5.4-mini          │
│ Input: texto transcrito + rol de coach + contexto de la sesión
│ → texto de respuesta (subtítulo #2)
└─────────────────────────────┘
      ▼
┌─────────────────────────────┐
│ 3) Síntesis de voz            │
│ Endpoint: v1/audio/speech     │
│ Modelo: gpt-4o-mini-tts       │
│ → audio de respuesta          │
└─────────────────────────────┘
      ▼
[Frontend reproduce audio + ya tenía el texto de los pasos 1 y 2 para subtítulos]
```

Puntos clave:
- **3 llamadas HTTP secuenciales por turno de conversación** → cada una espera a que termine la anterior (transcribir → pensar → hablar). Esto introduce una pausa perceptible entre que el usuario termina de hablar y empieza a escuchar la respuesta (típicamente 1.5–4 segundos sumando las tres latencias, salvo que optimices con streaming parcial en cada etapa).
- El "párrafo pegado" y las preguntas de traducción se resuelven en el paso 2 (`gpt-5.4-mini`), igual que en Realtime, pero sin necesidad de pasar por audio.

---

## 2. Componentes del sistema

```
┌─────────────────────────────────────────────────────────────┐
│                         FRONTEND                              │
│  (React/HTML+JS simple, desplegado en hosting estático)       │
│  - Captura de micrófono (getUserMedia)                        │
│  - Cliente WebRTC/WebSocket (OpenAI) o cliente fetch (NIM)    │
│  - Renderizado de subtítulos en vivo (idéntico en ambos modos)│
│  - Campo de texto para pegar párrafos                         │
│  - Temporizador de sesión (5 min) y botón "Terminar sesión"   │
│  - Pantalla de "password compartida" (auth mínima)            │
│  - Selector de proveedor: "Fluidez (OpenAI)" / "Gratis (NIM)" │
└─────────────────────────────────────────────────────────────┘
                     │  HTTPS (nunca expone ninguna API key)
                     ▼
┌─────────────────────────────────────────────────────────────┐
│                    BACKEND LIGERO (obligatorio)                │
│  (Function/Edge Function serverless, no servidor 24/7)         │
│  Responsabilidades:                                            │
│   1. Verificar la password compartida                         │
│   2. Capa de abstracción "VoiceCoachProvider" (ver 2.1)        │
│      que expone la MISMA interfaz al frontend sin importar     │
│      qué proveedor esté activo                                │
│   3. Si proveedor = OpenAI → emitir client_secret efímero de   │
│      Realtime (o proxear las 3 llamadas si es modo cascada)    │
│   4. Si proveedor = NVIDIA NIM → orquestar y proxear las 3     │
│      llamadas (ASR → LLM → TTS) usando la key de NIM           │
│   5. Aplicar límites básicos (rate limiting por IP/sesión)     │
└─────────────────────────────────────────────────────────────┘
              │                                    │
   HTTPS con OPENAI_API_KEY              HTTPS con NVIDIA_API_KEY
   (nunca sale del backend)              (nunca sale del backend)
              ▼                                    ▼
┌───────────────────────────┐        ┌───────────────────────────┐
│  OpenAI API                │        │  NVIDIA NIM                │
│  (platform.openai.com)     │        │  (integrate.api.nvidia.com)│
│  - v1/realtime  (principal)│        │  - ASR: Canary-1B-Flash    │
│  - v1/audio/transcriptions │        │  - LLM: DeepSeek V4 Flash  │
│  - v1/responses            │        │    o Kimi K2.6             │
│  - v1/audio/speech         │        │  - TTS: chatterbox-        │
│                             │        │    multilingual-tts        │
└───────────────────────────┘        └───────────────────────────┘
```

### 2.1 La capa de abstracción "VoiceCoachProvider"

Para que el resto de la app (frontend, subtítulos, temporizador, lógica de sesión) **no tenga que saber cuál proveedor está activo**, el backend define una interfaz única con estas operaciones, independientemente de a quién llame por debajo:

- `startSession()` → abre lo que corresponda (conexión Realtime o simplemente marca inicio de cascada) y devuelve al frontend lo necesario para empezar a hablar.
- `sendUserAudio(chunk)` / `sendUserText(texto)` → recibe la entrada del usuario (voz o el párrafo pegado).
- `onAssistantTextDelta(callback)` → emite el texto de la respuesta a medida que está disponible, para pintar subtítulos. En OpenAI llega como streaming token a token; en NIM llega en un solo bloque al terminar el paso 2 de la cascada, pero el frontend lo consume igual.
- `onAssistantAudioChunk(callback)` → emite audio de la respuesta a medida que está disponible.
- `endSession()` → cierra conexión/limpia estado, descarta el contexto.

Esto significa que **agregar NVIDIA NIM no duplica la lógica de UI**: solo se implementa una segunda clase que cumple la misma interfaz, y el selector del usuario simplemente decide cuál instanciar al abrir sesión. Es el mismo patrón que ya usabas mentalmente para el modo cascada de OpenAI (sección 1.2) — aquí se generaliza a "cualquier proveedor en modo cascada" (OpenAI-cascada o NIM-cascada comparten casi el mismo código de orquestación, solo cambian el `base_url`, la API key y los nombres de modelo, porque NIM es compatible con el formato de API de OpenAI).

**¿Por qué necesitas backend aunque sea "solo para ti"?**
Porque ninguna API key (ni la de OpenAI ni la de NVIDIA) **puede vivir en el frontend** (JS del navegador es público). Con Realtime API de OpenAI, el backend pide un **token efímero** (`client_secret`) y se lo entrega al frontend, que se conecta directo a OpenAI con baja latencia. Con NIM (y con el modo cascada de OpenAI), como son llamadas REST normales compatibles con el formato OpenAI, el backend actúa como proxy de cada llamada usando la key correspondiente guardada como variable de entorno secreta.

---

## 3. Decisión: Realtime API vs. cascada vs. híbrido

### 3.1 Comparación de fluidez

| Aspecto | Realtime API (`gpt-realtime-mini`) | Cascada (transcribe + mini + tts) |
|---|---|---|
| N.º de llamadas por turno | 1 conexión persistente, streaming | 3 llamadas HTTP secuenciales |
| Latencia percibida turno-a-turno | Baja (~300–800 ms hasta el primer audio) | Media-alta (~1.5–4 s, suma de 3 latencias) |
| Interrupciones tipo "barge-in" (cortar mientras habla la IA) | Soportado nativamente | No soportado sin lógica adicional compleja |
| Entonación/prosodia | Voz-a-voz nativa, más natural | TTS aplicado sobre texto generado, algo más "leído" |
| Texto para subtítulos | Viene incluido en los mismos eventos | Ya lo tienes como subproducto de los pasos 1 y 2 |

### 3.2 Comparación de costo aproximado (cifras de referencia, **verificar antes de construir**)

Estimación para **1 minuto de conversación con turnos cortos** (no incluye reintentos ni prompts largos):

| Modelo/ruta | Tarifa aproximada | Costo aprox. por minuto de sesión |
|---|---|---|
| `gpt-realtime-mini` — audio | ~$12–13 /1M tokens audio in · ~$25–26 /1M tokens audio out (estimado, ~60% más barato que `gpt-realtime`) | ~$0.03–0.05/min |
| `gpt-realtime-mini` — texto (system prompt, etc.) | $0.60 in / $2.40 out por 1M tokens (cacheado: $0.06 in) | Pequeño si el prompt de sistema se cachea |
| `gpt-4o-mini-transcribe` | $1.25 in / $5.00 out por 1M tokens | ~$0.003/min |
| `gpt-5.4-mini` (razonamiento) | $0.75 in / $4.50 out por 1M tokens | ~$0.001–0.003/min (turnos cortos) |
| `gpt-4o-mini-tts` | $0.60/1M tokens texto in + $12/1M tokens audio out | ~$0.015/min |
| **Total cascada estimado** | | **~$0.02–0.025/min** |

**Conclusión numérica:** a tu escala (sesiones de 5 min, uso personal, quizá algunas sesiones al día), la diferencia entre las dos rutas es de **fracciones de centavo por sesión**. Incluso practicando 5 minutos diarios todos los días del mes, la diferencia total ronda **1–3 dólares al mes**. Ese ahorro no justifica sacrificar fluidez cuando la fluidez es explícitamente una de tus dos prioridades.

### 3.3 Recomendación final e híbrido sugerido

- **Motor principal de conversación de voz → Realtime API (`gpt-realtime-mini`)**. Aquí vive la fluidez, los subtítulos en vivo, el rol de coach, y el manejo de "pega un párrafo" y "cómo se dice X" (todo dentro de la misma sesión, mezclando eventos de texto y audio).
- **Uso puntual de cascada como "válvula de ahorro" opcional**, útil si:
  - Quieres un **modo texto-only** de repaso rápido (sin voz) para cuando no puedes hablar en voz alta — ahí no necesitas Realtime en absoluto, solo `gpt-5.4-mini` vía `v1/responses`, que es el más barato de todos.
  - En el futuro escalas a 10–20 usuarios y quieres ofrecer un **plan gratuito/económico** para algunos usuarios con más pausas a cambio de menor costo.
- No recomiendo migrar la conversación completa a cascada solo por costo: el ahorro real es marginal para tu volumen, y la cascada consume más tiempo de desarrollo (orquestar 3 llamadas, manejar streaming parcial en cada etapa para que no se sienta lento).

### 3.4 Selector de proveedor: OpenAI vs. NVIDIA NIM, lado a lado

Con la capa de abstracción de la sección 2.1, el proyecto no tiene que elegir *uno* de los dos de forma permanente — puede ofrecer ambos y dejar que decidas en cada sesión (o dejarlo fijo por configuración si prefieres no pensarlo). Tabla resumen para decidir cuál usar en cada momento:

| Escenario | Proveedor recomendado |
|---|---|
| Quieres la sensación más cercana a una conversación real, sin pausas | OpenAI (`gpt-realtime-mini`) |
| Vas a practicar mucho en un día y no quieres pensar en el gasto | NVIDIA NIM (gratis) |
| Estás probando cambios al system prompt o iterando el MVP | NVIDIA NIM (gratis, sin miedo a gastar de más mientras iteras) |
| OpenAI está alcanzando tu límite de gasto mensual configurado | NVIDIA NIM como respaldo automático (ver sección 6) |
| NVIDIA NIM está dando timeouts (hora pico, alta demanda del free tier) | OpenAI como respaldo automático |

El detalle completo de la ruta NVIDIA NIM (diagrama de flujo, modelos concretos, costos y riesgos específicos) está en la **sección 10**.

---

## 4. Manejo de la sesión

**Apertura de sesión:**
1. Usuario ingresa la password compartida en el frontend.
2. Frontend pide al backend un token efímero de Realtime (`POST /session` en tu backend → backend llama a OpenAI con tu API key real y pide `client_secret`).
3. Frontend abre conexión WebRTC/WebSocket a OpenAI usando ese token.
4. Backend/frontend inyecta las **instrucciones de sistema** al iniciar la sesión (`session.update`), por ejemplo:
   - Rol: coach conversacional bilingüe ES/EN.
   - Reglas: nunca salir del rol de coach aunque te pregunten "cómo se dice X" — responder la traducción y seguir la conversación, no convertirse en traductor genérico.
   - Si el usuario pega un párrafo, tratarlo como material de discusión (resumen, preguntas, debate), no como una nueva sesión distinta.
5. Si el usuario pega texto, se envía como `conversation.item.create` de tipo texto dentro de la misma sesión — **no se abre una sesión nueva**.

**Duración y cierre (5 minutos, sin memoria persistente):**
- El frontend lleva un temporizador de 5 minutos desde el primer turno real (no desde la apertura de conexión, para no penalizar al usuario si tarda en empezar).
- Al llegar a 5 minutos (o si el usuario pulsa "Terminar"):
  1. Frontend cierra la conexión Realtime (`close()` del WebSocket/WebRTC).
  2. Frontend **descarta todo el estado en memoria** (transcript, historial de la sesión) — no se persiste en ningún backend ni base de datos.
  3. No se guarda ningún resumen ni "memoria" entre sesiones: la próxima vez que el usuario entre, es una sesión nueva desde cero, tal como pediste.
- El backend no necesita guardar nada tampoco: su única función es emitir tokens efímeros y (opcionalmente) contar uso para límites de costo (ver sección 6). Si quieres estadísticas de uso (minutos practicados por día), eso sí puede persistir aparte, pero el **contenido de la conversación no se guarda**.

---

## 5. Protección de la API key sin sistema de autenticación complejo

1. **La API key real vive solo en el backend**, como variable de entorno secreta (nunca en el código del frontend, nunca en el repositorio Git).
2. El frontend nunca llama a OpenAI directamente con tu key. Para Realtime, el patrón correcto de OpenAI es:
   - Backend → llama a OpenAI para crear una "sesión Realtime" y recibe un `client_secret` efímero (vida corta, minutos).
   - Backend entrega ese `client_secret` al frontend.
   - Frontend usa el `client_secret` para conectar directo a OpenAI — así el audio no tiene que pasar por tu servidor (menor latencia), pero tu key permanente nunca se expone.
3. **Auth mínima tipo password compartida**: antes de darle el token efímero al frontend, el backend exige un header o campo con una contraseña simple que solo tú conoces (comparada contra una variable de entorno). Esto evita que alguien descubra la URL de tu backend y consuma tu cuota sin que lo sepas. No hace falta login de usuarios, cuentas, ni JWT complejo — un simple `if (password !== process.env.APP_PASSWORD) return 401` es suficiente para 1–20 usuarios de confianza.
4. Aplica **CORS restringido** en el backend (solo tu dominio de frontend puede llamarlo) como capa adicional simple.
5. Nunca subas el archivo `.env` a un repositorio público; usa los "secrets"/variables de entorno del proveedor de hosting (ver sección 7).

---

## 6. Estrategia de control de costos con herramientas nativas de OpenAI

1. **Límites de gasto (spending limits) en el dashboard de OpenAI**: configura un límite mensual duro en `platform.openai.com` (Billing → Limits). Si se alcanza, la API deja de responder — es tu "fusible" de seguridad ante un bug que deje la sesión abierta consumiendo indefinidamente.
2. **Alertas de uso por correo**: configura umbrales de aviso (ej. 50%, 80% del presupuesto) para enterarte antes de llegar al límite duro.
3. **Truncado de contexto en Realtime**: usa los parámetros de `session.update` para limitar el historial de conversación que se re-envía en cada turno (Realtime permite truncar turnos antiguos automáticamente). En sesiones de 5 minutos esto casi no importa, pero es buena práctica dejarlo configurado como salvaguarda si alguna sesión se alarga.
4. **Duración máxima de sesión forzada por el backend**: además del temporizador del frontend (que el usuario podría manipular abriendo devtools), haz que el backend limite la vigencia del token efímero a, por ejemplo, 6–7 minutos, así aunque alguien intente extender la sesión desde el cliente, la conexión se corta igual del lado de OpenAI.
5. **Prompt de sistema corto y estable**: mantener las instrucciones de "coach" concisas reduce tokens de texto en cada turno (relevante sobre todo si activas caching de prompt).
6. **Panel de uso (`Usage` en el dashboard)**: revisa periódicamente el desglose por modelo/endpoint para detectar si accidentalmente estás usando el modelo grande (`gpt-realtime` en vez de `gpt-realtime-mini`) o si alguna sesión quedó abierta más tiempo del esperado.
7. **Modo cascada como fallback de emergencia**: si en algún mes el gasto de Realtime se dispara más de lo esperado (por ejemplo, prompts de sistema mal cacheados), puedes tener un *feature flag* que cambie temporalmente al flujo en cascada, mucho más barato por diseño, mientras ajustas la configuración.

---

## 7. Opciones de hosting gratuito/económico

**Frontend (estático, React/HTML+JS):**
- Vercel (plan Hobby, gratuito) — despliegue directo desde Git, HTTPS automático.
- Netlify (plan gratuito) — alternativa equivalente.
- Cloudflare Pages (plan gratuito) — muy buen rendimiento global.

**Backend (solo necesita ejecutarse en peticiones cortas: emitir token efímero, verificar password, opcionalmente proxear cascada):**
- **Vercel Functions / Netlify Functions / Cloudflare Workers** — todas tienen tier gratuito generoso para este volumen (pocas invocaciones al día, ejecuciones de milisegundos a pocos segundos). Esto es ideal porque **no pagas por un servidor corriendo 24/7**, solo por invocación.
- Si prefieres algo más "tradicional" para aprender: Railway o Render tienen planes gratuitos/muy baratos con sleep automático cuando no hay tráfico (aceptable para uso personal, aunque añade un pequeño "cold start" en la primera petición del día).

**Recomendación concreta para tu stack:** dado que ya trabajas con Next.js en otros proyectos (Alphaxis), **Vercel (frontend + Functions en el mismo proyecto)** es probablemente la opción de menor fricción: un solo repo, un solo despliegue, variables de entorno gestionadas desde el mismo dashboard, y tier gratuito más que suficiente para 1–20 usuarios con sesiones cortas.

---

## 8. Riesgos técnicos y puntos débiles de la arquitectura

| Riesgo | Impacto | Mitigación |
|---|---|---|
| Token efímero mal implementado y la key real termina expuesta en el frontend por error | Alto (cuenta comprometida) | Revisar cuidadosamente que **ninguna** llamada desde el navegador use la key permanente; solo el `client_secret` |
| Usuario (o un tercero que descubra la URL) deja una sesión Realtime abierta indefinidamente | Medio (gasto inesperado) | Límite de duración del lado backend + límite de gasto duro en OpenAI |
| Latencia variable de red afecta la "fluidez" incluso con Realtime | Medio | Usar WebRTC (mejor que WebSocket para audio en redes inestables) cuando sea posible |
| VAD (detección de turno) corta al usuario a mitad de frase o no distingue bien español/inglés mezclado (code-switching) | Medio (frustración, no técnico-financiero) | Ajustar sensibilidad de VAD; probar con frases mixtas reales antes de dar por cerrado el MVP |
| Cold start del backend serverless si usas Render/Railway con "sleep" | Bajo | Aceptable para uso personal; usar Vercel/Cloudflare Functions evita este problema |
| Falta de persistencia significa que si la conexión se cae a mitad de sesión, se pierde todo el contexto | Bajo (es lo esperado según tus requisitos, pero puede frustrar si pasa seguido) | Reintento de reconexión simple en el frontend con aviso claro al usuario |
| Escalar a 10–20 usuarios con una sola password compartida mezcla el uso de todos bajo una sola cuota | Medio si llegas a ese punto | Al escalar, pasar a tokens individuales simples (no login completo) por usuario, para poder ver consumo por persona y cortar a alguien puntual si hace falta |
| Cambios de precios/versión de modelos de OpenAI (`gpt-realtime-mini` puede tener nuevas versiones) | Bajo-medio | Revisar el dashboard de precios antes de cada actualización grande del proyecto |
| Mantener dos integraciones (OpenAI + NIM) duplica superficie de error y de mantenimiento | Medio | La capa `VoiceCoachProvider` (sección 2.1) contiene el impacto: un bug en un proveedor no debería tocar el código del otro |
| NVIDIA NIM cambia o retira su free tier sin aviso (es *preview*, no un compromiso comercial) | Medio | No depender de NIM como único proveedor; OpenAI queda como ruta garantizada aunque tenga costo |

---

## 9. Plan de fases

### Fase 1 — MVP mínimo funcional
- Frontend simple (una sola pantalla): password de acceso, botón de "iniciar sesión de práctica", indicador de tiempo restante, área de subtítulos en vivo, campo para pegar texto.
- Backend mínimo: un endpoint que valida password y emite el token efímero de Realtime.
- Integración directa con `gpt-realtime-mini` vía WebRTC.
- System prompt de coach bilingüe con las reglas básicas (no salir del rol, responder consultas de traducción sin romper la conversación).
- Cierre de sesión por temporizador de 5 minutos, sin persistencia de ningún tipo.
- Límite de gasto configurado en el dashboard de OpenAI desde el día uno (antes de compartir el link con nadie más).

### Fase 2 — Pulido de experiencia + segundo proveedor
- Mejoras de latencia: ajuste fino de parámetros de VAD, uso de WebRTC si empezaste con WebSocket.
- Subtítulos con mejor UX (resaltado de la palabra actual, distinción visual clara usuario/IA).
- Manejo más robusto de reconexión si se cae la red.
- Modo texto-only opcional (usando solo `gpt-5.4-mini` vía `v1/responses`) para practicar sin hablar en voz alta.
- **Implementar la capa de abstracción `VoiceCoachProvider` (sección 2.1)** y agregar NVIDIA NIM como segundo proveedor (sección 10), con selector en la UI ("Fluidez" vs. "Gratis").
- Fallback automático simple: si el proveedor activo devuelve error (límite de gasto alcanzado en OpenAI, o 402/429 en NIM), ofrecer cambiar al otro sin perder la sesión en curso.

### Fase 3 — Preparar para escalar (10–20 usuarios), sin rediseñar desde cero
- Reemplazar la password única compartida por **tokens individuales simples** (un string por persona, sin cuentas ni contraseñas de usuario), permitiendo ver consumo por token en tus logs.
- Añadir contadores de uso básicos (minutos por token/usuario) para detectar abuso sin necesidad de un sistema de facturación.
- Evaluar si conviene mover el backend de Functions serverless a un servicio con más control si el volumen de invocaciones lo justifica (probablemente no será necesario a esta escala).
- Revisar si conviene implementar el modo cascada como opción de "modo económico" seleccionable, ahora que hay más usuarios y el ahorro relativo empieza a sumar más en términos absolutos.

### Explícitamente fuera de alcance (no construir todavía)
- Sistema de cuentas/login tradicional.
- Suscripciones o pasarelas de pago.
- Memoria persistente entre sesiones.
- Servidores corriendo 24/7 fuera de los tiers gratuitos de funciones serverless.

---

## 10. Ruta alternativa: NVIDIA NIM (modelos abiertos/chinos, costo $0)

### 10.1 Qué es y por qué encaja aquí

**NVIDIA NIM** (`build.nvidia.com`) es un catálogo de más de 100 modelos abiertos, alojados por NVIDIA, expuestos mediante un **endpoint compatible con el formato de API de OpenAI** (`https://integrate.api.nvidia.com/v1`). El acceso es gratuito durante el periodo de *preview*: se obtiene una API key con solo un correo (sin tarjeta de crédito), con un número de créditos iniciales y, para algunos modelos, cuotas base diarias que persisten incluso agotados los créditos.

Importante: dentro de este catálogo **no existe (todavía, de acceso libre) un equivalente al Realtime API voz-a-voz nativo de OpenAI**. Lo más cercano es *Nemotron 3 VoiceChat*, un modelo full-duplex de baja latencia lanzado en acceso anticipado (marzo 2026), pero requiere solicitud y no está en el catálogo público abierto todavía. Por eso esta ruta se implementa como **arquitectura en cascada** (igual patrón que la sección 1.2), no como sustituto directo del modo Realtime.

### 10.2 Flujo de datos con NVIDIA NIM

```
[Usuario habla]
      ▼
[Frontend graba audio por turno, igual que en la cascada de OpenAI]
      ▼
┌───────────────────────────────────┐
│ 1) Transcripción (ASR)             │
│ Modelo: nvidia/canary-1b-flash     │
│ (multilingüe: incluye es-ES/es-US  │
│  y en-US, mejor que Parakeet para  │
│  tu caso bilingüe)                 │
│ → texto del usuario (subtítulo #1) │
└───────────────────────────────────┘
      ▼
┌───────────────────────────────────┐
│ 2) Razonamiento / respuesta        │
│ Modelo: moonshotai/kimi-k2.6       │
│  o deepseek-ai/deepseek-v4-flash   │
│ Endpoint: /chat/completions        │
│ (mismo rol de "coach" que en       │
│  gpt-5.4-mini, mismo system prompt)│
│ → texto de respuesta (subtítulo #2)│
└───────────────────────────────────┘
      ▼
┌───────────────────────────────────┐
│ 3) Síntesis de voz (TTS)           │
│ Modelo: resembleai/chatterbox-     │
│         multilingual-tts           │
│ (23 idiomas, incluye español)      │
│ → audio de respuesta               │
└───────────────────────────────────┘
      ▼
[Frontend reproduce audio + ya tenía el texto de los pasos 1 y 2]
```

Como el endpoint es compatible con el formato OpenAI, el código de orquestación del backend (paso 1 → 2 → 3) es casi idéntico al del modo cascada de OpenAI descrito en 1.2 — solo cambia `base_url`, el nombre de la API key (`NVIDIA_API_KEY`) y los nombres de modelo. Esto es justo lo que hace viable la capa de abstracción de la sección 2.1.

### 10.3 Comparación de costo y fluidez frente a OpenAI

| | OpenAI Realtime (`gpt-realtime-mini`) | OpenAI cascada | NVIDIA NIM cascada |
|---|---|---|---|
| Costo aprox. | ~$0.03–0.05/min | ~$0.02–0.025/min | **$0** (créditos gratis + cuotas base) |
| Arquitectura | Voz-a-voz nativa, 1 conexión | Cascada, 3 llamadas | Cascada, 3 llamadas |
| Latencia | Baja, streaming | Media (~1.5–4s) | Media-alta — infraestructura *preview* compartida, sin SLA de latencia |
| Fiabilidad | Producción comercial estable | Producción comercial estable | *Preview* con rate limits; modelos flagship (DeepSeek V4 Pro, Kimi Thinking) reportan timeouts en horas pico |
| Permanencia de condiciones | Servicio comercial estable | Servicio comercial estable | NVIDIA puede cambiar cuotas del free tier sin aviso — no depender de esto como único proveedor a largo plazo |

**Conclusión:** NVIDIA NIM no mejora la fluidez respecto a la cascada de OpenAI (misma estructura de 3 llamadas), pero sí lleva el costo a cero. Tiene sentido como **segundo proveedor**, no como reemplazo único, precisamente porque cubre el escenario donde priorizas gasto cero sobre fluidez (ver tabla de la sección 3.4).

### 10.4 Riesgos específicos de esta ruta

| Riesgo | Mitigación |
|---|---|
| El free tier de NIM es explícitamente "preview" y puede cambiar condiciones, cuotas o desaparecer sin aviso | No lo uses como único proveedor si te importa la continuidad del servicio; mantén el proveedor OpenAI como respaldo |
| Modelos flagship (DeepSeek V4 Pro, Kimi Thinking) pueden dar timeout en horas de alta demanda | Usar las variantes "Flash" (más ligeras, más disponibles) como primera opción, con reintento simple |
| Términos de privacidad/procesamiento de datos de NVIDIA pueden diferir de los de OpenAI | Revisar la política de datos de NVIDIA NIM antes de enviar audio real, aunque sea uso personal |
| Rate limits del free tier pueden cortar una sesión a mitad de conversación si se agotan créditos | Igual que con OpenAI: límite de gasto/uso monitoreado, y fallback automático a OpenAI si NIM devuelve error 402/429 |

### 10.5 Ajustes a otras secciones por tener dos proveedores

- **Sección 5 (protección de API key):** aplica el mismo patrón para ambas — `OPENAI_API_KEY` y `NVIDIA_API_KEY` como variables de entorno secretas en el backend, ninguna llega nunca al frontend.
- **Sección 6 (control de costos):** agrega monitoreo del panel de créditos de NVIDIA (`build.nvidia.com`, sección de uso) igual que revisas el dashboard de OpenAI, aunque el costo directo sea $0 — quieres saber cuándo te quedas sin créditos para no sorprenderte con un error a mitad de sesión.
- **Sección 9 (plan de fases):** implementar el selector de proveedor y la capa `VoiceCoachProvider` encaja mejor en la **Fase 2** (pulido de experiencia), después de validar el MVP con un solo proveedor (recomendado: empezar con OpenAI Realtime en la Fase 1, para no mezclar la complejidad de dos integraciones desde el día uno).

---

**Nota final sobre precios:** las cifras de esta especificación (tarifas de `gpt-realtime-mini`, `gpt-4o-mini-transcribe`, `gpt-5.4-mini`, `gpt-4o-mini-tts`, y las condiciones del free tier de NVIDIA NIM) están verificadas contra fuentes públicas a fecha de julio 2026, pero ambos catálogos ajustan precios y condiciones con cierta frecuencia — el de NVIDIA NIM en particular, al estar en fase *preview*, con menor previsibilidad que el de OpenAI. Antes de construir, confirma los números vigentes en `platform.openai.com/docs/pricing` y en `build.nvidia.com`.
