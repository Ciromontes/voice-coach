import { useEffect, useRef, useState } from 'react';
import type { Hint, Level } from '@/lib/practice';
import type { ChatMessage } from '@/lib/providers/types';

interface Props {
  token: string;
  level: Level;
  messages: ChatMessage[];
}

export default function PracticeHelp({ token, level, messages }: Props) {
  const [hint, setHint] = useState<Hint>();
  const [status, setStatus] = useState<'idle' | 'loading' | 'error'>('idle');
  const [visible, setVisible] = useState(false);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  async function reveal() {
    if (hint) return setVisible(!visible);
    const controller = new AbortController();
    request.current = controller;
    setStatus('loading');
    const timer = setTimeout(() => controller.abort(), 20000);
    try {
      const response = await fetch('/api/cascade', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({ sessionToken: token, step: 'hint', level, messages }),
      });
      if (!response.ok) throw Error();
      setHint(await response.json());
      setVisible(true);
      setStatus('idle');
    } catch {
      setStatus('error');
    } finally {
      clearTimeout(timer);
    }
  }

  return (
    <section className="practice" aria-live="polite">
      <strong>Tu turno · {level}</strong>
      <button disabled={status === 'loading'} onClick={reveal}>
        {status === 'loading' ? 'Preparando ayuda…' : visible ? 'Ocultar ayuda' : 'Traducir y ver una idea'}
      </button>
      {status === 'error' && <p>No se pudo cargar la ayuda. Puedes reintentar o seguir hablando.</p>}
      {visible && hint && <>
        <p>{hint.questionEs}</p>
        <details>
          <summary>Ver una posible respuesta</summary>
          <p lang="en"><strong>{hint.answer}</strong></p>
          <p>{hint.answerEs}</p>
          <small>Cambia un detalle para que refleje tu experiencia.</small>
        </details>
      </>}
    </section>
  );
}
