'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { levels, sentenceStarter, type Level } from '@/lib/practice';
import { AudioCapture, type RecordingState } from '@/lib/audio-capture';
import PracticeHistory from './PracticeHistory';
import { getFeedback } from '@/lib/review-turns';
import { savePractice } from '@/lib/local-history';
import ProviderSelector from './ProviderSelector';
import TTSSelector from './TTSSelector';
import SessionTimer from './SessionTimer';
import Subtitles from './Subtitles';
import SessionFeedback from './SessionFeedback';
import { TTS_ENGINE_OPTIONS } from '@/types/session';
import type { LanguageReview, ProviderId, SubtitleEntry, TTSEngineId } from '@/types/session';
import type { ChatMessage } from '@/lib/providers/types';

interface Props {
  password: string;
  provider: ProviderId;
  onProviderChange: (id: ProviderId) => void;
}

type SessionState = 'history' | 'idle' | 'connecting' | 'active' | 'ended';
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
  const [paused, setPaused] = useState(false);
  const [recordingState, setRecordingState] = useState<RecordingState | 'opening'>('idle');
  const [subtitles, setSubtitles] = useState<SubtitleEntry[]>([]);
  const [pastedText, setPastedText] = useState('');
  const [editorOpen, setEditorOpen] = useState(false);
  const firstTurn = subtitles.length === 0;
  const showEditor = recordingState === 'idle' && (firstTurn || editorOpen);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ttsProvider, setTtsProvider] = useState<TTSEngineId>('cascade');
  const voiceName = ttsProvider === 'cascade' ? 'ElevenLabs'
    : TTS_ENGINE_OPTIONS.find(option => option.id === ttsProvider)?.label;
  const voiceLabel = <small className="voice-label">Voz · {voiceName}</small>;
  const [feedbackStatus, setFeedbackStatus] = useState<FeedbackStatus>('idle');
  const [feedback, setFeedback] = useState<LanguageReview | null>(null);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  const [remember, setRemember] = useState(true);
  const [recordMe, setRecordMe] = useState(false);
  const [savedSession, setSavedSession] = useState<{ id: string; started: number }>();
  const [saveStatus, setSaveStatus] = useState('');
  useEffect(() => {
    try { setRemember(localStorage.getItem('voiceCoach.history') !== 'off'); } catch {}
  }, []);

  useEffect(() => {
    if (!savedSession || !subtitles.length) return;
    let current = true;
    setSaveStatus('Guardando…');
    const entries = subtitles.map(entry => entry.help?.loading
      ? { ...entry, help: { ...entry.help, loading: false, failed: true } } : entry);
    savePractice({
      ...savedSession, voice: voiceName ?? 'Coach', level, suggest, entries, feedback,
    }).then(() => {
      if (current) setSaveStatus('Guardado en Mis prácticas');
    }).catch(() => {
      if (current) setSaveStatus('No se pudo guardar. Revisa el espacio o los permisos del navegador.');
    });
    return () => { current = false; };
  }, [savedSession, subtitles, feedback, voiceName, level, suggest]);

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
    if (audioElementRef.current.src) URL.revokeObjectURL(audioElementRef.current.src);
    audioElementRef.current.src = audioUrl;
    await audioElementRef.current.play();

  }, []);

  const requestHelp = useCallback(async (entry: SubtitleEntry) => {
    const sessionToken = sessionTokenRef.current;
    if (!sessionToken) return;
    const update = (help: SubtitleEntry['help']) => setSubtitles(previous =>
      previous.map(item => item.id === entry.id ? { ...item, help } : item));
    update({ ...entry.help, loading: true, failed: false });
    let translation = entry.help;
    const history = messagesRef.current;
    const index = history.findLastIndex(m => m.role === 'assistant' && m.content === entry.text);
    const prior = history.slice(0, Math.max(0, index)).filter(m => m.role === 'user');
    const source = prior.findLast(m => m.content.startsWith('[Texto para analizar]:'));
    const last = prior.at(-1);
    const context = [source, last !== source ? last : undefined].flatMap(m =>
      m ? [{ role: m.role, content: m.content.slice(0, 1800) }] : []);
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const response = await fetch('/api/cascade', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(45000),
          body: JSON.stringify({
            step: 'hint', sessionToken, level: levelRef.current, suggest, retry: attempt > 0,
            messages: [...context, { role: 'assistant', content: entry.text }],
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
    update({ ...translation, loading: false, failed: true,
      starter: suggest ? sentenceStarter(entry.text, context.map(m => m.content).join(' ')) : undefined });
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
          audio: remember && recordMe ? blob : undefined,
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

      setSubtitles(prev => prev.map(entry => entry.id === id ? { ...entry, audio: audioBlob } : entry));
      await playCoachAudio(audioBlob);

      const t7 = performance.now();
      console.log(`⏱️ TOTAL hasta inicio reproducción: ${((t7 - t1) / 1000).toFixed(2)}s`);
      console.log(`⏱️ Latencia percibida por usuario: ${((t7 - t0) / 1000).toFixed(2)}s`);
    } catch (err) {
      if (token !== sessionTokenRef.current) return;
      console.error('[VoiceSession] Error procesando audio:', err);
      setError(err instanceof Error ? err.message : 'error_procesando_audio');
      setRecordingState('idle');
    }
  }, [playCoachAudio, synthesizeCoachAudio, showCoach, remember, recordMe]);

  const releaseMic = useCallback(() => {
    const capture = audioCaptureRef.current;
    audioCaptureRef.current = null;
    if (!capture) return;
    capture.onStateChange = undefined;
    capture.onAudioReady = undefined;
    capture.onPause = undefined;
    capture.onError = undefined;
    capture.stop();
  }, []);

  const beginRecording = async () => {
    if (recordingState !== 'idle' || !sessionTokenRef.current) return;
    releaseMic();
    setError(null);
    setRecordingState('opening');
    audioElementRef.current?.pause();
    const capture = new AudioCapture({ autoDetectSilence: false });
    audioCaptureRef.current = capture;
    capture.onStateChange = setRecordingState;
    capture.onAudioReady = handleAudioBlob;
    setPaused(false);
    if (suggest) capture.onPause = setPaused;
    capture.onError = setError;
    try {
      await capture.start();
      // El usuario puede cancelar o terminar la sesión durante el permiso.
      if (audioCaptureRef.current !== capture) return capture.stop();
      capture.startRecording();
    } catch (err) {
      if (audioCaptureRef.current !== capture) return;
      releaseMic();
      setRecordingState('idle');
      setError(err instanceof Error ? err.message : 'No se pudo iniciar la grabación.');
    }
  };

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
      }

      const now = Date.now();
      setSaveStatus('');
      setSavedSession(remember ? { id: crypto.randomUUID(), started: now } : undefined);
      startedAtRef.current = now;
      setStartedAt(now);
      setState('active');
    } catch (err) {
      startedAtRef.current = null;
      setError(err instanceof Error ? err.message : 'unknown_error');
      setState('idle');
    }
  }, [password, provider, remember]);

  const requestFeedback = useCallback((messages: ChatMessage[]) => {
    const userTurns = messages.filter(m => m.role === 'user' && !m.content.startsWith('[Texto para analizar]:'));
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

    void getFeedback(passwordRef.current, messages).then(review => {
      if (gen !== feedbackGenRef.current) return;
      setFeedback(review);
      setFeedbackStatus('ready');
    });
  }, []);

  const endSession = useCallback(() => {
    releaseMic();
    audioElementRef.current?.pause();
    if (audioElementRef.current?.src) URL.revokeObjectURL(audioElementRef.current.src);
    audioElementRef.current = null;
    setRecordingState('idle');
    const transcript = messagesRef.current.slice();
    sessionTokenRef.current = null;
    messagesRef.current = [];
    setPastedText('');
    startedAtRef.current = null;
    setStartedAt(null);
    setState('ended');
    requestFeedback(transcript);
  }, [requestFeedback, releaseMic]);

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
          sourceText: pastedText,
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
        setSubtitles(prev => prev.map(entry => entry.id === id ? { ...entry, audio: audioBlob } : entry));
        await playCoachAudio(audioBlob);
      } catch {
        if (token !== sessionTokenRef.current) return;
        setError('No se pudo reproducir la voz. Puedes seguir con el texto.');
      }

      setPastedText('');
      setEditorOpen(false);
      setRecordingState('idle');
    } catch (err) {
      if (token !== sessionTokenRef.current) return;
      setEditorOpen(true);
      console.error('[VoiceSession] Error enviando texto:', err);
      setError(err instanceof Error ? err.message : 'error_enviando_texto');
      setRecordingState('idle');
    }
  }, [pastedText, playCoachAudio, synthesizeCoachAudio, showCoach]);

  useEffect(() => releaseMic, [releaseMic]);

  const resetToIdle = () => {
    feedbackGenRef.current += 1;
    setFeedback(null);
    setFeedbackError(null);
    setFeedbackStatus('idle');
    setEditorOpen(false);
    setSavedSession(undefined);
    setSaveStatus('');
    setSubtitles([]);
    setError(null);
    setState('idle');
  };

  const lastCoach = subtitles.at(-1);
  const hint = paused && suggest && recordingState === 'recording' && lastCoach?.speaker === 'coach'
    ? lastCoach.help?.starter ?? sentenceStarter(lastCoach.text, subtitles.findLast(e => e.sourceText)?.sourceText ?? '')
    : null;
  const opening = lastCoach?.help?.answers?.[0]?.en.split(/\s+/);

  return (
    <div>
      {state === 'idle' && (
        <>
          <button className="history-link" onClick={() => setState('history')}>Mis prácticas</button>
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
          <div className="practice save-choice">
            <label><input type="checkbox" checked={remember} onChange={event => {
              const checked = event.target.checked;
              setRemember(checked);
              if (!checked) setRecordMe(false);
              try { localStorage.setItem('voiceCoach.history', checked ? 'on' : 'off'); } catch {}
            }} /> Guardar conversación y audios del coach en este navegador</label>
            {remember && <>
              <label><input type="checkbox" checked={recordMe} onChange={event => setRecordMe(event.target.checked)} /> Guardar también mi voz</label>
              <small>Incluye el texto que pegues. Quien use este perfil del navegador podrá acceder al historial.</small>
            </>}
          </div>
          <button onClick={startSession}>Iniciar sesión de práctica</button>
        </>
      )}

      {state === 'history' && <PracticeHistory password={password} close={() => setState('idle')} />}

      {state === 'connecting' && <p>Conectando…</p>}

      {state === 'active' && startedAt !== null && (
        <section className="live-session" aria-label="Práctica de conversación">
          <header className="session-bar">
            <SessionTimer maxMinutes={5} startedAt={startedAt} onExpire={endSession} />
            {voiceLabel}
            <button onClick={endSession}>Terminar</button>
          </header>

          {!firstTurn && <Subtitles entries={subtitles} suggest={suggest} retry={requestHelp} />}

          {showEditor && (
            <div className={firstTurn ? 'text-editor intro' : 'text-editor'}>
              <label htmlFor="daily-text">{firstTurn ? '¿Sobre qué quieres hablar?' : 'Nuevo texto'}</label>
              <textarea
                id="daily-text"
                placeholder="Pega aquí el texto del día, un artículo o un tema en inglés…"
                value={pastedText}
                onChange={e => setPastedText(e.target.value)}
                rows={firstTurn ? 5 : 2}
              />
              <div className="editor-actions">
                {firstTurn && <small>Pulsa «Toca para hablar» y luego «Detener y enviar».</small>}
                {!firstTurn && <button onClick={() => setEditorOpen(false)}>Cerrar</button>}
                <button className="primary-action" onClick={sendPastedText} disabled={!pastedText.trim()}>
                  Enviar texto
                </button>
              </div>
            </div>
          )}

          {error && <div role="alert">{error}</div>}
          {hint && <aside className="pause-hint">
            <small>Si necesitas una pista</small>
            <div lang="en">{opening && opening.length > 5 ? opening.slice(0, 4).join(' ') + '…' : hint.en}</div>
          </aside>}
          <footer className="voice-controls">
            {recordingState === 'idle' && <>
              {!showEditor && (
                <button onClick={() => setEditorOpen(true)}>{pastedText ? 'Ver borrador' : '+ Texto'}</button>
              )}
              <button className="primary-action" onClick={beginRecording}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <rect x="9" y="2" width="6" height="13" rx="3" />
                  <path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3M8 22h8" />
                </svg>
                Toca para hablar
              </button>
            </>}
            {recordingState === 'opening' && <>
              <span role="status">Conectando micrófono…</span>
              <button onClick={() => { releaseMic(); setRecordingState('idle'); }}>Cancelar</button>
            </>}
            {recordingState === 'recording' && (
              <button className="stop-recording" onClick={() => audioCaptureRef.current?.stopRecording()}>
                ■ Detener y enviar
              </button>
            )}
            {recordingState === 'processing' && (
              <span role="status">{subtitles.at(-1)?.speaker === 'coach' ? 'Preparando audio…' : 'Procesando…'}</span>
            )}
          </footer>
        </section>
      )}

      {state === 'ended' && (
        <>
          <p>Sesión terminada · {voiceLabel}</p>
          <p role="status">{saveStatus}</p>
          <button className="history-link" onClick={() => { resetToIdle(); setState('history'); }}>Mis prácticas</button>

          {subtitles.length > 0 && (
            <>
              <h3>Tu conversación:</h3>
              <Subtitles entries={subtitles} suggest={suggest} review />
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

      {state !== 'active' && error && <p role="alert">Error: {error}</p>}
    </div>
  );
}
