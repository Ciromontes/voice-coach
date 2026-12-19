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
    const panel = list.current;
    const latest = panel?.lastElementChild;
    if (!retry || !panel || !latest) return;
    // Long turns should start at their first sentence, not at their last line.
    panel.scrollTop += latest.getBoundingClientRect().top - panel.getBoundingClientRect().top - 12;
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
    <div ref={list} aria-live="polite" className="transcript">
      {entries.map((entry) => (
        <div
          key={entry.id}
          className="turn"
          style={{ opacity: entry.isFinal ? 1 : 0.6 }}
        >
          <div className="turn-heading">
            <strong>{entry.speaker === 'user' ? 'Tú' : 'Coach'}</strong>
            {entry.timestamp !== undefined && formatTimestamp(entry.timestamp)}
            {entry.speaker === 'coach' && entry.audioUrl && (
              <button
                onClick={() => playAudio(entry.audioUrl!, entry.id)}
                disabled={playingId === entry.id}
                aria-label="Reproducir nuevamente"
                title="Reproducir nuevamente"
              >
                {playingId === entry.id ? '♫' : '▶'}
              </button>
            )}
          </div>
          {entry.help?.coach?.length ? <BilingualLines pairs={entry.help.coach} /> : entry.text}
          {entry.speaker === 'coach' && <PracticeHelp entry={entry} suggest={suggest} retry={retry} />}
        </div>
      ))}
    </div>
  );
}
