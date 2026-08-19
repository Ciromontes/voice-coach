import { config } from '@/lib/config';

interface NvidiaTTSOptions {
  text: string;
  language: 'en-US' | 'es-US';
  voice?: string; // Nombre completo de la voz (ej: "Magpie-Multilingual.EN-US.Aria")
  sampleRate?: number;
}

/**
 * NVIDIA Magpie TTS Multilingual
 *
 * Soporta dos modos:
 * 1. Hosted API (build.nvidia.com) - usando NVIDIA_API_KEY
 * 2. Self-hosted NIM (Docker) - URL local
 *
 * La configuración se determina por la presencia de NVIDIA_TTS_ENDPOINT.
 */
export async function nvidiaTTS(options: NvidiaTTSOptions): Promise<ArrayBuffer> {
  const {
    text,
    language,
    voice = getDefaultVoice(language),
    sampleRate = 22050,
  } = options;

  // Truncar si es muy largo (límite de NVIDIA: 2000 caracteres normalizados)
  const maxLength = 1800; // Margen de seguridad para normalización
  const textToSpeak = text.length > maxLength
    ? text.substring(0, maxLength) + '...'
    : text;

  if (text.length > maxLength) {
    console.warn(`[nvidia-tts] Texto truncado de ${text.length} a ${maxLength} caracteres`);
  }

  // Determinar si usamos hosted API o self-hosted NIM
  const endpoint = process.env.NVIDIA_TTS_ENDPOINT || null;

  if (endpoint) {
    // Self-hosted NIM (Docker)
    return await nvidiaTTSSelfHosted(endpoint, { text: textToSpeak, language, voice, sampleRate });
  } else {
    // Hosted API (build.nvidia.com)
    return await nvidiaTTSHosted({ text: textToSpeak, language, voice, sampleRate });
  }
}

/**
 * Implementación para NVIDIA hosted API (build.nvidia.com)
 * Formato: JSON (similar a OpenAI API)
 */
async function nvidiaTTSHosted(options: NvidiaTTSOptions): Promise<ArrayBuffer> {
  const { text, language, voice, sampleRate } = options;

  console.log('[nvidia-tts] Usando NVIDIA hosted API:', {
    textLength: text.length,
    language,
    voice,
    preview: text.substring(0, 50),
  });

  // Endpoint para TTS en build.nvidia.com (a confirmar la URL exacta)
  // Basado en el patrón de otros servicios NVIDIA NIM
  const baseUrl = 'https://integrate.api.nvidia.com/v1';

  try {
    const requestBody = {
      model: 'magpie-tts-multilingual',
      text: text,
      language: language,
      voice: voice,
      sample_rate: sampleRate,
      response_format: 'wav',
    };

    console.log('[nvidia-tts] Request body:', JSON.stringify(requestBody, null, 2));

    const response = await fetch(`${baseUrl}/audio/speech`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${config.nvidia.ttsApiKey()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(requestBody),
    });

    console.log('[nvidia-tts] Response status:', response.status, response.statusText);

    if (!response.ok) {
      const errorText = await response.text();
      console.error('[nvidia-tts] Hosted API failed:', {
        status: response.status,
        statusText: response.statusText,
        error: errorText,
        endpoint: `${baseUrl}/audio/speech`,
      });
      throw new Error(`NVIDIA TTS hosted failed (${response.status}): ${errorText}`);
    }

    const audioData = await response.arrayBuffer();
    console.log('[nvidia-tts] Hosted API exitoso, audio generado:', audioData.byteLength, 'bytes');
    return audioData;

  } catch (error) {
    console.error('[nvidia-tts] Error con hosted API:', error);
    throw error;
  }
}

/**
 * Implementación para NVIDIA self-hosted NIM (Docker)
 * Formato: multipart/form-data
 */
async function nvidiaTTSSelfHosted(
  endpoint: string,
  options: NvidiaTTSOptions
): Promise<ArrayBuffer> {
  const { text, language, voice, sampleRate } = options;

  console.log('[nvidia-tts] Usando NVIDIA self-hosted NIM:', {
    endpoint,
    textLength: text.length,
    language,
    voice,
  });

  // Usar endpoint de síntesis offline (devuelve WAV completo)
  const url = `${endpoint}/v1/audio/synthesize`;

  const formData = new FormData();
  formData.append('text', text);
  formData.append('language', language);
  if (voice) formData.append('voice', voice);
  if (sampleRate) formData.append('sample_rate_hz', sampleRate.toString());

  try {
    const response = await fetch(url, {
      method: 'POST',
      body: formData,
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('[nvidia-tts] Self-hosted failed:', errorText);
      throw new Error(`NVIDIA TTS self-hosted failed (${response.status}): ${errorText}`);
    }

    const audioData = await response.arrayBuffer();
    console.log('[nvidia-tts] Self-hosted exitoso, audio generado:', audioData.byteLength, 'bytes');
    return audioData;

  } catch (error) {
    console.error('[nvidia-tts] Error con self-hosted:', error);
    throw error;
  }
}

/**
 * Obtiene la voz por defecto según el idioma
 * Voces disponibles varían según el deployment
 */
function getDefaultVoice(language: 'en-US' | 'es-US'): string {
  const voices: Record<string, string> = {
    'en-US': 'Magpie-Multilingual.EN-US.Aria', // Voz femenina en inglés
    'es-US': 'Magpie-Multilingual.ES-US.Camila', // Voz femenina en español (ajustar según disponibilidad)
  };

  return voices[language] || voices['en-US'] || 'Magpie-Multilingual.EN-US.Aria';
}

/**
 * Lista las voces disponibles (útil para debugging)
 * Solo funciona con self-hosted NIM
 */
export async function listNvidiaVoices(endpoint: string): Promise<string[]> {
  try {
    const response = await fetch(`${endpoint}/v1/audio/list_voices`);
    if (!response.ok) {
      throw new Error(`Failed to list voices: ${response.status}`);
    }
    const data = await response.json();
    console.log('[nvidia-tts] Voces disponibles:', data);
    return data.voices || [];
  } catch (error) {
    console.error('[nvidia-tts] Error listando voces:', error);
    return [];
  }
}
