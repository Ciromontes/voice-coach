import { config, COACH_SYSTEM_PROMPT } from '@/lib/config';
import type { CascadeProvider, ChatMessage } from './types';
import { nvidiaTTS } from './nvidia-tts';
import { detectLanguage, toBCP47 } from '@/lib/language-detector';

/**
 * Stack 100% gratuito:
 * - AssemblyAI para ASR (transcripción) - tier gratuito
 * - NVIDIA NIM (DeepSeek V4 Flash) para razonamiento - gratuito
 * - NVIDIA Magpie TTS para síntesis de voz - gratuito, sin límites
 *
 * NVIDIA se usa tanto para razonamiento (chat/completions) como para TTS.
 * Fallback a ElevenLabs solo si NVIDIA TTS falla y hay API key configurada.
 */
export const nvidiaCascadeProvider: CascadeProvider = {
  async transcribe(audio: ArrayBuffer, mimeType: string): Promise<string> {
    console.log('[nvidia-cascade] Iniciando transcripción:', {
      audioSize: audio.byteLength,
      mimeType,
    });

    if (audio.byteLength === 0) {
      throw new Error('Audio vacío recibido - no hay nada que transcribir');
    }

    // AssemblyAI: primero subir el audio, luego solicitar transcripción
    const uploadResponse = await fetch('https://api.assemblyai.com/v2/upload', {
      method: 'POST',
      headers: {
        authorization: config.assemblyai.apiKey(),
      },
      body: audio,
    });

    if (!uploadResponse.ok) {
      const errorText = await uploadResponse.text();
      console.error('[nvidia-cascade] Upload failed:', errorText);
      throw new Error(`AssemblyAI upload failed (${uploadResponse.status}): ${errorText}`);
    }

    const { upload_url } = await uploadResponse.json();
    console.log('[nvidia-cascade] Audio subido a:', upload_url);

    const transcriptResponse = await fetch('https://api.assemblyai.com/v2/transcript', {
      method: 'POST',
      headers: {
        authorization: config.assemblyai.apiKey(),
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        audio_url: upload_url,
        language_detection: true,
      }),
    });

    if (!transcriptResponse.ok) {
      const errorText = await transcriptResponse.text();
      console.error('[nvidia-cascade] Transcript request failed:', errorText);
      throw new Error(`AssemblyAI transcript request failed (${transcriptResponse.status}): ${errorText}`);
    }

    const { id } = await transcriptResponse.json();
    console.log('[nvidia-cascade] Transcript ID creado:', id);

    // Poll hasta que la transcripción esté lista (polling agresivo para baja latencia)
    const signal = AbortSignal.timeout(25000);
    let transcript;
    while (true) {
      const pollResponse = await fetch(`https://api.assemblyai.com/v2/transcript/${id}`, {
        signal,
        headers: { authorization: config.assemblyai.apiKey() },
      });

      if (!pollResponse.ok) {
        throw new Error(`AssemblyAI poll failed (${pollResponse.status}): ${await pollResponse.text()}`);
      }

      transcript = await pollResponse.json();

      if (transcript.status === 'completed') {
        console.log('[nvidia-cascade] Transcripción completada:', transcript.text);
        return transcript.text;
      } else if (transcript.status === 'error') {
        throw new Error(`AssemblyAI transcription error: ${transcript.error}`);
      }

      // Reducido de 1000ms a 250ms para menor latencia
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  },

  async respond(messages: ChatMessage[], instructions = COACH_SYSTEM_PROMPT): Promise<string> {
    // NVIDIA NIM - DeepSeek V4 Flash (confirmado compatible con formato OpenAI)
    const requestBody = {
      model: config.nvidia.chatModel,
      ...(instructions.startsWith('Return ONLY JSON.') ? { temperature: 0.15 } : {}),
      ...(config.nvidia.chatModel === 'nvidia/nemotron-3.5-lightning-30b-a3b'
        ? { chat_template_kwargs: { enable_thinking: false } }
        : {}),
      messages: [{ role: 'system', content: instructions }, ...messages],
    };

    console.log('[nvidia-cascade] Enviando request a NVIDIA NIM:', {
      endpoint: `${config.nvidia.baseUrl}/chat/completions`,
      model: config.nvidia.chatModel,
      messageCount: messages.length,
    });

    try {
      const response = await fetch(`${config.nvidia.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${config.nvidia.apiKey()}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestBody),
      });

      console.log('[nvidia-cascade] Response status:', response.status, response.statusText);

      if (!response.ok) {
        const errorText = await response.text();
        console.error('[nvidia-cascade] NVIDIA NIM respond failed:', {
          status: response.status,
          statusText: response.statusText,
          error: errorText,
          endpoint: `${config.nvidia.baseUrl}/chat/completions`,
          model: config.nvidia.chatModel,
        });
        throw new Error(`NVIDIA NIM respond failed (${response.status}): ${errorText}`);
      }

      const data = await response.json();
      const content = data.choices?.[0]?.message?.content ?? '';
      console.log('[nvidia-cascade] Respuesta recibida:', {
        contentLength: content.length,
        preview: content.substring(0, 100),
      });
      return content;
    } catch (error) {
      console.error('[nvidia-cascade] Error en respond:', error);
      throw error;
    }
  },

  async speak(text: string, ttsProvider: 'nvidia' | 'elevenlabs' | 'gemini' = 'nvidia'): Promise<ArrayBuffer> {
    console.log('[nvidia-cascade] Generando TTS:', {
      provider: ttsProvider,
      length: text.length,
      preview: text.substring(0, 100),
    });

    // Detectar idioma del texto para seleccionar la voz correcta
    const language = detectLanguage(text);
    const bcp47Language = toBCP47(language);

    console.log('[nvidia-cascade] Idioma detectado:', { detected: language, bcp47: bcp47Language });

    // Usar el proveedor TTS seleccionado por el usuario
    if (ttsProvider === 'elevenlabs') {
      console.log('[nvidia-cascade] Usuario eligió ElevenLabs, usando directamente');
      return await elevenLabsFallback(text);
    }

    if (ttsProvider === 'gemini') {
      console.log('[nvidia-cascade] Usuario eligió Gemini, pero no está implementado aún');
      throw new Error('Gemini TTS no está implementado todavía - por favor usa NVIDIA o ElevenLabs');
    }

    // Por defecto o si eligió 'nvidia': intentar NVIDIA TTS primero
    try {
      const audio = await nvidiaTTS({
        text,
        language: bcp47Language,
        // La voz se selecciona automáticamente según el idioma en nvidia-tts.ts
      });

      console.log('[nvidia-cascade] TTS exitoso con NVIDIA, audio generado:', audio.byteLength, 'bytes');
      return audio;

    } catch (error) {
      console.error('[nvidia-cascade] Error con NVIDIA TTS:', error);

      // Si NVIDIA falla Y el usuario no eligió explícitamente NVIDIA, intentar fallback
      if (process.env.ELEVENLABS_API_KEY) {
        console.warn('[nvidia-cascade] NVIDIA falló, intentando fallback a ElevenLabs...');
        return await elevenLabsFallback(text);
      }

      throw error;
    }
  },
};

/**
 * Fallback a ElevenLabs (solo si hay API key configurada)
 * Útil cuando el usuario tiene créditos disponibles
 */
async function elevenLabsFallback(text: string): Promise<ArrayBuffer> {
  const maxLength = 2000;
  const textToSpeak = text.length > maxLength
    ? text.substring(0, maxLength) + '...'
    : text;

  const response = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${config.elevenlabs.voiceId}`,
    {
      method: 'POST',
      headers: {
        'xi-api-key': config.elevenlabs.apiKey(),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        text: textToSpeak,
        model_id: 'eleven_multilingual_v2',
        voice_settings: {
          stability: 0.5,
          similarity_boost: 0.75,
        },
      }),
    }
  );

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`ElevenLabs TTS failed (${response.status}): ${errorText}`);
  }

  console.log('[nvidia-cascade] Fallback a ElevenLabs exitoso');
  return response.arrayBuffer();
}
