'use client';

export default function TestPage() {
  return (
    <div>
      <h1>Página de Prueba</h1>
      <p>Si ves esto, React está funcionando correctamente.</p>
      <button onClick={() => alert('Click funcionando')}>
        Probar click
      </button>
    </div>
  );
}
