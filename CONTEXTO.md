# Voice Coach · 20 de diciembre de 2026

Repositorio https://github.com/Ciromontes/voice-coach · Producción https://voice-coach-roan.vercel.app/

## Punto de partida

La rama main revisada estaba en d5bda3e0c89bd442a685568665b80c7ede23add0. El 18 de diciembre se ajustaron la presentación bilingüe (f45e971), la ayuda (219d5e6), el espacio de conversación, la voz visible y el editor inicial (671f67d). El 19 se añadió el repaso local de prácticas y audios (d5bda3e). Las prácticas dependen del navegador y el origen. No borrar datos del sitio. El respaldo Git cubre código e historial, excluye prácticas, variables de Vercel y chats.

## Incidencia y decisión

La versión anterior pedía una entrada al iniciar y reutilizaba el mismo flujo aun si se interrumpía. Esta propuesta abre un flujo por turno bajo acción explícita, distingue permisos, dispositivo ausente y ocupado, descarta la toma interrumpida y conserva el borrador. No activa escucha continua. No modifica proveedores, almacenamiento ni autenticación.

## Verificación y pendiente

Compilación, tipos y 9 pruebas de práctica correctos. En Chromium con audio sintético y API simulada se verificaron permiso denegado, cancelación con permiso pendiente, corte, reintento, entrega de audio y cierre. En la rama fix/microfono-reconexion se verificó también el historial tras recargar con ambas voces, solo la del coach y el guardado desactivado. El repaso no hizo llamadas nuevas a la API. Falta probar con hardware y transcripción reales. Verificar con dos turnos, un cambio de entrada, recuperación del borrador y repaso del historial. Si hay audio pero no texto, revisar la respuesta de /api/cascade en el paso transcribe sin registrar credenciales ni grabaciones. No fusionar hasta validar la vista previa.

## Para retomar

Al iniciar, leer este documento, consultar git status y git log -5, y verificar qué versión está en Vercel. Al cerrar, registrar fecha, commit de referencia, decisiones, pruebas, estado de publicación y siguiente paso. Mantener secretos y conversaciones personales fuera del repositorio público.

## 27 de diciembre de 2026 · Conversación y repaso

