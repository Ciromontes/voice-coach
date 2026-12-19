import type { SubtitleEntry } from '@/types/session';

interface Props {
  entry: SubtitleEntry;
  suggest: boolean;
  retry?: (entry: SubtitleEntry) => void;
}

export default function PracticeHelp({ entry, suggest, retry }: Props) {
  const help = entry.help;
  return (
    <section className="practice turn-help">
      {help?.questionEs && <p>{help.questionEs}</p>}
      {help?.loading && <small>{help.questionEs ? 'Preparando ejemplo…' : 'Traduciendo…'}</small>}
      {suggest && (
        <details>
          <summary>Ver una posible respuesta</summary>
          {help?.answer ? <>
            <p><strong>{help.answer}</strong></p>
            <p>{help.answerEs}</p>
          </> : <p>{help?.loading ? 'Preparando ejemplo…' : 'Ejemplo no disponible.'}</p>}
        </details>
      )}
      {help?.failed && <>
        <small>{help.questionEs ? 'Falta el ejemplo.' : 'No se pudo obtener la traducción.'}</small>
        {retry && <button onClick={() => retry(entry)}>Reintentar</button>}
      </>}
    </section>
  );
}
