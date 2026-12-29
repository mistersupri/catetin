/** Text of a PDF as lines, in reading order. The PDF reader is loaded only when a PDF is chosen. */
export async function pdfLines(data: ArrayBuffer): Promise<string[]> {
  const pdfjs = await import('pdfjs-dist');
  const worker = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  pdfjs.GlobalWorkerOptions.workerSrc = worker;
  let doc;
  try {
    doc = await pdfjs.getDocument({ data: new Uint8Array(data) }).promise;
  } catch (e) {
    if ((e as { name?: string }).name === 'PasswordException') throw new Error('PDF ini dikunci dengan kata sandi. Buka kuncinya dulu, lalu coba lagi.');
    throw new Error('Berkas ini tidak bisa dibaca sebagai PDF.');
  }
  const out: string[] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const content = await page.getTextContent();
    type Item = { str: string; x: number; y: number; w: number };
    const items: Item[] = [];
    for (const it of content.items) {
      if (!('str' in it) || !it.str.trim()) continue;
      items.push({ str: it.str, x: it.transform[4]!, y: it.transform[5]!, w: it.width });
    }
    items.sort((a, b) => b.y - a.y || a.x - b.x);
    // items within a few points of each other vertically belong to one line
    const rows: Item[][] = [];
    for (const it of items) {
      const row = rows[rows.length - 1];
      if (row && Math.abs(row[0]!.y - it.y) <= 3) row.push(it); else rows.push([it]);
    }
    for (const row of rows) {
      row.sort((a, b) => a.x - b.x);
      let line = '', end = row[0]!.x;
      for (const it of row) {
        const gap = it.x - end;
        line += line ? (gap > 8 ? '   ' : gap > 1.2 ? ' ' : '') + it.str : it.str;
        end = it.x + it.w;
      }
      out.push(line);
    }
    out.push('');
  }
  return out;
}
