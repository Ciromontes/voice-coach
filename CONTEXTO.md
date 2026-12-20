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
