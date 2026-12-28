import { useEffect, useState } from 'react';
import { getFeedback, reviewMessages, spokenTurns } from '@/lib/review-turns';
import { savePractice, deletePractice, listPractices, readPractice, type PracticeRecord, type PracticeSummary } from '@/lib/local-history';
import Subtitles from './Subtitles';
import SessionFeedback from './SessionFeedback';

const formatDate = (time: number) => new Date(time).toLocaleString('es-CO', {
  dateStyle: 'medium', timeStyle: 'short',
});

export default function PracticeHistory({ close, password }: { close: () => void; password: string }) {
  const [items, setItems] = useState<PracticeSummary[]>();
  const [record, setRecord] = useState<PracticeRecord>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    listPractices().then(setItems).catch(() => setError('No se pudo abrir el historial en este navegador.'));
  }, []);

  async function open(id: string) {
    setBusy(true);
    setError('');
    try {
      const saved = await readPractice(id);
      if (!saved) throw Error();
      setRecord(saved);
    } catch {
      setError('No se pudo abrir esta práctica.');
    } finally { setBusy(false); }
  }

  async function review(saved: PracticeRecord) {
    setBusy(true);
    setError('');
    try {
      const feedback = await getFeedback(password, reviewMessages(saved.entries));
      if (feedback.partial && saved.feedback?.improvements.length) {
        setError('No se pudo ampliar la revisión. Conservamos la anterior.');
        return;
      }
      const updated = { ...saved, feedback };
      setRecord(updated);
      await savePractice(updated);
    } catch {
      setError('No se pudo guardar la revisión en este navegador.');
    } finally { setBusy(false); }
  }

  async function remove(item: PracticeSummary) {
    if (!window.confirm('¿Eliminar la práctica del ' + formatDate(item.started) + ' y sus audios de este navegador?')) return;
    setBusy(true);
    try {
      await deletePractice(item.id);
      setItems(previous => previous?.filter(row => row.id !== item.id));
    } catch {
      setError('No se pudo eliminar la práctica.');
    } finally { setBusy(false); }
  }

  return (
    <section className="history">
      <button disabled={busy} onClick={() => record ? setRecord(undefined) : close()}>
        {record ? '← Mis prácticas' : '← Volver al inicio'}
      </button>
      {error && <p role="alert">{error}</p>}
      {record ? <>
        <h2>{formatDate(record.started)}</h2>
        <p className="voice-label">Voz · {record.voice} · {record.level}</p>
        <Subtitles entries={record.entries} suggest={record.suggest} review />
        {record.feedback && <SessionFeedback status="ready" review={record.feedback} error={null} />}
        {(!record.feedback?.improvements.length || record.feedback.partial) &&
          spokenTurns(reviewMessages(record.entries)).length > 0 && <div>
            <p>Para revisar tu inglés se enviarán las intervenciones del coach y tus respuestas transcritas al proveedor, sin audios ni texto del día.</p>
            <button disabled={busy} onClick={() => review(record)}>
              {busy ? 'Revisando…' : 'Revisar mis respuestas'}
            </button>
          </div>}
      </> : <>
        <h2>Mis prácticas</h2>
        <p>Guardadas solo en este navegador. Borrar los datos del sitio también borra estas prácticas.</p>
        {!items && !error && <p>Cargando…</p>}
        {items?.length === 0 && <p>Aquí aparecerá tu primera conversación guardada.</p>}
        {items?.map(item => (
          <article className="practice history-card" key={item.id}>
            <button className="history-open" disabled={busy} onClick={() => open(item.id)}>
              <small>{formatDate(item.started)} · {item.voice} · {item.level} · {item.clips} {item.clips === 1 ? 'audio' : 'audios'}</small>
              <strong>{item.title}</strong>
              <span>Repasar →</span>
            </button>
            <button disabled={busy} onClick={() => remove(item)}>Eliminar</button>
          </article>
        ))}
      </>}
    </section>
  );
}
