'use client';

import type { LanguageReview } from '@/types/session';

type FeedbackStatus = 'idle' | 'loading' | 'ready' | 'empty' | 'error';

interface Props {
  status: FeedbackStatus;
  review: LanguageReview | null;
  error: string | null;
}

export default function SessionFeedback({ status, review, error }: Props) {
  if (status === 'idle') return null;

  return (
    <section style={{ marginTop: '1.5rem' }} aria-live="polite">
      <h3 style={{ marginBottom: '0.5rem' }}>Resumen de la sesión</h3>

      {status === 'loading' && (
        <p style={{ color: '#aaa' }}>Coach está preparando tu resumen…</p>
      )}

      {status === 'empty' && (
        <p style={{ color: '#aaa' }}>
          No hay suficientes turnos del usuario para armar un resumen.
        </p>
      )}

      {status === 'error' && (
        <p role="alert" style={{ color: '#f88' }}>
          No se pudo generar el resumen{error ? `: ${error}` : '.'}
        </p>
      )}

      {status === 'ready' && review && (
        <div
          style={{
            border: '1px solid #333',
            borderRadius: '8px',
            padding: '1rem',
            background: '#12151a',
          }}
        >
          {review.partial && <p>Revisión local limitada a la transcripción.</p>}
          {review.strengths.length > 0 && (
            <div style={{ marginBottom: '1rem' }}>
              <h4 style={{ margin: '0 0 0.4rem' }}>Qué dijiste bien</h4>
              <ul style={{ margin: 0, paddingLeft: '1.2rem' }}>
                {review.strengths.map((item, index) => (
                  <li key={`strength-${index}`} style={{ marginBottom: '0.35rem' }}>
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {!review.partial && !review.improvements.length && <p>No se identificaron errores claros que corregir.</p>}
          {review.improvements.length > 0 && (
            <div style={{ marginBottom: '1rem' }}>
              <h4 style={{ margin: '0 0 0.4rem' }}>Qué podrías mejorar</h4>
              <ul style={{ margin: 0, paddingLeft: '1.2rem' }}>
                {review.improvements.map((item, index) => (
                  <li key={`improve-${index}`} style={{ marginBottom: '0.75rem' }}>
                    {item.question && <div>El coach dijo <em>{item.question}</em></div>}
                    {item.original && (
                      <div style={{ color: '#bbb', fontSize: '0.9rem', marginTop: '0.2rem' }}>
                        Dijiste: <em>{item.original}</em>
                      </div>
                    )}
                    {item.improved && (
                      <div style={{ color: '#c9f', fontSize: '0.9rem' }}>
                        Mejor <em>{item.improved}</em>
                      </div>
                    )}
                    {item.note && <div>Por qué — {item.note}</div>}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {review.closing && (
            <p style={{ margin: 0, color: '#ddd' }}>{review.closing}</p>
          )}
        </div>
      )}
    </section>
  );
}
