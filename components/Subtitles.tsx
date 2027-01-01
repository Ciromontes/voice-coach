'use client';

import PracticeHelp, { BilingualLines } from './PracticeHelp';
import { useState, useRef, useEffect } from 'react';
import type { SubtitleEntry } from '@/types/session';

interface Props {
  entries: SubtitleEntry[];
  suggest: boolean;
  review?: boolean;
  retry?: (entry: SubtitleEntry) => void;
}

function formatTimestamp(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

export default function Subtitles({ entries, suggest, retry, review }: Props) {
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

  const audio = useRef<HTMLAudioElement>(null);
  const playingAll = useRef(false);
  const [hideSpanish, setHideSpanish] = useState(false);
  const [playError, setPlayError] = useState(false);

  useEffect(() => {
    const player = audio.current;
    return () => {
      player?.pause();
      if (player?.src) URL.revokeObjectURL(player.src);
    };
  }, []);

  const play = (entry: SubtitleEntry, all = false) => {
    const player = audio.current;
    if (!entry.audio || !player) return;
    player.pause();
    if (player.src) URL.revokeObjectURL(player.src);
    playingAll.current = all;
    setPlayError(false);
    setPlayingId(entry.id);
    const url = URL.createObjectURL(entry.audio);
    player.src = url;
    player.play().catch(() => {
      if (player.src === url) {
        setPlayError(true);
        setPlayingId(null);
      }
    });
  };

  const nextClip = () => {
    const index = entries.findIndex(item => item.id === playingId);
    const next = playingAll.current && entries.slice(index + 1).find(item => item.audio);
    if (next) play(next, true);
    else setPlayingId(null);
  };

  useEffect(() => {
    if (review && playingId) {
      list.current?.querySelector('.playing-turn')?.scrollIntoView({ block: 'nearest' });
    }
  }, [playingId, review]);

  const first = entries.find(item => item.audio);
  return (
    <>
      {review && <div className="review-actions">
        {first && <button onClick={() => play(first, true)}>▶ Escuchar en orden</button>}
        <label><input type="checkbox" checked={hideSpanish} onChange={event => setHideSpanish(event.target.checked)} /> Ocultar español</label>
      </div>}
      <audio ref={audio} className="review-player" controls={review} hidden={!review || !playingId} onEnded={nextClip} />
      {playError && <p role="alert">No se pudo reproducir este audio.</p>}
      <div ref={list} aria-live="polite" className={hideSpanish ? 'transcript english-only' : 'transcript'}>
      {entries.map((entry) => (
        <div
          key={entry.id}
          className={playingId === entry.id ? 'turn playing-turn' : 'turn'}
          style={{ opacity: entry.isFinal ? 1 : 0.6 }}
        >
          <div className="turn-heading">
            <strong>{entry.speaker === 'user' ? 'Tú' : 'Coach'}</strong>
            {entry.timestamp !== undefined && formatTimestamp(entry.timestamp)}
            {entry.audio && (review || entry.speaker === 'coach') && (
              <button
                onClick={() => play(entry)}
                disabled={playingId === entry.id}
                aria-label="Reproducir nuevamente"
                title="Reproducir nuevamente"
              >
                {playingId === entry.id ? '♫' : '▶'}
              </button>
            )}
          </div>
          {entry.sourceText ? (
            <details className="source-text"><summary>{entry.goal ? entry.sourceText.split('\n')[0] + ' · ' + entry.goal : 'Lectura'}</summary>{entry.sourceText}</details>
          ) : entry.help?.coach?.length ? <BilingualLines pairs={entry.help.coach} /> : entry.text}
          {entry.speaker === 'coach' && <PracticeHelp entry={entry} suggest={suggest} retry={retry} />}
        </div>
      ))}
      </div>
    </>
  );
}
