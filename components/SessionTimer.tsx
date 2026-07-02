'use client';

import { useEffect, useState } from 'react';

interface Props {
  maxMinutes: number;
  startedAt: number; // Date.now() del primer turno real, no de apertura de conexión
  onExpire: () => void;
}

/**
 * Temporizador de UX. La fuente de verdad del límite de 5 min es el backend
 * (expiración del client_secret / sessionToken) — esto solo da feedback visual
 * y dispara el cierre desde el lado del cliente antes de que el backend corte.
 */
export default function SessionTimer({ maxMinutes, startedAt, onExpire }: Props) {
  const [remainingMs, setRemainingMs] = useState(maxMinutes * 60_000);

  useEffect(() => {
    const interval = setInterval(() => {
      const remaining = startedAt + maxMinutes * 60_000 - Date.now();
      setRemainingMs(remaining);
      if (remaining <= 0) {
        clearInterval(interval);
        onExpire();
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [maxMinutes, startedAt, onExpire]);

  const totalSeconds = Math.max(0, Math.floor(remainingMs / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  return (
    <div aria-live="polite">
      {minutes}:{seconds.toString().padStart(2, '0')}
    </div>
  );
}
