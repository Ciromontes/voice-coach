import { config, COACH_SYSTEM_PROMPT } from '@/lib/config';
import type { CascadeProvider, ChatMessage } from './types';

/**
 * Modo cascada con modelos OpenAI: gpt-4o-mini-transcribe -> gpt-5.4-mini -> gpt-4o-mini-tts.
 * Ver docs/arquitectura.md sección 1.2.
 */
export const openaiCascadeProvider: CascadeProvider = {
  async transcribe(audio: ArrayBuffer, mimeType: string): Promise<string> {
    const form = new FormData();
    form.append('file', new Blob([audio], { type: mimeType }), 'audio.webm');
    form.append('model', config.openai.transcribeModel);

    const response = await fetch(`${config.openai.baseUrl}/audio/transcriptions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.openai.apiKey()}` },
      body: form,
    });

    if (!response.ok) {
      throw new Error(`OpenAI transcribe failed (${response.status}): ${await response.text()}`);
    }

    const data = await response.json();
    return data.text as string;
  },

  async respond(messages: ChatMessage[], instructions = COACH_SYSTEM_PROMPT): Promise<string> {
    const response = await fetch(`${config.openai.baseUrl}/responses`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.openai.apiKey()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: config.openai.chatModel,
        input: [{ role: 'system', content: instructions }, ...messages],
      }),
    });

    if (!response.ok) {
      throw new Error(`OpenAI respond failed (${response.status}): ${await response.text()}`);
    }

    const data = await response.json();
    // TODO: confirmar el path exacto del texto de salida contra la forma vigente
    // de la Responses API (puede variar entre output_text plano y bloques de contenido).
    return data.output_text ?? data.output?.[0]?.content?.[0]?.text ?? '';
  },

  async speak(text: string, _ttsProvider?: 'nvidia' | 'elevenlabs' | 'gemini'): Promise<ArrayBuffer> {
    // OpenAI cascade siempre usa su propio TTS (ignoramos ttsProvider)
    const response = await fetch(`${config.openai.baseUrl}/audio/speech`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.openai.apiKey()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: config.openai.ttsModel,
        input: text,
        voice: 'alloy', // TODO: elegir voz definitiva; catálogo completo en la doc de TTS
        response_format: 'mp3',
      }),
    });

    if (!response.ok) {
      throw new Error(`OpenAI speak failed (${response.status}): ${await response.text()}`);
    }

    return response.arrayBuffer();
  },
};
