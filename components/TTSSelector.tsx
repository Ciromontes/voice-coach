'use client';

import { TTS_ENGINE_OPTIONS, type TTSEngineId } from '@/types/session';

interface Props {
  value: TTSEngineId;
  onChange: (value: TTSEngineId) => void;
  disabled?: boolean;
}

/**
 * Selector de motor de síntesis. Independiente del proveedor de razonamiento.
 * Gemini queda visible pero no se puede elegir.
 */
export default function TTSSelector({ value, onChange, disabled }: Props) {
  return (
    <div style={{ marginBottom: '1rem' }}>
      <label>
        <strong>🔊 Proveedor de Voz:</strong>
      </label>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginTop: '0.5rem' }}>
        {TTS_ENGINE_OPTIONS.map((option) => {
          const selected = value === option.id;
          const isDisabled = Boolean(disabled) || !option.available;
          return (
            <button
              key={option.id}
              type="button"
              onClick={() => {
                if (!isDisabled) onChange(option.id);
              }}
              disabled={isDisabled}
              aria-disabled={isDisabled}
              title={option.available ? option.description : 'Próximamente — no disponible aún'}
              style={{
                padding: '0.5rem 1rem',
                border: selected ? '2px solid #7c6cff' : '1px solid #666',
                borderRadius: '4px',
                cursor: isDisabled ? 'not-allowed' : 'pointer',
                background: selected ? '#2a2450' : '#16181d',
                color: option.available ? '#e8e8e8' : '#888',
                opacity: option.available ? 1 : 0.45,
                textAlign: 'left',
                maxWidth: '220px',
              }}
            >
              {option.label}
              {!option.available && (
                <span style={{ marginLeft: '0.35rem', fontSize: '0.7rem', textTransform: 'uppercase' }}>
                  Próximamente
                </span>
              )}
              <div style={{ fontSize: '0.75rem', color: option.available ? '#aaa' : '#777' }}>
                {option.description}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
