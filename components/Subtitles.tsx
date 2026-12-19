'use client';

import PracticeHelp, { BilingualLines } from './PracticeHelp';
import { useState, useRef, useEffect } from 'react';
import type { SubtitleEntry } from '@/types/session';

interface Props {
  entries: SubtitleEntry[];
  suggest: boolean;
  retry?: (entry: SubtitleEntry) => void;
}

function formatTimestamp(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

export default function Subtitles({ entries, suggest, retry }: Props) {
  const list = useRef<HTMLDivElement>(null);
  const lastTranslation = entries.at(-1)?.help?.questionEs;
  useEffect(() => {
    if (retry && list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [entries.length, retry, lastTranslation]);
  const [playingId, setPlayingId] = useState<string | null>(null);

  const playAudio = (audioUrl: string, id: string) => {
    setPlayingId(id);
    const audio = new Audio(audioUrl);
    audio.onended = () => setPlayingId(null);
    audio.onerror = () => setPlayingId(null);
    audio.play();
  };

  return (
    <div ref={list} aria-live="polite" style={{ minHeight: '8rem', maxHeight: '60vh', overflowY: 'auto' }}>
      {entries.map((entry) => (
        <div
          key={entry.id}
          style={{
            opacity: entry.isFinal ? 1 : 0.6,
            marginBottom: '0.75rem',
            display: 'flex',
            alignItems: 'flex-start',
            gap: '0.5rem',
          }}
        >
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: '0.75rem', color: '#666', marginBottom: '0.25rem' }}>
              {entry.timestamp !== undefined && formatTimestamp(entry.timestamp)}
            </div>
            <div style={{ margin: 0, fontWeight: entry.speaker === 'coach' ? 'normal' : 'bold' }}>
              <span style={{ color: entry.speaker === 'user' ? '#0066cc' : '#c70' }}>
                {entry.speaker === 'user' ? 'Tú: ' : 'Coach: '}
              </span>
              {entry.help?.coach?.length ? <BilingualLines pairs={entry.help.coach} /> : entry.text}
            </div>
            {entry.speaker === 'coach' && <PracticeHelp entry={entry} suggest={suggest} retry={retry} />}
          </div>
          {entry.speaker === 'coach' && entry.audioUrl && (
            <button
              onClick={() => playAudio(entry.audioUrl!, entry.id)}
              disabled={playingId === entry.id}
              style={{
                background: 'none',
                border: 'none',
                cursor: playingId === entry.id ? 'default' : 'pointer',
                fontSize: '1.2rem',
                padding: '0.25rem',
                opacity: playingId === entry.id ? 0.5 : 1,
              }}
              title="Reproducir nuevamente"
            >
              {playingId === entry.id ? '🔊' : '▶️'}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
