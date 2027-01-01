'use client';

import { useEffect, useState } from 'react';
import { dateKey, focusOptions, storageKey, type Calendar, type Focus, type PracticeDay } from '@/lib/daily';

export default function DailyPractice({ start }: { start: (day: PracticeDay) => void }) {
  const [calendar, setCalendar] = useState<Calendar>();
  const [date, setDate] = useState('');
  const [focus, setFocus] = useState<Focus>('reflect');
  const [progress, setProgress] = useState<number>();
  const [notice, setNotice] = useState('');
  const today = dateKey(new Date());

  useEffect(() => {
    const key = dateKey(new Date());
    setDate(key.startsWith('2027-') ? key : '2027-01-01');
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) setCalendar(JSON.parse(saved));
    } catch { setNotice('No se pudo abrir el calendario guardado. Vuelve a importar el PDF.'); }
  }, []);

  async function load(file: File) {
    setNotice('');
    setProgress(0);
    try {
      const { importDaily } = await import('@/lib/import-daily');
      const data = await importDaily(file, setProgress);
      setCalendar(data);
      try { localStorage.setItem(storageKey, JSON.stringify(data)); }
      catch { setNotice('Sin espacio para guardar. El calendario estará disponible hasta salir de esta pantalla.'); }
    } catch (error) {
      setNotice(error instanceof Error && /^(Fecha|Lectura|No se encontraron|Usa la edición)/.test(error.message)
        ? error.message : 'No se pudo leer el archivo. Usa es27_S.pdf en un navegador actualizado.');
    } finally { setProgress(undefined); }
  }

  const day = calendar?.[date];
  const move = (days: number) => {
    const next = new Date(date + 'T12:00:00');
    next.setDate(next.getDate() + days);
    setDate(dateKey(next));
  };

  return <section className="daily" aria-label="Lecturas de 2027">
    <div className="daily-top"><h2>Texto del día</h2><small>{calendar ? '365 lecturas · ' : ''}2027</small></div>
    {!calendar && <p>Importa una vez <em>Examinemos las Escrituras todos los días 2027</em> en español y elige cualquier fecha.</p>}
    {calendar && <>
      <div className="daily-nav">
        <button disabled={!day || date === '2027-01-01'} aria-label="Día anterior" onClick={() => move(-1)}>‹</button>
        <input aria-label="Fecha de lectura" type="date" value={date} min="2027-01-01" max="2027-12-31" onChange={e => setDate(e.target.value)} />
        <button disabled={!day || date === '2027-12-31'} aria-label="Día siguiente" onClick={() => move(1)}>›</button>
        {today.startsWith('2027-') && <button onClick={() => setDate(dateKey(new Date()))}>Hoy</button>}
      </div>
      {day ? <>
        <strong>{day.heading}</strong>
        <p className="daily-verse">{day.verse}</p>
        <details key={date}><summary>Leer el comentario</summary><p>{day.comment}</p></details>
        <label>Objetivo de la práctica
          <select value={focus} onChange={e => setFocus(e.target.value as Focus)}>
            {Object.entries(focusOptions).map(([id,label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        <button className="daily-start" disabled={progress !== undefined} onClick={() => start({
          source: [day.heading, day.verse, day.comment].join('\n'), focus,
        })}>Practicar esta lectura en inglés</button>
      </> : <p>Elige una fecha de 2027.</p>}
    </>}
    {notice && <p role="alert">{notice}</p>}
    {progress !== undefined ? <p role="status">Organizando las lecturas… {progress} %</p> :
      <label className="daily-file">{calendar ? 'Cambiar PDF' : 'Importar es27_S.pdf'}
        <input type="file" accept="application/pdf,.pdf" onChange={e => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void load(file);
        }}/>
      </label>}
    {calendar && <button className="daily-remove" onClick={() => {
      if (!window.confirm('¿Quitar el calendario de este navegador? Se conservarán tus prácticas.')) return;
      try { localStorage.removeItem(storageKey); setCalendar(undefined); setNotice(''); }
      catch { setNotice('Este navegador no permite borrar el calendario.'); }
    }}>Quitar calendario</button>}
    <small>Las lecturas quedan en este navegador. Al practicar se envía al coach solo el día elegido junto con tu conversación.</small>
  </section>;
}
