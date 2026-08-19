'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { AudioCapture, type RecordingState } from '@/lib/audio-capture';
import ProviderSelector from './ProviderSelector';
import TTSSelector from './TTSSelector';
import SessionTimer from './SessionTimer';
import Subtitles from './Subtitles';
import type { ProviderId, SubtitleEntry } from '@/types/session';
import type { ChatMessage } from '@/lib/providers/types';

interface Props {
  password: string;
  provider: ProviderId;
  onProviderChange: (id: ProviderId) => void;
}

type SessionState = 'idle' | 'connecting' | 'active' | 'ended';
type TTSProvider = 'nvidia' | 'elevenlabs' | 'gemini';

export default function VoiceSession({ password, provider, onProviderChange }: Props) {
  const [state, setState] = useState<SessionState>('idle');
  const [recordingState, setRecordingState] = useState<RecordingState>('idle');
  const [subtitles, setSubtitles] = useState<SubtitleEntry[]>([]);
  const [pastedText, setPastedText] = useState('');
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ttsProvider, setTtsProvider] = useState<TTSProvider>('nvidia');

  const sessionTokenRef = useRef<string | null>(null);
  const messagesRef = useRef<ChatMessage[]>([]);
  const audioCaptureRef = useRef<AudioCapture | null>(null);
  const audioElementRef = useRef<HTMLAudioElement | null>(null);

  const startSession = useCallback(async () => {
    setState('connecting');
    setError(null);
    try {
      const res = await fetch('/api/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password, provider }),
      });

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `session_failed_${res.status}`);
      }

      const session = await res.json();

      if (session.mode === 'realtime') {
        // TODO: abrir conexión WebRTC a OpenAI usando session.clientSecret,
        // registrar handlers para response.audio.delta / audio_transcript.delta,
        // conectar getUserMedia() al peer connection.
        throw new Error('Modo realtime no implementado todavía');
      } else {
        // Modo cascada: guardar token y configurar captura de audio
        sessionTokenRef.current = session.sessionToken;
        messagesRef.current = [];

        // Inicializar captura de audio
        // VAD desactivado temporalmente - grabación manual para testing
        const capture = new AudioCapture({
          autoDetectSilence: false,
          silenceThreshold: 3000, // aumentado a 3 segundos
          volumeThreshold: 15, // menos sensible
        });

        capture.onStateChange = (recState) => {
          setRecordingState(recState);
        };

        capture.onAudioReady = async (blob, mimeType) => {
          await handleAudioBlob(blob, mimeType);
        };

        await capture.start();
        audioCaptureRef.current = capture;
      }

      setStartedAt(Date.now());
      setState('active');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'unknown_error');
      setState('idle');
    }
  }, [password, provider]);

  const handleAudioBlob = async (blob: Blob, mimeType: string) => {
    if (!sessionTokenRef.current) return;

    const t0 = performance.now();
    console.log(`⏱️ [${new Date().toISOString()}] Inicio procesamiento de audio`);

    try {
      setRecordingState('processing');

      console.log('[VoiceSession] Enviando audio al backend:', {
        blobSize: blob.size,
        mimeType,
        sessionToken: sessionTokenRef.current.substring(0, 20) + '...',
      });

      // Paso 1: Transcribir
      const t1 = performance.now();
      const form = new FormData();
      form.append('sessionToken', sessionTokenRef.current);
      form.append('step', 'transcribe');
      form.append('file', blob, 'audio.webm');

      const transcribeRes = await fetch('/api/cascade', {
        method: 'POST',
        body: form,
      });

      console.log('[VoiceSession] Respuesta de transcripción:', {
        ok: transcribeRes.ok,
        status: transcribeRes.status,
      });

      if (!transcribeRes.ok) {
        const errorText = await transcribeRes.text();
        console.error('[VoiceSession] Error del servidor:', errorText);
        throw new Error(`Transcripción falló (${transcribeRes.status}): ${errorText}`);
      }

      const { text: userText } = await transcribeRes.json();
      const t2 = performance.now();
      console.log(`⏱️ Transcripción: ${((t2 - t1) / 1000).toFixed(2)}s`);
      console.log('[VoiceSession] Texto transcrito:', userText);

      // Agregar subtítulo del usuario con timestamp
      const userElapsedMs = startedAt ? Date.now() - startedAt : 0;
      setSubtitles((prev) => [
        ...prev,
        {
          id: `user-${Date.now()}`,
          speaker: 'user',
          text: userText,
          isFinal: true,
          timestamp: userElapsedMs,
        },
      ]);

      // Agregar al historial de mensajes
      messagesRef.current.push({ role: 'user', content: userText });

      // Paso 2: Obtener respuesta del coach
      const t3 = performance.now();
      console.log('[VoiceSession] Solicitando respuesta del coach...');
      const respondRes = await fetch('/api/cascade', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionToken: sessionTokenRef.current,
          step: 'respond',
          messages: messagesRef.current,
        }),
      });

      if (!respondRes.ok) {
        throw new Error(`Respuesta del coach falló (${respondRes.status})`);
      }

      const { text: coachText } = await respondRes.json();
      const t4 = performance.now();
      console.log(`⏱️ Generación respuesta (NVIDIA): ${((t4 - t3) / 1000).toFixed(2)}s`);
      console.log('[VoiceSession] Respuesta del coach:', coachText);

      // Agregar al historial de mensajes
      messagesRef.current.push({ role: 'assistant', content: coachText });

      // Paso 3: Convertir respuesta a audio
      const t5 = performance.now();
      console.log('[VoiceSession] Generando audio del coach...', { ttsProvider });
      const speakRes = await fetch('/api/cascade', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionToken: sessionTokenRef.current,
          step: 'speak',
          text: coachText,
          ttsProvider, // nvidia | elevenlabs | gemini
        }),
      });

      if (!speakRes.ok) {
        throw new Error(`TTS falló (${speakRes.status})`);
      }

      // Descargar audio completo
      const audioBlob = await speakRes.blob();
      const t6 = performance.now();
      console.log(`⏱️ Generación TTS (${ttsProvider.toUpperCase()}): ${((t6 - t5) / 1000).toFixed(2)}s`);
      console.log('[VoiceSession] Audio recibido:', audioBlob.size, 'bytes');

      // Crear URL del audio y guardar en subtitle
      const audioUrl = URL.createObjectURL(audioBlob);
      const coachElapsedMs = startedAt ? Date.now() - startedAt : 0;
      setSubtitles((prev) => [
        ...prev,
        {
          id: `coach-${Date.now()}`,
          speaker: 'coach',
          text: coachText,
          isFinal: true,
          timestamp: coachElapsedMs,
          audioUrl,
        },
      ]);

      // Reproducir audio
      if (!audioElementRef.current) {
        audioElementRef.current = new Audio();
      }
      audioElementRef.current.src = audioUrl;
      await audioElementRef.current.play();

      const t7 = performance.now();
      console.log(`⏱️ TOTAL hasta inicio reproducción: ${((t7 - t1) / 1000).toFixed(2)}s`);
      console.log(`⏱️ Latencia percibida por usuario: ${((t7 - t0) / 1000).toFixed(2)}s`);
    } catch (err) {
      console.error('[VoiceSession] Error procesando audio:', err);
      setError(err instanceof Error ? err.message : 'error_procesando_audio');
      setRecordingState('idle');
    }
  };

  const endSession = useCallback(() => {
    // Detener captura de audio
    if (audioCaptureRef.current) {
      audioCaptureRef.current.stop();
      audioCaptureRef.current = null;
    }

    // NO borramos los subtítulos - se quedan para poder copiarlos
    sessionTokenRef.current = null;
    messagesRef.current = [];
    setPastedText('');
    setStartedAt(null);
    setState('ended');
  }, [state]);

  const copyConversation = useCallback(() => {
    const text = subtitles
      .map((s) => `${s.speaker === 'user' ? 'Tú' : 'Coach'}: ${s.text}`)
      .join('\n\n');
    navigator.clipboard.writeText(text);
    alert('Conversación copiada al portapapeles');
  }, [subtitles]);

  const sendPastedText = useCallback(async () => {
    if (pastedText.trim().length === 0 || !sessionTokenRef.current) return;

    try {
      setRecordingState('processing');

      // Agregar el texto como mensaje del usuario
      const userMessage = `[Texto para analizar]: ${pastedText}`;
      messagesRef.current.push({ role: 'user', content: userMessage });

      const textElapsedMs = startedAt ? Date.now() - startedAt : 0;
      setSubtitles((prev) => [
        ...prev,
        {
          id: `user-text-${Date.now()}`,
          speaker: 'user',
          text: `[Envié texto para analizar]`,
          isFinal: true,
          timestamp: textElapsedMs,
        },
      ]);

      // Obtener respuesta del coach
      const respondRes = await fetch('/api/cascade', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionToken: sessionTokenRef.current,
          step: 'respond',
          messages: messagesRef.current,
        }),
      });

      if (!respondRes.ok) {
        throw new Error(`Respuesta del coach falló (${respondRes.status})`);
      }

      const { text: coachText } = await respondRes.json();

      messagesRef.current.push({ role: 'assistant', content: coachText });

      // Convertir respuesta a audio
      const speakRes = await fetch('/api/cascade', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionToken: sessionTokenRef.current,
          step: 'speak',
          text: coachText,
        }),
      });

      if (speakRes.ok) {
        const audioBlob = await speakRes.blob();
        const audioUrl = URL.createObjectURL(audioBlob);
        const textCoachElapsedMs = startedAt ? Date.now() - startedAt : 0;

        setSubtitles((prev) => [
          ...prev,
          {
            id: `coach-${Date.now()}`,
            speaker: 'coach',
            text: coachText,
            isFinal: true,
            timestamp: textCoachElapsedMs,
            audioUrl,
          },
        ]);

        if (!audioElementRef.current) {
          audioElementRef.current = new Audio();
        }
        audioElementRef.current.src = audioUrl;
        await audioElementRef.current.play();
      }

      setPastedText('');
      setRecordingState('idle');
    } catch (err) {
      console.error('[VoiceSession] Error enviando texto:', err);
      setError(err instanceof Error ? err.message : 'error_enviando_texto');
      setRecordingState('idle');
    }
  }, [pastedText]);

  // Cleanup al desmontar
  useEffect(() => {
    return () => {
      if (audioCaptureRef.current) {
        audioCaptureRef.current.stop();
      }
    };
  }, []);

  return (
    <div>
      {state === 'idle' && (
        <>
          <ProviderSelector value={provider} onChange={onProviderChange} />
          <TTSSelector value={ttsProvider} onChange={setTtsProvider} disabled={false} />
          <button onClick={startSession}>Iniciar sesión de práctica</button>
        </>
      )}

      {state === 'connecting' && <p>Conectando…</p>}

      {state === 'active' && startedAt !== null && (
        <div style={{ display: 'flex', flexDirection: 'column', height: '80vh', maxWidth: '800px', margin: '0 auto' }}>
          {/* Header con timer y estado */}
          <div style={{ padding: '1rem', borderBottom: '1px solid #ddd', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <SessionTimer maxMinutes={5} startedAt={startedAt} onExpire={endSession} />
            <div style={{ fontSize: '0.9rem', color: '#666' }}>
              {recordingState === 'idle' && ''}
              {recordingState === 'recording' && '🔴 Grabando...'}
              {recordingState === 'processing' && '⏳ Procesando...'}
            </div>
            <button onClick={endSession} style={{ padding: '0.4rem 0.8rem', fontSize: '0.85rem' }}>
              Terminar
            </button>
          </div>

          {/* Área de conversación (scroll) */}
          <div style={{ flex: 1, overflowY: 'auto', padding: '1rem' }}>
            <Subtitles entries={subtitles} />
          </div>

          {/* Área de texto opcional (colapsable) */}
          {pastedText.length > 0 || recordingState === 'idle' ? (
            <div style={{ padding: '0.5rem 1rem', background: '#f9f9f9', borderTop: '1px solid #ddd' }}>
              <details>
                <summary style={{ cursor: 'pointer', fontSize: '0.85rem', marginBottom: '0.5rem' }}>
                  📄 Enviar texto para analizar
                </summary>
                <textarea
                  placeholder="Pega un párrafo, artículo o tema... Sophia lo leerá y te hará preguntas."
                  value={pastedText}
                  onChange={(e) => setPastedText(e.target.value)}
                  rows={3}
                  style={{ width: '100%', padding: '0.5rem', fontSize: '0.9rem', border: '1px solid #ccc', borderRadius: '4px' }}
                  disabled={recordingState === 'processing'}
                />
                <button
                  onClick={sendPastedText}
                  disabled={pastedText.trim().length === 0 || recordingState === 'processing'}
                  style={{ marginTop: '0.5rem', padding: '0.4rem 0.8rem', fontSize: '0.85rem' }}
                >
                  📤 Enviar
                </button>
              </details>
            </div>
          ) : null}

          {/* Botón de micrófono fijo en la parte inferior */}
          <div style={{ padding: '1.5rem', textAlign: 'center', borderTop: '2px solid #ddd', background: '#fff' }}>
            {recordingState === 'idle' && (
              <button
                onClick={() => audioCaptureRef.current?.startRecording()}
                style={{
                  width: '80px',
                  height: '80px',
                  borderRadius: '50%',
                  border: '3px solid #0066cc',
                  background: '#fff',
                  cursor: 'pointer',
                  fontSize: '2.5rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  transition: 'all 0.2s',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = '#0066cc';
                  e.currentTarget.style.transform = 'scale(1.1)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = '#fff';
                  e.currentTarget.style.transform = 'scale(1)';
                }}
              >
                🎤
              </button>
            )}
            {recordingState === 'recording' && (
              <button
                onClick={() => audioCaptureRef.current?.stopRecording()}
                style={{
                  width: '80px',
                  height: '80px',
                  borderRadius: '50%',
                  border: 'none',
                  background: 'red',
                  color: 'white',
                  cursor: 'pointer',
                  fontSize: '2rem',
                  animation: 'pulse 1.5s infinite',
                }}
              >
                ⏹️
              </button>
            )}
            {recordingState === 'processing' && (
              <div style={{ fontSize: '2rem' }}>⏳</div>
            )}
            <div style={{ marginTop: '0.5rem', fontSize: '0.85rem', color: '#666' }}>
              {recordingState === 'idle' && 'Toca para hablar'}
              {recordingState === 'recording' && 'Hablando... Toca para detener'}
              {recordingState === 'processing' && 'Sophia está pensando...'}
            </div>
          </div>
        </div>
      )}

      {state === 'ended' && (
        <>
          <p>Sesión terminada.</p>

          {subtitles.length > 0 && (
            <>
              <h3>Tu conversación:</h3>
              <Subtitles entries={subtitles} />
              <button onClick={copyConversation} style={{ marginRight: '0.5rem' }}>
                📋 Copiar conversación
              </button>
            </>
          )}

          <button onClick={() => { setSubtitles([]); setState('idle'); }}>
            Nueva sesión
          </button>
        </>
      )}

      {error && <p role="alert">Error: {error}</p>}
    </div>
  );
}