Base de producción d5bda3e, conservada en backup/2026-12-27-antes-coach. La rama feat/coach-reflexion incluye el micrófono por turno de 661d827. La práctica bíblica sigue el principio de la lectura y la respuesta del alumno con preguntas de punto de vista. Las conversaciones seculares se mantienen disponibles. Las pautas se adaptaron de [Hacer preguntas](https://www.jw.org/es/biblioteca/folletos/lectores-y-maestros/3-hacer-preguntas/) y [Cómo tener un noviazgo de éxito](https://www.jw.org/es/biblioteca/revistas/atalaya-estudio-mayo-2024/C%C3%B3mo-tener-un-noviazgo-de-%C3%A9xito/). La aplicación no consulta jw.org en vivo.

Las ayudas reciben contexto y admiten un inicio de frase si no se obtiene una respuesta completa. El repaso relaciona las preguntas reales con las respuestas del estudiante, excluye el texto pegado y ofrece una revisión local parcial ante fallos. En Mis prácticas se puede solicitar una revisión faltante sin enviar grabaciones. El repaso normal sigue siendo local. No hay migración de IndexedDB.

Verificaciones previas a producción: compilación, 13 pruebas, controles de JSON y vigencia del token. Prueba con Chromium, entrada simulada y API simulada para validar el reintento, guardado y reproducción después de recargar. Comprobar la respuesta del modelo en vivo en la siguiente práctica y verificar el estado de Vercel en GitHub. Para revertir, recuperar el árbol del respaldo en un nuevo commit sin reescribir el historial.

## Diálogo natural · versión posterior a f76cf2f

Respaldo de producción en backup/antes-dialogo-f76cf2f. La rama feat/dialogo-natural actualiza el diálogo sin cambiar de proveedor de voz ni de almacenamiento. El servidor conserva el historial, detecta peticiones de aclaración y respuestas repetidas y evita encadenar preguntas. El análisis de repeticiones toma como referencia las últimas cinco intervenciones del coach desde la lectura más reciente. Si el modelo insiste en preguntar, conserva el comentario útil o pide una reformulación una vez. Los ejemplos de conversación deben ser hipotéticos y ajustarse al tema.

Al grabar con sugerencias activas, la app usa el nivel de audio en el navegador para mostrar una pista visual tras 5,5 segundos de silencio. La pista se oculta al volver la señal. No transcribe en vivo ni activa el envío automático. El resumen debe conservar el significado de las palabras del alumno.

Compilación, 19 pruebas y comprobaciones de JSON y token correctas. Chromium con audio y proveedores simulados verificó la pista, el modo sin sugerencias, el envío, el guardado y el repaso. Falta observar en uso real la calidad del modelo y la sensibilidad a ruido de fondo.

## 1 de enero de 2027 · Práctica por nivel y cierre del último turno

Respaldo en backup/antes-niveles-1bb7a3c. La rama feat/practica-por-nivel limita cada intervención a 12, 20, 30, 36 o 42 palabras según el nivel A1, A2, B1, B2 o C1. Auto parte de A1 y estima la progresión por longitud de los turnos independientes. El modelo recibe la lectura más reciente sin el encabezado de fecha y las intervenciones posteriores. Las ayudas usan el nivel efectivo. La nueva revisión solicita la frase mejorada en inglés y la explicación en español.

En el editor, elegir Lectura o Mi respuesta determina si el texto es material de referencia o una intervención evaluable. La copia conserva la lectura original. El cierre automático espera al borrador, la grabación, el procesamiento y el audio en curso. Una entrega tardía se autentica de nuevo sin abrir otro turno en pantalla. Terminar sigue siendo un cierre manual inmediato. Ante un fallo de síntesis se puede cambiar de voz y reintentar el mismo turno. No se cambiaron claves, servicios, modelos de voz ni esquema de IndexedDB.

Verificación local con 25 pruebas, compilación y Chromium con reloj, audio y proveedores simulados. Se probaron tres cierres, historial y recuperación de voz. Pendiente evaluar conversaciones reales con la misma lectura en los tres niveles y confirmar disponibilidad por proveedor.

## 2027 · Calendario de lecturas bíblicas

Rama feat/lectura-diaria-2027, respaldo backup/antes-calendario-a5adcf0. La pantalla de inicio importa en el navegador la edición española de 2027 y comprueba fechas, versículos y referencias de las 365 lecturas. El archivo y las lecturas extraídas no forman parte del repositorio. El calendario se guarda en localStorage por navegador y dominio. Solo se envía al coach la lectura elegida al iniciar esa práctica. Quitar el calendario no elimina las prácticas de IndexedDB. La conversación manual sigue disponible.

Se puede practicar la misma fecha con objetivos distintos (reflexionar, aplicar, explicar) y niveles diferentes. La lectura en español se utiliza como material de estudio para hablar en inglés. El historial conserva el objetivo y la fecha de lectura. Para otras ediciones, comprobar estructura, tipografía y calendario antes de habilitarlas.

Se verificó el PDF de 130 páginas con Chromium, la persistencia, la selección de fecha y el repaso. Se comprobaron 1.095 combinaciones de día y nivel con proveedor simulado, además de la batería de 28 pruebas. Esto valida la entrada al modelo. La calidad de las respuestas requiere prácticas reales.

## 1 de enero de 2027 · Fase 1

El respaldo previo es el commit f00cdb45ce9a900176690a597d06b626f08387c0 en backup/pre-fase1-f00cdb4. El tag pre-fase1-f00cdb4 se conserva en el paquete Git entregado a Ciro.

La lectura se pega en inglés. DailyPractice y el importador siguen en el repositorio, sin acceso desde la pantalla de práctica. No se incluyó una publicación nueva. El seguimiento entre sesiones y los estudios con PDF quedan pendientes.

VoiceSession usa el protocolo paired de cascade. El módulo mentor recibe la lectura, el nivel, el tiempo y el contexto de esta sesión. El turno y su traducción llegan juntos. Se inicia la síntesis antes de pedir el ejemplo opcional, que puede regenerarse una vez. B1 admite 25 a 40 palabras y B2 de 40 a 70. El revisor acepta de cero a dos correcciones.

A los 270 segundos solo se permite la despedida. A los 300 se cierra salvo voz activa. A los 330 se detiene MediaRecorder y se procesa el último audio antes del resumen. Se respeta la preferencia de guardar la voz. Comprobar con node --import tsx --test scripts/*.test.ts, pnpm typecheck y pnpm build. Probar en dispositivo real la sensibilidad al ruido, la latencia y la pertinencia de las respuestas.
