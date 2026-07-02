'use client';

import { useState, type FormEvent } from 'react';

interface Props {
  onUnlock: (password: string) => void;
}

/**
 * Auth mínima: no valida la password aquí (eso lo hace /api/session en el primer
 * intento real de abrir sesión) — este componente solo la captura y la guarda en
 * memoria del cliente para reenviarla en cada request. Ver docs/arquitectura.md
 * sección 5 para por qué esto es suficiente sin sistema de login.
 */
export default function PasswordGate({ onUnlock }: Props) {
  const [value, setValue] = useState('');

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (value.trim().length === 0) return;
    onUnlock(value);
  }

  return (
    <form onSubmit={handleSubmit}>
      <label htmlFor="password">Contraseña de acceso</label>
      <input
        id="password"
        type="password"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        autoFocus
      />
      <button type="submit">Entrar</button>
    </form>
  );
}
