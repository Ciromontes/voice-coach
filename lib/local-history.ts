import type { LanguageReview, SubtitleEntry } from '@/types/session';

export interface PracticeRecord {
  id: string;
  started: number;
  voice: string;
  level: string;
  suggest: boolean;
  entries: SubtitleEntry[];
  feedback: LanguageReview | null;
}

export type PracticeSummary = Omit<PracticeRecord, 'entries' | 'feedback'> & {
  title: string;
  clips: number;
};

let connection: Promise<IDBDatabase> | undefined;

function openDatabase() {
  if (!connection) {
    connection = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('voice-coach-history', 1);
      request.onupgradeneeded = () => {
        for (const name of ['sessions', 'summaries']) {
          request.result.createObjectStore(name, { keyPath: 'id' });
        }
      };
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => { db.close(); connection = undefined; };
        resolve(db);
      };
    });
  }
  return connection;
}

async function transaction<T>(mode: IDBTransactionMode, run: (tx: IDBTransaction) => IDBRequest<T>) {
  const db = await openDatabase();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(['sessions', 'summaries'], mode);
    tx.onabort = () => reject(tx.error);
    try {
      const request = run(tx);
      tx.oncomplete = () => resolve(request.result);
    } catch (error) {
      tx.abort();
      reject(error);
    }
  });
}

export function savePractice(record: PracticeRecord) {
  const { entries, feedback, ...meta } = record;
  const title = entries[0]?.sourceText || entries.find(e => e.speaker === 'coach')?.text || entries[0]?.text || 'Práctica';
  const summary: PracticeSummary = {
    ...meta, title: title.trim().replace(/\s+/g, ' ').slice(0, 110),
    clips: entries.filter(e => e.audio).length,
  };
  return transaction('readwrite', tx => {
    tx.objectStore('sessions').put(record);
    return tx.objectStore('summaries').put(summary);
  });
}

export async function listPractices() {
  const rows = await transaction<PracticeSummary[]>('readonly', tx => tx.objectStore('summaries').getAll());
  return rows.sort((a, b) => b.started - a.started);
}

export function readPractice(id: string) {
  return transaction<PracticeRecord | undefined>('readonly', tx => tx.objectStore('sessions').get(id));
}

export function deletePractice(id: string) {
  return transaction('readwrite', tx => {
    tx.objectStore('sessions').delete(id);
    return tx.objectStore('summaries').delete(id);
  });
}
