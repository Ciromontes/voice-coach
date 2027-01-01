'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { levels, sentenceStarter, type Level } from '@/lib/practice';
import { AudioCapture, type RecordingState } from '@/lib/audio-capture';
import DailyPractice from './DailyPractice';
import { focusOptions, type PracticeDay } from '@/lib/daily';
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
  const [asReading, setAsReading] = useState(true);
  const [expired, setExpired] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [voiceRetry, setVoiceRetry] = useState<{id: string; text: string}>();
  const [editorOpen, setEditorOpen] = useState(false);
  const firstTurn = subtitles.length === 0;
  const showEditor = recordingState === 'idle' && (firstTurn || editorOpen);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ttsProvider, setTtsProvider] = useState<TTSEngineId>('cascade');
  const voiceName = ttsProvider === 'cascade' ? 'ElevenLabs'
    : TTS_ENGINE_OPTIONS.find(option => option.id === ttsProvider)?.label;
  const voiceLabel = <small className="voice-label">Voz · {voiceName} · {level === 'Auto' ? subtitles.findLast(e => e.level)?.level ?? 'A1' : level}</small>;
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

  const dailyRef = useRef<PracticeDay | null>(null);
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
    const cascade = engine === 'cascade';
    const response = await fetch(cascade ? '/api/cascade' : '/api/tts-benchmark', {
      method: 'POST', signal: AbortSignal.timeout(20000),
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionToken: token, text,
        ...(cascade ? { step: 'speak', ttsProvider: 'elevenlabs' } : { engine }) }),
    });
    if (!response.ok) throw Error('Voz no disponible (' + response.status + ')');
    const audio = await response.blob();
    if (!audio.size || /json|text\//i.test(audio.type)) throw Error('El proveedor no devolvió audio.');
    return audio;
  }, []);

  const speakTurn = useCallback(async (id: string, text: string) => {
    const token = sessionTokenRef.current;
    setVoiceRetry(undefined);
    setError(null);
    try {
      const audio = await synthesizeCoachAudio(text);
      if (token !== sessionTokenRef.current) return;
      const previous = audioElementRef.current;
      if (previous) {
        previous.pause();
        URL.revokeObjectURL(previous.src);
      }
      const player = new Audio(URL.createObjectURL(audio));
      audioElementRef.current = player;
      const current = () => token === sessionTokenRef.current && player === audioElementRef.current;
      player.onended = player.onpause = () => { if (current()) setPlaying(false); };
      player.onerror = () => {
        if (!current()) return;
        setPlaying(false);
        setVoiceRetry({ id, text });
        setError('Este audio no se pudo reproducir.');
      };
      setPlaying(true);
      await player.play();
      if (current()) setSubtitles(prev => prev.map(e => e.id === id ? { ...e, audio } : e));
    } catch (err) {
      if (token !== sessionTokenRef.current) return;
      setPlaying(false);
      setVoiceRetry({ id, text });
      setError(err instanceof Error && err.message.startsWith('Voz') ? err.message :
        'No se pudo reproducir la voz. Tu conversación sigue disponible.');
    }
  }, [synthesizeCoachAudio]);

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
            step: 'hint', sessionToken, level: entry.level ?? levelRef.current, suggest, retry: attempt > 0,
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

  const showCoach = useCallback((text: string, effectiveLevel?: string) => {
    const entry: SubtitleEntry = {
      id: 'coach-' + Date.now(), speaker: 'coach', text, level: effectiveLevel, isFinal: true, timestamp: elapsedMs(),
    };
    setSubtitles(previous => [...previous, entry]);
    void requestHelp(entry);
    return entry.id;
  }, [requestHelp]);

  // A late final recording can outlast the original token. Authenticate only
  // its delivery, without restarting the visible session or opening a new turn.
  const finalToken = useCallback(async () => {
    const token = sessionTokenRef.current;
    if (!token || elapsedMs() < 5 * 60_000) return token;
    const res = await fetch('/api/session', {
      method: 'POST', signal: AbortSignal.timeout(15000), headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: passwordRef.current, provider }),
    });
    if (!res.ok) throw Error('No se pudo validar el último turno.');
    const session = await res.json();
    if (token !== sessionTokenRef.current) return null;
    if (!session.sessionToken) throw Error('Sesión no disponible.');
    sessionTokenRef.current = session.sessionToken;
    return session.sessionToken as string;
  }, [provider]);

  const respond = useCallback(async (token: string) => {
    const res = await fetch('/api/cascade', {
      method: 'POST', signal: AbortSignal.timeout(40000),
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionToken: token, step: 'respond',
        level: levelRef.current, focus: dailyRef.current?.focus, messages: messagesRef.current }),
    });
    if (!res.ok) throw Error('El coach no pudo responder. Tu intervención quedó en la conversación.');
    const { text, effectiveLevel } = await res.json();
    if (token !== sessionTokenRef.current) return;
    messagesRef.current.push({ role: 'assistant', content: text });
    const id = showCoach(text, effectiveLevel);
    await speakTurn(id, text);
  }, [showCoach, speakTurn]);

  const handleAudioBlob = useCallback(async (blob: Blob, mimeType: string) => {
    const start = startedAtRef.current;
    try {
      const token = await finalToken();
      if (!token) return;
      const form = new FormData();
      form.append('sessionToken', token);
      form.append('step', 'transcribe');
      const ext = mimeType.includes('mp4') ? 'mp4' : mimeType.includes('ogg') ? 'ogg' : 'webm';
      form.append('file', blob, 'audio.' + ext);
      const res = await fetch('/api/cascade', { method: 'POST', body: form, signal: AbortSignal.timeout(40000) });
      if (!res.ok) throw Error('No se pudo transcribir el audio (' + res.status + ').');
      const { text } = await res.json();
      if (token !== sessionTokenRef.current) return;
      if (!text?.trim()) throw Error('No se detectó voz. Inténtalo de nuevo.');
      const entry: SubtitleEntry = { id: 'user-' + Date.now(), speaker: 'user', text,
        audio: remember && recordMe ? blob : undefined, isFinal: true, timestamp: elapsedMs() };
      setSubtitles(prev => [...prev, entry]);
      messagesRef.current.push({ role: 'user', content: text });
      await respond(token);
    } catch (err) {
      if (start === startedAtRef.current) setError(err instanceof Error ? err.message : 'Error al procesar el audio.');
    }
  }, [respond, finalToken, remember, recordMe]);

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
    setVoiceRetry(undefined);
    setError(null);
    if (!pastedText.trim()) setAsReading(false);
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

  const startSession = useCallback(async (day?: PracticeDay) => {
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
      setExpired(false);
      setPlaying(false);
      setAsReading(true);
      setVoiceRetry(undefined);
      setSavedSession(remember ? { id: crypto.randomUUID(), started: now } : undefined);
      startedAtRef.current = now;
      setStartedAt(now);
      dailyRef.current = day ?? null;
      setState('active');
      if (day) {
        setAsReading(false);
        setRecordingState('processing');
        messagesRef.current.push({role:'user', content: '[Texto para analizar]: ' + day.source});
        setSubtitles([{id: 'daily-' + now, speaker: 'user', text: day.source, sourceText: day.source,
          goal: focusOptions[day.focus], timestamp: 0, isFinal: true}]);
        try { await respond(session.sessionToken); }
        catch {
          if (startedAtRef.current === now) setError('No llegó la primera respuesta. Puedes comenzar hablando sobre la lectura.');
        } finally {
          if (startedAtRef.current === now) setRecordingState('idle');
        }
      }
    } catch (err) {
      startedAtRef.current = null;
      setError(err instanceof Error ? err.message : 'unknown_error');
      setState('idle');
    }
  }, [password, provider, remember, respond]);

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

  const expire = useCallback(() => setExpired(true), []);
  useEffect(() => {
    if (expired && state === 'active' && recordingState === 'idle' && !playing && !pastedText.trim()) {
      endSession();
    }
  }, [expired, state, recordingState, playing, pastedText, endSession]);

  const copyConversation = useCallback(() => {
    const text = subtitles
      .map((s) => s.help?.coach?.length
          ? 'Coach: ' + s.help.coach.map(pair => pair.en + '\n' + pair.es).join('\n\n')
          : s.sourceText ? 'Lectura: ' + s.sourceText : `${s.speaker === 'user' ? 'Tú' : 'Coach'}: ${s.text}`)
      .join('\n\n');
    navigator.clipboard.writeText(text);
    alert('Conversación copiada al portapapeles');
  }, [subtitles]);

  const sendPastedText = async () => {
    const text = pastedText.trim();
    if (!text || recordingState !== 'idle' || !sessionTokenRef.current) return;
    const start = startedAtRef.current;
    setRecordingState('processing');
    setVoiceRetry(undefined);
    setError(null);
    try {
      const token = await finalToken();
      if (!token) return;
      if (asReading) dailyRef.current = null;
      messagesRef.current.push({ role: 'user', content: asReading ? '[Texto para analizar]: ' + text : text });
      const entry: SubtitleEntry = { id: 'user-text-' + Date.now(), speaker: 'user',
        sourceText: asReading ? text : undefined, text, isFinal: true, timestamp: elapsedMs() };
      setSubtitles(prev => [...prev, entry]);
      setPastedText('');
      setAsReading(false);
      setEditorOpen(false);
      await respond(token);
    } catch (err) {
      if (start === startedAtRef.current) setError(err instanceof Error ? err.message : 'Error al enviar el texto.');
    } finally {
      if (start === startedAtRef.current) setRecordingState('idle');
    }
  };

  const retryVoice = async () => {
    if (!voiceRetry) return;
    setRecordingState('processing');
    const token = sessionTokenRef.current;
    await speakTurn(voiceRetry.id, voiceRetry.text);
    if (token === sessionTokenRef.current) setRecordingState('idle');
  };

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
          <DailyPractice start={startSession} />
          <button onClick={() => startSession()}>Iniciar sesión de práctica</button>
          <small> · Conversación libre o texto manual</small>
        </>
      )}

      {state === 'history' && <PracticeHistory password={password} close={() => setState('idle')} />}

      {state === 'connecting' && <p>Conectando…</p>}

      {state === 'active' && startedAt !== null && (
        <section className="live-session" aria-label="Práctica de conversación">
          <header className="session-bar">
            <SessionTimer maxMinutes={5} startedAt={startedAt} onExpire={expire} />
            {voiceLabel}
            <button onClick={endSession}>Terminar</button>
          </header>

          {expired && <small role="status">Tiempo cumplido. Puedes terminar tu intervención antes del resumen.</small>}
          {!firstTurn && <Subtitles entries={subtitles} suggest={suggest} retry={requestHelp} />}

          {showEditor && (
            <div className={firstTurn ? 'text-editor intro' : 'text-editor'}>
              <select aria-label="Uso del texto" value={asReading ? 'source' : 'answer'}
                onChange={e => setAsReading(e.target.value === 'source')}>
                <option value="source">Lectura o tema para conversar</option>
                <option value="answer">Mi respuesta en inglés</option>
              </select>
              <textarea
                id="daily-text"
                aria-label="Texto de la práctica" placeholder={asReading ? "Pega la lectura o el tema…" : "Escribe tu respuesta en inglés…"}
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
          {voiceRetry && recordingState === 'idle' && <div className="editor-actions">
            <select aria-label="Cambiar voz" value={ttsProvider} onChange={e => setTtsProvider(e.target.value as TTSEngineId)}>
              {TTS_ENGINE_OPTIONS.filter(o => o.available).map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
            </select>
            <button onClick={retryVoice}>Reintentar voz</button>
          </div>}
          {hint && <aside className="pause-hint">
            <small>Si necesitas una pista</small>
            <div lang="en">{opening && opening.length > 5 ? opening.slice(0, 4).join(' ') + '…' : hint.en}</div>
          </aside>}
          <footer className="voice-controls">
            {recordingState === 'idle' && <>
              {!showEditor && (
                <button onClick={() => setEditorOpen(true)}>{pastedText ? 'Ver borrador' : '+ Texto'}</button>
              )}
              <button disabled={expired} className="primary-action" onClick={beginRecording}>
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
