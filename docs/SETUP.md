# Guía de Setup — Voice Coach MVP

## 1. Obtener API Keys (gratis, sin tarjeta de crédito)

### NVIDIA NIM (razonamiento con DeepSeek V4)
1. Ve a https://build.nvidia.com
2. Sign up con email
3. Ve a "Get API Key" en el dashboard
4. Copia la key (formato: `nvapi-...`)

**Uso gratuito:**
- Créditos iniciales generosos
- Rate limits del free tier
- Preview mode (puede cambiar sin aviso)

---

### AssemblyAI (transcripción de voz)
1. Ve a https://www.assemblyai.com/dashboard/signup
2. Sign up con email (sin tarjeta)
3. Copia la API key del dashboard

**Uso gratuito:**
- ~5 horas de audio/mes
- Incluye español e inglés
- Detección automática de idioma

---

### ElevenLabs (síntesis de voz)
1. Ve a https://elevenlabs.io/sign-up
2. Sign up con email (sin tarjeta)
3. Ve al perfil → "API Key"
4. Copia la key

**Uso gratuito:**
- 10,000 caracteres/mes (~20-30 min de audio)
- Voces multilingual (español + inglés)
- Calidad profesional

**Cambiar voz (opcional):**
1. Ve a https://elevenlabs.io/voice-library
2. Explora voces multilingües
3. Copia el Voice ID de la que te guste
4. Agrégalo a `.env.local` como `ELEVENLABS_VOICE_ID=...`

---

## 2. Configurar el proyecto

### Clonar e instalar dependencias

```bash
cd D:\CopiaF\ReposDE-IA\voice-coach
npm install
```

### Crear archivo `.env.local`

Copia `.env.example` a `.env.local`:

```bash
cp .env.example .env.local
```

Edita `.env.local` y rellena:

```env
# Stack híbrido gratuito (necesarios)
NVIDIA_API_KEY=nvapi-TU_KEY_AQUI
ASSEMBLYAI_API_KEY=TU_KEY_AQUI
ELEVENLABS_API_KEY=TU_KEY_AQUI

# Auth y sesión
APP_PASSWORD=elige-una-password-fuerte
SESSION_SECRET=genera-con-openssl-rand-hex-32
SESSION_MAX_MINUTES=5

# Opcional: cambiar voz de ElevenLabs
# ELEVENLABS_VOICE_ID=otro_voice_id
```

**Generar SESSION_SECRET:**

```bash
openssl rand -hex 32
```

Si no tienes openssl, puedes generar uno en: https://www.random.org/strings/ (64 caracteres hexadecimales)

---

## 3. Verificar que funciona el backend

```bash
npm run dev
```

Abre http://localhost:3000 — deberías ver la pantalla de password.

**Prueba rápida del backend:**

```bash
curl -X POST http://localhost:3000/api/session \
  -H "Content-Type: application/json" \
  -d '{"password":"TU_APP_PASSWORD","provider":"nvidia-cascade"}'
```

Deberías recibir un JSON con `sessionToken` si todo está bien configurado.

---

## 4. Estado actual (después de Iteración 1)

✅ **Backend funcional:**
- Endpoints `/api/session` y `/api/cascade` listos
- Provider `nvidia-cascade` con las 3 APIs integradas
- Auth con password compartida

❌ **Frontend pendiente:**
- Captura de audio del navegador (Iteración 2)
- Flujo completo de conversación (Iteración 3)
- Pulido de UX (Iteración 4)

**Puedes probar el backend manualmente** enviando audio pregrabado a `/api/cascade`, pero la UI de captura de voz aún no está implementada.

---

## 5. Límites de uso (free tier)

| Servicio | Límite mensual | Qué pasa al llegar al límite |
|---|---|---|
| AssemblyAI | ~5 horas de audio | HTTP 429, necesitas upgrade o esperar al siguiente mes |
| ElevenLabs | 10,000 caracteres | HTTP 403, necesitas upgrade o esperar |
| NVIDIA NIM | Créditos variables | HTTP 429, puede renovarse diariamente o agotar créditos |

**Tip:** Para sesiones de práctica de 5 minutos con turnos cortos, estimas ~200-300 caracteres de TTS por sesión. Con 10k chars/mes de ElevenLabs = ~30-50 sesiones/mes.

---

## 6. Troubleshooting

### Error: "Falta la variable de entorno X"
- Revisa que `.env.local` existe y tiene todas las keys necesarias
- Reinicia el servidor de Next.js (`npm run dev`)

### Error: AssemblyAI "Authentication failed"
- Verifica que la key es correcta (cópiala de nuevo del dashboard)
- La key NO lleva prefijo "Bearer", solo el valor directo

### Error: ElevenLabs "Invalid API key"
- Verifica que la key es correcta
- Asegúrate de que tu cuenta está activa (revisa el email de confirmación)

### Error: NVIDIA NIM "Rate limit exceeded"
- Estás en el free tier, hay límites por minuto
- Espera unos segundos e intenta de nuevo
- Si persiste, verifica tu cuota en https://build.nvidia.com

### El audio no se transcribe (timeout de AssemblyAI)
- AssemblyAI puede tardar 2-5 segundos en transcribir
- El código hace polling automático cada 1 segundo
- Si el audio es muy largo (>1 minuto), puede tardar más

---

## 7. Próximos pasos

Ver `iteraciones.md` para el plan completo.

**Siguiente:** Iteración 2 — Captura de audio del navegador
