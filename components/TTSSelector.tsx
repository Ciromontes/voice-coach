'use client';

interface Props {
  value: 'nvidia' | 'elevenlabs' | 'gemini';
  onChange: (value: 'nvidia' | 'elevenlabs' | 'gemini') => void;
  disabled?: boolean;
}

/**
 * Selector de proveedor TTS (independiente del proveedor de razonamiento)
 */
export default function TTSSelector({ value, onChange, disabled }: Props) {
  return (
    <div style={{ marginBottom: '1rem' }}>
      <label>
        <strong>🔊 Proveedor de Voz:</strong>
      </label>
      <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.5rem' }}>
        <button
          onClick={() => onChange('nvidia')}
          disabled={disabled}
          style={{
            padding: '0.5rem 1rem',
            border: value === 'nvidia' ? '2px solid blue' : '1px solid gray',
            borderRadius: '4px',
            cursor: disabled ? 'not-allowed' : 'pointer',
            background: value === 'nvidia' ? '#e3f2fd' : 'white',
          }}
        >
          🟢 NVIDIA
          <div style={{ fontSize: '0.75rem', color: '#666' }}>Gratis, sin límites</div>
        </button>

        <button
          onClick={() => onChange('elevenlabs')}
          disabled={disabled}
          style={{
            padding: '0.5rem 1rem',
            border: value === 'elevenlabs' ? '2px solid purple' : '1px solid gray',
            borderRadius: '4px',
            cursor: disabled ? 'not-allowed' : 'pointer',
            background: value === 'elevenlabs' ? '#f3e5f5' : 'white',
          }}
        >
          🟣 ElevenLabs
          <div style={{ fontSize: '0.75rem', color: '#666' }}>Alta calidad</div>
        </button>

        <button
          onClick={() => onChange('gemini')}
          disabled={disabled}
          style={{
            padding: '0.5rem 1rem',
            border: value === 'gemini' ? '2px solid green' : '1px solid gray',
            borderRadius: '4px',
            cursor: disabled ? 'not-allowed' : 'pointer',
            background: value === 'gemini' ? '#e8f5e9' : 'white',
            opacity: 0.5, // Todavía no implementado
          }}
        >
          🟡 Gemini
          <div style={{ fontSize: '0.75rem', color: '#666' }}>Próximamente</div>
        </button>
      </div>
    </div>
  );
}
