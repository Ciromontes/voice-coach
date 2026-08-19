/**
 * Script de diagnóstico para NVIDIA NIM
 *
 * Uso: pnpm tsx scripts/test-nvidia.ts
 */

const NVIDIA_API_KEY = process.env.NVIDIA_API_KEY;
const BASE_URL = 'https://integrate.api.nvidia.com/v1';

if (!NVIDIA_API_KEY) {
  console.error('❌ Falta NVIDIA_API_KEY en .env.local');
  process.exit(1);
}

async function testNvidiaChat() {
  console.log('\n🔍 Probando NVIDIA NIM Chat...\n');

  // Lista de modelos para probar
  const modelsToTry = [
    'deepseek-ai/deepseek-v4-flash',
    'nvidia/deepseek-v4-flash',
    'meta/llama-3.3-70b-instruct',
    'meta/llama-4-nemotron-4-340b-instruct',
  ];

  for (const model of modelsToTry) {
    console.log(`📡 Probando modelo: ${model}`);

    try {
      const response = await fetch(`${BASE_URL}/chat/completions`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${NVIDIA_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model,
          messages: [{ role: 'user', content: 'Say "OK" if you can hear me.' }],
          max_tokens: 10,
        }),
      });

      if (response.ok) {
        const data = await response.json();
        const content = data.choices?.[0]?.message?.content || '(sin contenido)';
        console.log(`✅ ${model}: FUNCIONA`);
        console.log(`   Respuesta: ${content}\n`);
        return model; // Retornar el primer modelo que funcione
      } else {
        const errorText = await response.text();
        console.log(`❌ ${model}: Error ${response.status}`);
        console.log(`   ${errorText}\n`);
      }
    } catch (error) {
      console.log(`❌ ${model}: Exception`);
      console.log(`   ${error}\n`);
    }
  }

  console.log('❌ Ningún modelo funcionó. Verifica tu API key de NVIDIA.\n');
  return null;
}

async function listAvailableModels() {
  console.log('\n🔍 Listando modelos disponibles en NVIDIA NIM...\n');

  try {
    const response = await fetch(`${BASE_URL}/models`, {
      headers: {
        'Authorization': `Bearer ${NVIDIA_API_KEY}`,
      },
    });

    if (response.ok) {
      const data = await response.json();
      console.log('✅ Modelos disponibles:');

      if (data.data && Array.isArray(data.data)) {
        const chatModels = data.data.filter((m: any) =>
          m.id.includes('llama') || m.id.includes('deepseek') || m.id.includes('nemotron')
        );

        chatModels.forEach((m: any) => {
          console.log(`   - ${m.id}`);
        });
        console.log();
      } else {
        console.log(JSON.stringify(data, null, 2));
      }
    } else {
      const errorText = await response.text();
      console.log(`❌ Error ${response.status}: ${errorText}\n`);
    }
  } catch (error) {
    console.log(`❌ Exception: ${error}\n`);
  }
}

async function main() {
  console.log('🚀 Diagnóstico de NVIDIA NIM\n');
  console.log(`API Key: ${NVIDIA_API_KEY?.substring(0, 15)}...`);
  console.log(`Base URL: ${BASE_URL}\n`);

  // Primero intentar listar modelos disponibles
  await listAvailableModels();

  // Luego probar cada modelo
  const workingModel = await testNvidiaChat();

  if (workingModel) {
    console.log(`\n✅ Modelo recomendado: ${workingModel}`);
    console.log(`\nActualiza tu .env.local:`);
    console.log(`NVIDIA_CHAT_MODEL=${workingModel}`);
  }
}

main().catch(console.error);
