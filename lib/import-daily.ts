import { pageText, parseYear } from './daily';

export async function importDaily(file: File, progress: (percent: number) => void) {
  if (file.size > 16_000_000) throw Error('Usa la edición de texto en español de 2027, de menos de 16 MB.');
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url).toString();
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false });
  try {
    const pdf = await task.promise;
    if (pdf.numPages > 250) throw Error('Selecciona la edición en español de 2027.');
    let raw = '';
    for (let n = 1; n <= pdf.numPages; n++) {
      const page = await pdf.getPage(n);
      raw += pageText((await page.getTextContent()).items) + '\n';
      page.cleanup();
      progress(Math.round(100 * n / pdf.numPages));
    }
    return parseYear(raw);
  } finally { await task.destroy(); }
}
