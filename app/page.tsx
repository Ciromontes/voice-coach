'use client';

import { useState } from 'react';
import PasswordGate from '@/components/PasswordGate';
import VoiceSession from '@/components/VoiceSession';
import type { ProviderId } from '@/types/session';

export default function Home() {
  const [password, setPassword] = useState<string | null>(null);
  const [provider, setProvider] = useState<ProviderId>('nvidia-cascade');

  return (
    <main>
      <h1>Voice Coach</h1>
      {password === null ? (
        <PasswordGate onUnlock={setPassword} />
      ) : (
        <VoiceSession password={password} provider={provider} onProviderChange={setProvider} />
      )}
    </main>
  );
}
