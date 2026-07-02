#!/usr/bin/env node

/**
 * Script de prueba del backend (sin necesidad de frontend)
 *
 * Uso:
 *   1. Asegúrate de que el servidor está corriendo: npm run dev
 *   2. Ejecuta: node test-backend.js
 *
 * Este script prueba:
 *   - Obtener token de sesión
 *   - Enviar texto para que el coach responda (sin audio)
 *   - Verificar que NVIDIA NIM responde correctamente
 */

const APP_PASSWORD = process.env.APP_PASSWORD || 'cambia-esto';
const BASE_URL = 'http://localhost:3000';

async function testBackend() {
  console.log('🧪 Probando backend del Voice Coach\n');

  // Paso 1: Obtener token de sesión
  console.log('1️⃣  Obteniendo token de sesión...');
  const sessionRes = await fetch(`${BASE_URL}/api/session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      password: APP_PASSWORD,
      provider: 'nvidia-cascade',
    }),
  });

  if (!sessionRes.ok) {
    console.error('❌ Error al obtener sesión:', await sessionRes.text());
    process.exit(1);
  }

  const { sessionToken } = await sessionRes.json();
  console.log('✅ Token obtenido:', sessionToken.substring(0, 20) + '...\n');

  // Paso 2: Probar el paso "respond" (razonamiento con NVIDIA)
  console.log('2️⃣  Enviando mensaje al coach...');
  const respondRes = await fetch(`${BASE_URL}/api/cascade`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      sessionToken,
      step: 'respond',
      messages: [
        { role: 'user', content: 'Hola, quiero practicar mi inglés. ¿Cómo estás?' },
      ],
    }),
  });

  if (!respondRes.ok) {
    console.error('❌ Error en respond:', await respondRes.text());
    process.exit(1);
  }

  const { text } = await respondRes.json();
  console.log('✅ Respuesta del coach:\n');
  console.log(`   "${text}"\n`);

  // Paso 3: Verificar que el texto no está vacío
  if (!text || text.trim().length === 0) {
    console.error('❌ La respuesta está vacía');
    process.exit(1);
  }

  console.log('🎉 Backend funcionando correctamente!\n');
  console.log('Nota: Este script solo prueba el paso de "razonamiento" (NVIDIA NIM).');
  console.log('Los pasos de transcripción (AssemblyAI) y TTS (ElevenLabs) se probarán');
  console.log('en la iteración 3 cuando el flujo completo esté implementado.\n');
}

testBackend().catch((err) => {
  console.error('❌ Error inesperado:', err.message);
  process.exit(1);
});
