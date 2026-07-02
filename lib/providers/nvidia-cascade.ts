import { config, COACH_SYSTEM_PROMPT } from '@/lib/config';
import type { CascadeProvider, ChatMessage } from './types';

/**
 * Stack híbrido gratuito:
 * - AssemblyAI para ASR (transcripción)
 * - NVIDIA NIM (DeepSeek V4 Flash) para razonamiento
 * - ElevenLabs para TTS (síntesis de voz)
 *
 * Este proveedor usa NVIDIA solo para el paso de razonamiento (chat/completions),
 * que SÍ está confirmado como compatible con formato OpenAI. ASR y TTS usan
 * servicios dedicados con APIs REST simples.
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
        language_code: 'es',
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
    let transcript;
    while (true) {
      const pollResponse = await fetch(`https://api.assemblyai.com/v2/transcript/${id}`, {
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

  async respond(messages: ChatMessage[]): Promise<string> {
    // NVIDIA NIM - DeepSeek V4 Flash (confirmado compatible con formato OpenAI)
    const response = await fetch(`${config.nvidia.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.nvidia.apiKey()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: config.nvidia.chatModel,
        messages: [{ role: 'system', content: COACH_SYSTEM_PROMPT }, ...messages],
      }),
    });

    if (!response.ok) {
      throw new Error(`NVIDIA NIM respond failed (${response.status}): ${await response.text()}`);
    }

    const data = await response.json();
    return data.choices?.[0]?.message?.content ?? '';
  },

  async speak(text: string): Promise<ArrayBuffer> {
    console.log('[nvidia-cascade] Generando TTS para texto:', {
      length: text.length,
      preview: text.substring(0, 100),
    });

    // ElevenLabs free tier tiene límite de ~2500 caracteres por request
    // Si el texto es muy largo, truncamos
    const maxLength = 2000;
    const textToSpeak = text.length > maxLength
      ? text.substring(0, maxLength) + '...'
      : text;

    if (text.length > maxLength) {
      console.warn(`[nvidia-cascade] Texto truncado de ${text.length} a ${maxLength} caracteres`);
    }

    // ElevenLabs TTS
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
      console.error('[nvidia-cascade] TTS failed:', errorText);
      throw new Error(`ElevenLabs TTS failed (${response.status}): ${errorText}`);
    }

    console.log('[nvidia-cascade] TTS exitoso, audio generado');
    return response.arrayBuffer();
  },
};
