/**
 * A small .xlsx reader: just enough to get the cell values of each sheet, with no dependency.
 * An .xlsx is a zip of XML files. Needs `DecompressionStream` (browsers, Node 18+).
 */

export type Cell = string | number | null;
export interface Sheet { name: string; rows: Cell[][]; }

const td = new TextDecoder('utf-8');

async function inflate(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Reads the central directory of a zip and returns the files by name. Supports stored and deflated entries. */
async function unzip(buf: Uint8Array): Promise<Map<string, Uint8Array>> {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65_557); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('Bukan berkas Excel (.xlsx) yang valid');
  const count = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const out = new Map<string, Uint8Array>();
  for (let n = 0; n < count; n++) {
    if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('Berkas Excel rusak');
    const method = dv.getUint16(p + 10, true), size = dv.getUint32(p + 20, true);
    const nameLen = dv.getUint16(p + 28, true), extraLen = dv.getUint16(p + 30, true), commentLen = dv.getUint16(p + 32, true);
    const local = dv.getUint32(p + 42, true);
    const name = td.decode(buf.subarray(p + 46, p + 46 + nameLen));
    p += 46 + nameLen + extraLen + commentLen;
    if (!/\.(xml|rels)$/i.test(name) || size > 60_000_000) continue;
    const lnLen = dv.getUint16(local + 26, true), leLen = dv.getUint16(local + 28, true);
    const start = local + 30 + lnLen + leLen;
    const raw = buf.subarray(start, start + size);
    out.set(name, method === 0 ? raw : method === 8 ? await inflate(raw) : new Uint8Array());
  }
  return out;
}

const unescapeXml = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&amp;/g, '&');
const attr = (tag: string, name: string) => new RegExp(`\\b${name}="([^"]*)"`).exec(tag)?.[1];

function colIndex(ref: string): number {
  let n = 0;
  for (const ch of ref.replace(/[^A-Z]/gi, '').toUpperCase()) n = n * 26 + ch.charCodeAt(0) - 64;
  return n - 1;
}

/** Excel serial day -> ISO date (1900 date system). */
export function excelSerialToIso(serial: number): string {
  const ms = Math.round((serial - 25569) * 86_400_000);
  return new Date(ms).toISOString().slice(0, 10);
}

function textOf(xml: string): string {
  let out = '';
  for (const m of xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)) out += m[1];
  return unescapeXml(out);
}

const BUILTIN_DATE_FMT = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 45, 46, 47]);

/**
 * Sheets of a workbook. Cells that Excel formats as dates come back as ISO "YYYY-MM-DD" strings,
 * other numbers as numbers, text as strings, empty cells as null.
 */
export async function readXlsx(bytes: Uint8Array): Promise<Sheet[]> {
  const files = await unzip(bytes);
  const read = (name: string) => { const f = files.get(name); return f ? td.decode(f) : ''; };

  const shared: string[] = [];
  for (const m of read('xl/sharedStrings.xml').matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)) shared.push(textOf(m[1]!));

  // which cell styles are dates
  const customDate = new Set<number>();
  const styles = read('xl/styles.xml');
  for (const m of styles.matchAll(/<numFmt\b[^>]*>/g)) {
    const id = Number(attr(m[0], 'numFmtId')), code = attr(m[0], 'formatCode') ?? '';
    if (/[dmyh]/i.test(code.replace(/"[^"]*"|\[[^\]]*\]|\\./g, ''))) customDate.add(id);
  }
  const dateStyle: boolean[] = [];
  const xfs = /<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/.exec(styles)?.[1] ?? '';
  for (const m of xfs.matchAll(/<xf\b[^>]*?(?:\/>|>)/g)) {
    const id = Number(attr(m[0], 'numFmtId') ?? 0);
    dateStyle.push(BUILTIN_DATE_FMT.has(id) || customDate.has(id));
  }

  const rels = new Map<string, string>();
  for (const m of read('xl/_rels/workbook.xml.rels').matchAll(/<Relationship\b[^>]*>/g)) {
    const id = attr(m[0], 'Id'), target = attr(m[0], 'Target');
    if (id && target) rels.set(id, target.startsWith('/') ? target.slice(1) : `xl/${target}`);
  }

  const sheets: Sheet[] = [];
  for (const m of read('xl/workbook.xml').matchAll(/<sheet\b[^>]*>/g)) {
    const name = unescapeXml(attr(m[0], 'name') ?? '');
    const path = rels.get(attr(m[0], 'r:id') ?? '');
    if (!path || !files.has(path)) continue;
    const xml = read(path);
    const rows: Cell[][] = [];
    for (const rm of xml.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
      const rIdx = Number(attr(rm[1]!, 'r') ?? rows.length + 1) - 1;
      const cells: Cell[] = [];
      for (const cm of (rm[2] ?? '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const head = cm[1]!, body = cm[2] ?? '';
        const ref = attr(head, 'r');
        const idx = ref ? colIndex(ref) : cells.length;
        const type = attr(head, 't');
        const v = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1];
        let val: Cell = null;
        if (type === 's' && v !== undefined) val = shared[Number(v)] ?? null;
        else if (type === 'inlineStr') val = textOf(body);
        else if (type === 'str' || type === 'e') val = v !== undefined ? unescapeXml(v) : null;
        else if (type === 'b') val = v === '1' ? 'TRUE' : 'FALSE';
        else if (v !== undefined && v !== '') {
          const num = Number(v);
          val = Number.isFinite(num) ? (dateStyle[Number(attr(head, 's') ?? 0)] ? excelSerialToIso(num) : num) : v;
        }
        while (cells.length < idx) cells.push(null);
        cells[idx] = val;
      }
      while (rows.length < rIdx) rows.push([]);
      rows[rIdx] = cells;
    }
    sheets.push({ name, rows });
  }
  if (sheets.length === 0) throw new Error('Tidak ada lembar kerja di berkas ini');
  return sheets;
}
