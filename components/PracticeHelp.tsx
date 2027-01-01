import type { SubtitleEntry } from '@/types/session';
import type { Pair } from '@/lib/bilingual';

export function BilingualLines({ pairs }: { pairs: Pair[] }) {
  return <>{pairs.map(({ en, es }, i) => (
    <div className="language-pair" key={i}>
      <div lang="en">{en}</div>
      <div lang="es">{es}</div>
    </div>
  ))}</>;
}

interface Props {
  entry: SubtitleEntry;
  suggest: boolean;
  retry?: (entry: SubtitleEntry) => void;
}

export default function PracticeHelp({ entry, suggest, retry }: Props) {
  const help = entry.help;
  if (!help?.answers?.length && !help?.starter && help?.coach && !help.loading && !help.failed) return null;
  return (
    <section className="practice turn-help">
      {!help?.coach && help?.questionEs && <p>{help.questionEs}</p>}
      {help?.loading && <small>{help.questionEs ? 'Preparando ejemplo…' : 'Traduciendo…'}</small>}
      {suggest && (
        <details>
          <summary>{help?.starter ? 'Una idea para empezar' : 'Ver una posible respuesta'}</summary>
          {help?.answers?.length ? <BilingualLines pairs={help.answers} /> : help?.starter ? <BilingualLines pairs={[help.starter]} /> : <p>{help?.loading ? 'Preparando ejemplo…' : 'Ejemplo no disponible.'}</p>}
        </details>
      )}
      {help?.failed && <>
        {!help.questionEs && <small>Traducción pendiente.</small>}
        {retry && <button onClick={() => retry(entry)}>Reintentar</button>}
      </>}
    </section>
  );
}
