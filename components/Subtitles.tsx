'use client';

import type { SubtitleEntry } from '@/types/session';

interface Props {
  entries: SubtitleEntry[];
}

export default function Subtitles({ entries }: Props) {
  return (
    <div aria-live="polite" style={{ minHeight: '8rem' }}>
      {entries.map((entry) => (
        <p
          key={entry.id}
          style={{
            opacity: entry.isFinal ? 1 : 0.6,
            fontWeight: entry.speaker === 'coach' ? 'normal' : 'bold',
          }}
        >
          <span>{entry.speaker === 'user' ? 'Tú: ' : 'Coach: '}</span>
          {entry.text}
        </p>
      ))}
    </div>
  );
}
