'use client';

import { PROVIDER_OPTIONS, type ProviderId } from '@/types/session';

interface Props {
  value: ProviderId;
  onChange: (id: ProviderId) => void;
  disabled?: boolean;
}

export default function ProviderSelector({ value, onChange, disabled }: Props) {
  return (
    <div role="radiogroup" aria-label="Proveedor de IA">
      {PROVIDER_OPTIONS.map((option) => (
        <label key={option.id} style={{ display: 'block', marginBottom: '0.5rem' }}>
          <input
            type="radio"
            name="provider"
            value={option.id}
            checked={value === option.id}
            disabled={disabled || option.id === 'openai-realtime'}
            onChange={() => onChange(option.id)}
          />
          <strong> {option.label}</strong>
          <div style={{ fontSize: '0.85rem', opacity: 0.7, marginLeft: '1.5rem' }}>
            {option.description}
          </div>
        </label>
      ))}
    </div>
  );
}
