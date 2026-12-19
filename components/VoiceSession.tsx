'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { levels, type Level } from '@/lib/practice';
import { AudioCapture, type RecordingState } from '@/lib/audio-capture';
import ProviderSelector from './ProviderSelector';
import TTSSelector from './TTSSelector';
import SessionTimer from './SessionTimer';
import Subtitles from './Subtitles';
import SessionFeedback from './SessionFeedback';
import type { LanguageReview, ProviderId, SubtitleEntry, TTSEngineId } from '@/types/session';
import type { ChatMessage } from '@/lib/providers/types';

interface Props {
  password: string;
  provider: ProviderId;
  onProviderChange: (id: ProviderId) => void;
}

type SessionState = 'idle' | 'connecting' | 'active' | 'ended';
type FeedbackStatus = 'idle' | 'loading' | 'ready' | 'empty' | 'error';

export default function VoiceSession({ password, provider, onProviderChange }: Props) {
  const [suggest, setSuggest] = useState(true);
  useEffect(() => {
    try { setSuggest(localStorage.getItem('voiceCoach.suggest') !== 'off'); } catch {}
  }, []);
  const [level, setLevel] = useState<Level>('Auto');
  const levelRef = useRef(level);
  levelRef.current = level;
  const [state, setState] = useState<SessionState>('idle');
  const [recordingState, setRecordingState] = useState<RecordingState>('idle');
  const [subtitles, setSubtitles] = useState<SubtitleEntry[]>([]);
  const [pastedText, setPastedText] = useState('');
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ttsProvider, setTtsProvider] = useState<TTSEngineId>('cascade');
  const [feedbackStatus, setFeedbackStatus] = useState<FeedbackStatus>('idle');
  const [feedback, setFeedback] = useState<LanguageReview | null>(null);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  const sessionTokenRef = useRef<string | null>(null);
  const messagesRef = useRef<ChatMessage[]>([]);
  const audioCaptureRef = useRef<AudioCapture | null>(null);
  const audioElementRef = useRef<HTMLAudioElement | null>(null);
  const startedAtRef = useRef<number | null>(null);
  const ttsProviderRef = useRef<TTSEngineId>(ttsProvider);
  const passwordRef = useRef(password);
  const feedbackGenRef = useRef(0);

  ttsProviderRef.current = ttsProvider;
  passwordRef.current = password;

  const elapsedMs = () => {
    const start = startedAtRef.current;
    return start ? Date.now() - start : 0;
  };

  const synthesizeCoachAudio = useCallback(async (text: string): Promise<Blob> => {
    const token = sessionTokenRef.current;
    if (!token) {
      throw new Error('Sesión no disponible para TTS');
    }

    const engine = ttsProviderRef.current;
    if (engine === 'gemini') {
      throw new Error('Gemini TTS no está implementado todavía');
    }

    if (engine === 'cascade') {
      const speakRes = await fetch('/api/cascade', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionToken: token,
          step: 'speak',
          text,
          ttsProvider: 'elevenlabs',
        }),
      });
      if (!speakRes.ok) {
        throw new Error(`TTS falló (${speakRes.status})`);
      }
      return speakRes.blob();
    }

    const speakRes = await fetch('/api/tts-benchmark', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionToken: token,
        engine,
        text,
      }),
    });
    if (!speakRes.ok) {
      const errorText = await speakRes.text();
      throw new Error(`TTS (${engine}) falló (${speakRes.status}): ${errorText}`);
    }
    return speakRes.blob();
  }, []);

  const playCoachAudio = useCallback(async (audioBlob: Blob) => {
    const audioUrl = URL.createObjectURL(audioBlob);
    if (!audioElementRef.current) {
      audioElementRef.current = new Audio();
    }
    audioElementRef.current.src = audioUrl;
    await audioElementRef.current.play();
    return audioUrl;
  }, []);

  const requestHelp = useCallback(async (entry: SubtitleEntry) => {
    const sessionToken = sessionTokenRef.current;
    if (!sessionToken) return;
    const update = (help: SubtitleEntry['help']) => setSubtitles(previous =>
      previous.map(item => item.id === entry.id ? { ...item, help } : item));
    update({ ...entry.help, loading: true, failed: false });
    let translation = entry.help;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const response = await fetch('/api/cascade', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(45000),
          body: JSON.stringify({
            step: 'hint', sessionToken, level: levelRef.current, suggest, retry: attempt > 0,
            messages: [{ role: 'assistant', content: entry.text }],
          }),
        });
        if ([400, 401, 429].includes(response.status)) break;
        if (!response.ok) throw Error();
        const data = await response.json();
        if (!data.questionEs) throw Error();
        translation = data;
        if (!suggest || data.answers?.length) {
          update(data);
          return;
        }
        update({ ...translation, loading: true });
      } catch {
        // Retry once without blocking the next spoken turn.
      }
      if (sessionTokenRef.current !== sessionToken) break;
    }
    update({ ...translation, loading: false, failed: true });
  }, [suggest]);

  const showCoach = useCallback((text: string) => {
    const entry: SubtitleEntry = {
      id: 'coach-' + Date.now(), speaker: 'coach', text, isFinal: true, timestamp: elapsedMs(),
    };
    setSubtitles(previous => [...previous, entry]);
    void requestHelp(entry);
    return entry.id;
  }, [requestHelp]);

  const handleAudioBlob = useCallback(async (blob: Blob, mimeType: string) => {
    if (!sessionTokenRef.current) return;

    const token = sessionTokenRef.current;
    const t0 = performance.now();
    console.log(`⏱️ [${new Date().toISOString()}] Inicio procesamiento de audio`);

    try {
      setRecordingState('processing');

      console.log('[VoiceSession] Enviando audio al backend:', {
        blobSize: blob.size,
        mimeType,
        sessionToken: sessionTokenRef.current.substring(0, 20) + '...',
      });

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
      if (token !== sessionTokenRef.current) return;
      if (!userText?.trim()) throw Error("No se detectó voz. Inténtalo de nuevo.");
      const t2 = performance.now();
      console.log(`⏱️ Transcripción: ${((t2 - t1) / 1000).toFixed(2)}s`);
      console.log('[VoiceSession] Texto transcrito:', userText);

      setSubtitles((prev) => [
        ...prev,
        {
          id: `user-${Date.now()}`,
          speaker: 'user',
          text: userText,
          isFinal: true,
          timestamp: elapsedMs(),
        },
      ]);

      messagesRef.current.push({ role: 'user', content: userText });

      const t3 = performance.now();
      console.log('[VoiceSession] Solicitando respuesta del coach...');
      const respondRes = await fetch('/api/cascade', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionToken: sessionTokenRef.current,
          step: 'respond',
          level: levelRef.current,
          messages: messagesRef.current,
        }),
      });

      if (!respondRes.ok) {
        throw new Error(`Respuesta del coach falló (${respondRes.status})`);
      }

      const { text: coachText } = await respondRes.json();
      if (token !== sessionTokenRef.current) return;
      const t4 = performance.now();
      console.log(`⏱️ Generación respuesta (NVIDIA): ${((t4 - t3) / 1000).toFixed(2)}s`);
      console.log('[VoiceSession] Respuesta del coach:', coachText);

      messagesRef.current.push({ role: 'assistant', content: coachText });

      const id = showCoach(coachText);
      const t5 = performance.now();
      const engine = ttsProviderRef.current;
      console.log('[VoiceSession] Generando audio del coach...', { ttsProvider: engine });
      const audioBlob = await synthesizeCoachAudio(coachText);
      if (token !== sessionTokenRef.current) return;
      const t6 = performance.now();
      console.log(`⏱️ Generación TTS (${engine}): ${((t6 - t5) / 1000).toFixed(2)}s`);
      console.log('[VoiceSession] Audio recibido:', audioBlob.size, 'bytes');

      const audioUrl = await playCoachAudio(audioBlob);
      setSubtitles(prev => prev.map(entry => entry.id === id ? { ...entry, audioUrl } : entry));

      const t7 = performance.now();
      console.log(`⏱️ TOTAL hasta inicio reproducción: ${((t7 - t1) / 1000).toFixed(2)}s`);
      console.log(`⏱️ Latencia percibida por usuario: ${((t7 - t0) / 1000).toFixed(2)}s`);
    } catch (err) {
      if (token !== sessionTokenRef.current) return;
      console.error('[VoiceSession] Error procesando audio:', err);
      setError(err instanceof Error ? err.message : 'error_procesando_audio');
      setRecordingState('idle');
    }
  }, [playCoachAudio, synthesizeCoachAudio, showCoach]);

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
        sessionTokenRef.current = session.sessionToken;
        messagesRef.current = [];

        const capture = new AudioCapture({
          autoDetectSilence: false,
          silenceThreshold: 3000,
          volumeThreshold: 15,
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

      const now = Date.now();
      startedAtRef.current = now;
      setStartedAt(now);
      setState('active');
    } catch (err) {
      startedAtRef.current = null;
      setError(err instanceof Error ? err.message : 'unknown_error');
      setState('idle');
    }
  }, [password, provider, handleAudioBlob]);

  const requestFeedback = useCallback((messages: ChatMessage[]) => {
    const userTurns = messages.filter((message) => message.role === 'user');
    if (userTurns.length === 0) {
      setFeedbackStatus('empty');
      setFeedback(null);
      setFeedbackError(null);
      return;
    }

    const gen = ++feedbackGenRef.current;
    setFeedbackStatus('loading');
    setFeedback(null);
    setFeedbackError(null);

    void fetch('/api/feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        password: passwordRef.current,
        messages,
      }),
    })
      .then(async (res) => {
        const body = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(body.error ?? `feedback_failed_${res.status}`);
        }
        return body as { review: LanguageReview };
      })
      .then((body) => {
        if (gen !== feedbackGenRef.current) return;
        setFeedback(body.review);
        setFeedbackStatus('ready');
      })
      .catch((err) => {
        if (gen !== feedbackGenRef.current) return;
        setFeedbackError(err instanceof Error ? err.message : 'feedback_failed');
        setFeedbackStatus('error');
      });
  }, []);

  const endSession = useCallback(() => {
    if (audioCaptureRef.current) {
      audioCaptureRef.current.onStateChange = undefined;
      audioCaptureRef.current.onAudioReady = undefined;
      audioCaptureRef.current.stop();
      audioCaptureRef.current = null;
    }

    audioElementRef.current?.pause();
    setRecordingState('idle');
    const transcript = messagesRef.current.slice();
    sessionTokenRef.current = null;
    messagesRef.current = [];
    setPastedText('');
    startedAtRef.current = null;
    setStartedAt(null);
    setState('ended');
    requestFeedback(transcript);
  }, [requestFeedback]);

  const copyConversation = useCallback(() => {
    const text = subtitles
      .map((s) => s.help?.coach?.length
          ? 'Coach: ' + s.help.coach.map(pair => pair.en + '\n' + pair.es).join('\n\n')
          : `${s.speaker === 'user' ? 'Tú' : 'Coach'}: ${s.text}`)
      .join('\n\n');
    navigator.clipboard.writeText(text);
    alert('Conversación copiada al portapapeles');
  }, [subtitles]);

  const sendPastedText = useCallback(async () => {
    if (pastedText.trim().length === 0 || !sessionTokenRef.current) return;

    const token = sessionTokenRef.current;
    try {
      setRecordingState('processing');

      const userMessage = `[Texto para analizar]: ${pastedText}`;
      messagesRef.current.push({ role: 'user', content: userMessage });

      setSubtitles((prev) => [
        ...prev,
        {
          id: `user-text-${Date.now()}`,
          speaker: 'user',
          text: `[Envié texto para analizar]`,
          isFinal: true,
          timestamp: elapsedMs(),
        },
      ]);

      const respondRes = await fetch('/api/cascade', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionToken: sessionTokenRef.current,
          step: 'respond',
          level: levelRef.current,
          messages: messagesRef.current,
        }),
      });

      if (!respondRes.ok) {
        throw new Error(`Respuesta del coach falló (${respondRes.status})`);
      }

      const { text: coachText } = await respondRes.json();
      if (token !== sessionTokenRef.current) return;
      messagesRef.current.push({ role: 'assistant', content: coachText });

      const id = showCoach(coachText);
      try {
        const audioBlob = await synthesizeCoachAudio(coachText);
        if (token !== sessionTokenRef.current) return;
        const audioUrl = await playCoachAudio(audioBlob);
        setSubtitles(prev => prev.map(entry => entry.id === id ? { ...entry, audioUrl } : entry));
      } catch {
        if (token !== sessionTokenRef.current) return;
        setError('No se pudo reproducir la voz. Puedes seguir con el texto.');
      }

      setPastedText('');
      setRecordingState('idle');
    } catch (err) {
      if (token !== sessionTokenRef.current) return;
      console.error('[VoiceSession] Error enviando texto:', err);
      setError(err instanceof Error ? err.message : 'error_enviando_texto');
      setRecordingState('idle');
    }
  }, [pastedText, playCoachAudio, synthesizeCoachAudio, showCoach]);

  useEffect(() => {
    return () => {
      if (audioCaptureRef.current) {
        audioCaptureRef.current.stop();
      }
    };
  }, []);

  const resetToIdle = () => {
    feedbackGenRef.current += 1;
    setFeedback(null);
    setFeedbackError(null);
    setFeedbackStatus('idle');
    setSubtitles([]);
    setError(null);
    setState('idle');
  };

  return (
    <div>
      {state === 'idle' && (
        <>
          <ProviderSelector value={provider} onChange={onProviderChange} />
          <TTSSelector value={ttsProvider} onChange={setTtsProvider} disabled={false} />
          <label className="practice">Dificultad de la conversación
            <select value={level} onChange={e => setLevel(e.target.value as Level)}>
              {levels.map(l => <option key={l} value={l}>{l === 'Auto' ? 'Automática · desde A1' : l}</option>)}
            </select>
          </label>
          <label className="practice">
            <input type="checkbox" checked={!suggest} onChange={event => {
              const enabled = !event.target.checked;
              setSuggest(enabled);
              try { localStorage.setItem('voiceCoach.suggest', enabled ? 'on' : 'off'); } catch {}
            }} />
            No sugerir opciones de respuesta
            <small>La traducción seguirá visible.</small>
          </label>
          <button onClick={startSession}>Iniciar sesión de práctica</button>
        </>
      )}

      {state === 'connecting' && <p>Conectando…</p>}

      {state === 'active' && startedAt !== null && (
        <div style={{ display: 'flex', flexDirection: 'column', height: '80vh', maxWidth: '800px', margin: '0 auto' }}>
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

          <div style={{ flex: 1, overflowY: 'auto', padding: '1rem' }}>
            <Subtitles entries={subtitles} suggest={suggest} retry={requestHelp} />
          </div>

          {pastedText.length > 0 || recordingState === 'idle' ? (
            <div style={{ padding: '0.5rem 1rem', background: '#f9f9f9', borderTop: '1px solid #ddd' }}>
              <details>
                <summary style={{ cursor: 'pointer', fontSize: '0.85rem', marginBottom: '0.5rem' }}>
                  📄 Enviar texto para analizar
                </summary>
                <textarea
                  placeholder="Pega un párrafo, artículo o tema... El coach lo leerá y te hará preguntas."
                  value={pastedText}
                  onChange={(e) => setPastedText(e.target.value)}
                  rows={3}
                  style={{ width: '100%', padding: '0.5rem', fontSize: '0.9rem', border: '1px solid #ccc', borderRadius: '4px' }}
                  disabled={recordingState === 'processing'}
                />
                <button
                  onClick={sendPastedText}
                  disabled={pastedText.trim().length === 0 || recordingState !== 'idle'}
                  style={{ marginTop: '0.5rem', padding: '0.4rem 0.8rem', fontSize: '0.85rem' }}
                >
                  📤 Enviar
                </button>
              </details>
            </div>
          ) : null}

          <div style={{ padding: '1.5rem', textAlign: 'center', borderTop: '2px solid #ddd', background: '#fff' }}>
            {recordingState === 'idle' && (
              <button
                onClick={() => { audioElementRef.current?.pause(); audioCaptureRef.current?.startRecording(); }}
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
              {recordingState === 'processing' && 'El coach está pensando...'}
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
              <Subtitles entries={subtitles} suggest={suggest} />
              <button onClick={copyConversation} style={{ marginRight: '0.5rem' }}>
                📋 Copiar conversación
              </button>
            </>
          )}

          <SessionFeedback status={feedbackStatus} review={feedback} error={feedbackError} />

          <button onClick={resetToIdle} style={{ marginTop: '1rem' }}>
            Nueva sesión
          </button>
        </>
      )}

      {error && <p role="alert">Error: {error}</p>}
    </div>
  );
}
