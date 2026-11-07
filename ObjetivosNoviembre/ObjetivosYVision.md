  # Objetivos y visión — hacia dónde llevamos Voice Coach

  *(Lenguaje natural: qué queremos lograr y cómo lo vivirá la persona que practica.)*

  ## La idea en una frase

  Un maestro de idiomas **paciente, rápido y persuasivo** que cabe en el bolsillo:
  hablas con él cinco minutos al día, te contesta casi de inmediato, adapta la
  dificultad a ti, te corrige sin hacerte sentir examinado y te deja con
  palabras nuevas que sí recordarás.

  ## Lo que NO cambia

  - Es para un grupo pequeño (unas 4 personas) y privado.
  - Sesiones de 5 minutos.
  - Sin cuentas, sin guardar conversaciones en servidores, sin memoria entre sesiones.
  - Los motores de voz gratuitos que ya usamos se quedan.
  - Costo objetivo: **cercano a cero**. Cualquier mejora debe respetar eso.
  - **No se rompe lo que ya funciona** (app en uso, varios motores de voz operativos) hasta tener
    mediciones que justifiquen el cambio. *No validado* no significa *roto*.

  ## Prioridades del proyecto

  Cuando haya que elegir, este es el orden:

  1. **Reducir la latencia.**
  2. **Mejorar el coach conversacional** (niveles, brevedad, corrección natural, Texto Diario).
  3. **"Hablar con apoyo".**
  4. **Traducciones.**
  5. **Descargas y extras** (`session.zip`, palabras nuevas, vocabulario guardado).

  Una función de un número mayor no debe empeorar una de un número menor (p. ej. las traducciones no
  pueden retrasar el audio).

  ## Cómo lo verá el usuario (la experiencia ideal)

  1. **Entra** con la contraseña compartida y ve una pantalla limpia, pensada primero
    para el celular.
  2. **Elige su nivel** (A1, A2, B1, B2) y, si quiere, el tipo de práctica:
    conversación libre o *Texto Diario* (pega el texto y conversan sobre él).
    Recuerda su última elección en su propio dispositivo.
  3. **Habla** tocando el micrófono. Apenas termina, ve su propia frase escrita y
    un indicador claro de que Sophia está respondiendo.
  4. **Sophia responde en pocos segundos**, y empieza a hablar mientras termina de
    preparar el resto de la frase.
  5. **Se siente a su nivel.** Un A1 recibe preguntas cortas y concretas
    ("¿Por qué estaba triste Ezequías?") y respuestas de pocas palabras.
    Un B2 recibe conversación natural, opiniones y desafíos.
  6. **Si se equivoca, Sophia lo corrige de forma natural**: repite la frase bien dicha
    dentro de su respuesta y sigue conversando, sin interrumpir ni sermonear.
  7. **"Hablar con apoyo"** (opcional, se activa o desactiva en cualquier momento):
    debajo de cada pregunta de Sophia aparecen posibles ideas para responder, su
    traducción y vocabulario clave, para que nadie se quede callado. Ver la sección
    [Hablar con apoyo](#hablar-con-apoyo-alta-prioridad).
  8. **Todo tiene traducción**, en todos los niveles: cada intervención de Sophia, cada
    ayuda visual y cada palabra nueva. Ver [Traducción en todo](#traducción-en-todo).
  9. **Botones útiles en cada intervención de Sophia:**
    - 🌐 Mostrar/ocultar la **traducción** al idioma contrario de la conversación (al español si hablan en inglés).
    - ⬇️ **Descargar el audio** de esa respuesta.
    - 🆕 **"Enséñame 3 palabras nuevas"**: tres palabras tomadas de la conversación o del
      texto, cada una con su significado y un ejemplo de uso.
  10. **Al cerrar** recibe un resumen sencillo: qué hizo bien, qué practicar, tres
      palabras nuevas y un cierre alentador. Puede **descargar la sesión completa**
      en un `session.zip` (ver [Descarga al finalizar](#descarga-al-finalizar-la-sesión))
      o copiarla. Si no la guarda, desaparece.

  ## Hablar con apoyo (alta prioridad)

  Uno de los problemas más comunes en A1 y A2: la persona **entiende la pregunta pero no
  encuentra rápido las palabras para responder**. Voice Coach no debe convertirse en un
  examen oral; debe **ayudar a hablar más**.

  Por eso existe un modo opcional, **"Hablar con apoyo"**, que el usuario puede
  activar o desactivar en cualquier momento de la conversación. Cuando está activo,
  Sophia muestra ayudas visuales debajo de cada pregunta.

  **Ejemplo**

  > **Sophia:** Why was Hezekiah sad?
  >
  > **Posibles respuestas**
  > - He was very sick.
  > - He thought he would die.
  > - He was afraid.
  >
  > **Traducción**
  > - Estaba muy enfermo.
  > - Pensó que iba a morir.
  > - Tenía miedo.
  >
  > **Vocabulario**
  > - sick = enfermo
  > - afraid = asustado
  > - prayer = oración

  La ayuda es **inspiración, nunca una respuesta obligatoria**. El usuario puede
  ignorarla, usar una frase sugerida, combinar varias ideas o inventar una respuesta
  totalmente distinta.

  ### Cómo se adapta a cada nivel

  | Nivel | Respuestas sugeridas | Traducción | Vocabulario |
  |---|---|---|---|
  | **A1** | 2 o 3 frases completas y cortas | **Visible por defecto** | Palabras clave explicadas |
  | **A2** | Ideas más abiertas (comienzos de frase) | Opcional (un toque) | Más vocabulario útil |
  | **B1** | Solo pistas; **no** respuestas completas | Opcional | Pistas + preguntas complementarias |
  | **B2** | **Ninguna por defecto** | Opcional | Solo conceptos clave o vocabulario avanzado |

  Con el modo activado, la traducción siempre está disponible en cualquier nivel;
  lo que cambia es si aparece abierta o plegada.

  ### Principios pedagógicos

  Las ayudas **no** deben:
  - resolver toda la conversación,
  - reemplazar el esfuerzo del estudiante,
  - generar párrafos para copiar.

  Las ayudas **sí** deben:
  - reducir la ansiedad,
  - desbloquear la conversación,
  - aumentar el tiempo que el estudiante habla,
  - facilitar vocabulario nuevo,
  - mejorar la comprensión de la pregunta.

  ### Impacto esperado

  ```
  Antes:   escucha la pregunta → se bloquea → piensa en español → se queda callado
  Después: escucha la pregunta → ve ejemplos → construye su propia respuesta → habla más tiempo
  ```

  ### Prioridad: alta

  - Ayuda directamente a los usuarios A1 y A2.
  - Aumenta la cantidad de habla y reduce la frustración.
  - Distingue a Voice Coach de un simple chatbot de voz.
  - Mantiene el objetivo: practicar conversación real.
  - **Costo bajo, con una salvedad honesta sobre la rapidez.** Las ayudas las genera el mismo
    modelo gratuito, pero **sin streaming sí pueden añadir algo de espera** al audio. El objetivo
    es que ese aumento sea mínimo (**≤ 1 s**, medido) y se compara entre varias formas de
    generarlas (una respuesta con secciones, dos llamadas en paralelo, o pedirlas bajo demanda
    mientras suena el audio). Que no añadan **nada** de espera solo será posible si más adelante
    se adopta streaming (opcional).

  ## Traducción en todo

  Regla general: **todo lo que Sophia muestra tiene su traducción al idioma contrario al de la
  conversación** (conversación en inglés → traducción al español; conversación en español → traducción al
  inglés), en todos los niveles (A1, A2, B1, B2):

  - lo que Sophia dice en cada turno,
  - las respuestas sugeridas y las pistas de "Hablar con apoyo",
  - el vocabulario (significado y ejemplo de uso),
  - las 3 palabras nuevas,
  - el resumen final y los comentarios del coach,
  - la transcripción descargable.

  Qué cambia por nivel es solo **si la traducción aparece abierta o plegada**
  (A1: abierta; A2 a B2: un toque para verla; el usuario puede cambiar el valor
  por defecto). Las traducciones se muestran en pantalla y **no se leen en voz alta**;
  el audio de Sophia es solo en el idioma de la conversación (sin mezclar idiomas en una misma frase hablada).

  > **Idiomas (decidido, ajustado 2026-11-07):**
  >
  > - **Idiomas soportados hoy:** inglés y español. **Por defecto: inglés** (idioma principal de aprendizaje).
  > - **El idioma de la conversación puede cambiar según la preferencia explícita del usuario**, incluso a
  >   mitad de sesión y en cualquier sentido ("Hablemos en español", "Háblame en inglés", "Explícamelo en
  >   español"). Sophia **se adapta de forma natural**: no hay un "modo inglés" y un "modo español" que el
  >   usuario tenga que activar y que lo encierre.
  > - **El nivel (A1–B2) regula la complejidad** (largo, vocabulario, tipo de pregunta) **en
  >   cualquiera de los dos idiomas**.
  > - El audio de un turno va en **un solo idioma** (el de la conversación en ese momento): no
  >   se mezclan idiomas dentro de una misma frase hablada.
  > - **Regla de traducción: siempre al idioma contrario de la conversación.** Inglés → español;
  >   español → inglés. Se aplica igual a ayudas, vocabulario, palabras nuevas y resumen (en pantalla, no
  >   se leen). Con la conversación en inglés las ayudas van en inglés (*qué decir*) y debajo su traducción
  >   al español (*qué significa*). Detalle por cerrar en 1A/1B: cómo se detecta el cambio de idioma
  >   (petición hablada, selector, o ambos).

  ## Descarga al finalizar la sesión

  Al terminar, el usuario puede descargar:

  - Transcripción completa.
  - Traducción (opcional).
  - Audios generados por Sophia.
  - Resumen de vocabulario.
  - Las 3 palabras nuevas aprendidas.
  - Comentarios finales del coach.

  Formato preferido: **`session.zip`**

  ```
  session.zip
  ├── audio/
  │   ├── response-01.mp3
  │   ├── response-02.mp3
  │   └── ...
  ├── session.md      ← transcripción (con traducción opcional)
  ├── vocabulary.md   ← vocabulario de la sesión
  └── summary.md      ← resumen + 3 palabras nuevas + comentarios del coach
  ```

  La descarga se **genera en el navegador** y **no requiere almacenamiento permanente en el
  servidor**. Los audios viven en memoria del navegador solo durante la sesión; si el usuario
  no descarga, todo desaparece (coherente con "sin persistencia").

  ## Cómo será Sophia como maestra

  - **Breve.** Una idea y **una sola pregunta** por turno. Nunca párrafos.
  - **Adaptada.** El nivel decide largo de frase, vocabulario, ritmo y cuánta ayuda en
    español se muestra en pantalla (más en A1, casi nada en B2). El audio va en el idioma de la conversación (inglés por defecto).
  - **Corrige sin examinar.** Corrección implícita ("Yes, Jehovah **listens to** your
    prayer. Why is that encouraging?") y, solo cuando conviene, una explicación corta.
  - **Persuasiva y cálida.** Reconoce el esfuerzo concreto ("buena forma de usar
    *because*"), pide que el estudiante *se anime a decir un poco más* y mantiene el
    ritmo de la conversación con preguntas que invitan a reflexionar.
  - **Desbloquea, no resuelve.** Con "Hablar con apoyo" ofrece ideas y vocabulario para que
    el estudiante construya *su propia* respuesta; nunca escribe la respuesta por él.
  - **Honesta.** No evalúa pronunciación acústica porque solo "lee" texto transcrito;
    lo dice con claridad si se le pregunta.
  - **Con propósito.** El Texto Diario es un perfil especial: preguntas sobre el
    contenido, aplicación personal y vocabulario del propio texto.

  ## Rapidez: qué significa "más rápida"

  Hoy la espera se siente larga porque cada paso espera al anterior y las respuestas
  son largas. La meta es:

  | | Hoy (percepción) | Meta |
  |---|---|---|
  | Desde que dejas de hablar hasta oír a Sophia | largo (a medir) | **≈ 3–4 s** en A1/A2, **≈ 4–5 s** en B1/B2 |
  | Respuesta del coach | variable, a veces larga | A1 ≈ 10–15 palabras · A2 ≈ 15–25 · B1 ≈ 25–35 · B2 ≈ 35–50 |

  Cómo: primero **estabilizar** la app (que no se solapen turnos ni se agote la voz), luego
  **medir**, y después respuestas más cortas, un transcriptor más ágil de una sola petición y,
  solo si hace falta, *streaming*. **Sin bajar la calidad pedagógica**: cambiamos una pieza a
  la vez y comparamos con las mismas frases de prueba.

  > Las metas de tiempo son **objetivos**, no promesas: la línea base real todavía no está medida.

  ## Aspecto y sensaciones (diseño)

  - Mobile-first, oscuro por defecto, pocos elementos, botón de micrófono grande.
  - Estados inconfundibles: *escuchando → transcribiendo → Sophia piensa → Sophia habla*.
  - Subtítulos legibles; traducción discreta (se muestra/oculta).
  - Un pequeño sistema de diseño (colores, tipografía, espacios) para que todo
    se vea coherente y fácil de cambiar.
  - Cómo lo diseñamos: ver la sección *Diseño* en [PasosObjetivo.md](./PasosObjetivo.md).

  ## Ideas recibidas y cómo las evaluamos

  | Idea | Veredicto | Por qué |
  |---|---|---|
  | Niveles A1–B2 inyectados en el prompt | ✅ Primera prioridad | Costo cero, sin BD, gran impacto |
  | Corrección implícita | ✅ Sí | Enseña sin sensación de examen |
  | Perfil "Texto Diario" | ✅ Sí | Ya existe el pegado de texto; solo se le da prompt propio |
  | Respuestas cortas | ✅ Sí, y además baja la latencia | Menos tokens y menos audio |
  | Feedback final con nivel y palabras nuevas | ✅ Sí | Encaja con la filosofía actual |
  | **"Hablar con apoyo"** (ideas, traducción y vocabulario bajo cada pregunta) | ✅ **Alta prioridad** | Desbloquea a A1/A2 y multiplica el habla con casi cero costo de IA, porque sale en la misma respuesta. Más valioso que cambiar de modelo varias veces |
  | Traducción de absolutamente todo, en todos los niveles | ✅ Sí | Reduce ansiedad; se incluye en la misma respuesta del modelo |
  | Descarga `session.zip` (audios + transcripción + vocabulario + resumen) | ✅ Sí | Se genera en el navegador; sin almacenamiento en servidor |
  | "Ignorar Gemini" | ⚠️ Matizado | Un modelo rápido por *streaming* sí ayuda a la latencia. Se **prueba en un benchmark**, no se asume |
  | Memoria persistente, base de datos, gamificación | ❌ No | Contradicen decisiones tomadas y añaden costo/complejidad |
  | Historial de vocabulario | 🟡 Opcional | Solo en el dispositivo del usuario (`localStorage`), sin servidor |
  | Voz-a-voz (OpenAI Realtime / Gemini Live) | 🟡 Futuro | Mejor fluidez pero cuesta/otro stack; después de agotar la cascada |
  | Pronunciación real | 🟡 Futuro | Requiere análisis de audio; hoy solo hay texto |

  ## Sobre Gemini y la suscripción Google AI Pro

  - La suscripción **Google AI Pro** (app Gemini, Flow, etc.) y la **API de Gemini**
    (clave de AI Studio) son productos con cuotas **separadas**. La clave de AI Studio
    tiene su propio nivel gratuito, con límites por minuto/día que hay que **consultar
    en la consola** antes de depender de ellos.
  - En los niveles gratuitos de la API, los datos enviados pueden usarse por Google para
    mejorar sus productos (verificar términos vigentes). Para práctica de idiomas entre
    amigos es aceptable, pero es una decisión consciente que anotamos.
  - Uso previsto: **un candidato más** (LLM rápido; posible transcripción por audio), evaluado con
    un benchmark en scripts. Si gana con claridad, se adopta cambiando la configuración; no se
    construye una capa de proveedores intercambiables hasta que haga falta de verdad.

  ## Qué significa "terminado"

  - [ ] Cualquiera de los 4 usuarios elige su nivel y la conversación se siente a su medida.
  - [ ] Tiempo hasta el primer audio dentro de la meta en al menos 8 de cada 10 turnos.
  - [ ] Traducción de todo (turnos, ayudas, vocabulario, resumen), descarga de audio y "3 palabras nuevas" funcionando.
  - [ ] "Hablar con apoyo" activable en cualquier momento, con el comportamiento correcto en cada nivel
        y sin añadir latencia perceptible al audio de Sophia.
  - [ ] `session.zip` descargable con audios, `session.md`, `vocabulary.md` y `summary.md`.
  - [ ] Interfaz agradable en celular, sin errores visibles.
  - [ ] Si falla o se agota el **motor de voz**, la sesión continúa con otro (respaldo solo para voz;
        para ASR y modelo, un error se muestra con un mensaje claro y reintento).
  - [ ] Nunca se solapan dos turnos: el micrófono se bloquea hasta que Sophia termina de hablar.
  - [ ] Ninguna clave ni contraseña queda en archivos que puedan subirse a Git.
  - [ ] Costo mensual sigue en ~$0.
