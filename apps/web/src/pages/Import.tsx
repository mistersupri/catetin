import { FileUp } from 'lucide-react';
import { useRef, useState } from 'react';
import { Button, Card, IconTile, PageHeader } from '../components/kit';
import { GridImport } from '../features/import/GridImport';
import { StatementImport } from '../features/import/StatementImport';
import { readImportFile, type Loaded } from '../lib/readImportFile';

/**
 * Bring old transactions in: a CSV, an Excel ledger, bank e-statements (Jago, blu, BSI) and Bibit history.
 * A plain table goes through column matching; statements and ledgers go through wallet and category matching.
 */
export function ImportPage() {
  const [files, setFiles] = useState<Loaded[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const load = async (list: FileList | null) => {
    if (!list || list.length === 0) return;
    setBusy(true);
    const errs: string[] = [];
    const got: Loaded[] = [];
    for (const f of Array.from(list)) {
      try { got.push(await readImportFile(f)); } catch (e) { errs.push((e as Error).message); }
    }
    setErrors(errs);
    if (got.length > 0) {
      // a plain table is imported alone; statements and ledgers combine
      const grid = got.find((g) => g.kind === 'grid');
      setFiles((cur) => (grid && got.length === 1 ? [grid] : [...cur.filter((c) => c.kind !== 'grid'), ...got.filter((g) => g.kind !== 'grid')]));
      if (grid && got.length > 1) setErrors([...errs, `${grid.name}: tabel biasa diimpor sendiri, tidak digabung dengan e-statement.`]);
    }
    setBusy(false);
    if (input.current) input.current.value = '';
  };
  const pick = () => input.current?.click();
  const grid = files.length === 1 && files[0]!.kind === 'grid' ? files[0]! : null;

  return (
    <div className="space-y-4">
      {grid ? <GridImport grid={grid.grid} fileName={grid.name} onReplace={pick} /> : (
        <>
          <PageHeader title="Impor data" subtitle="Excel, CSV, e-statement bank dan riwayat Bibit" />
          {files.length === 0 && (
            <Card className="space-y-4">
              <div className="flex items-center gap-3">
                <IconTile icon={FileUp} />
                <div className="min-w-0 flex-1">
                  <p className="font-bold">Pilih berkas</p>
                  <p className="text-sm text-muted-foreground">Bisa lebih dari satu sekaligus. Didukung: Excel (.xlsx), CSV, PDF e-statement Jago, blu BCA Digital dan BSI, serta riwayat transaksi Bibit.</p>
                </div>
              </div>
              <Button size="lg" shape="pill" className="w-full" disabled={busy} onClick={pick}>{busy ? 'Membaca berkas…' : 'Pilih berkas'}</Button>
            </Card>
          )}
          {files.length > 0 && <StatementImport files={files} onRemove={(id) => setFiles((cur) => cur.filter((f) => f.id !== id))} onAdd={pick} />}
        </>
      )}
      <input ref={input} type="file" multiple accept=".csv,.tsv,.txt,.xlsx,.pdf,text/csv,text/plain,application/pdf,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" aria-label="Pilih berkas impor" className="sr-only" onChange={(e) => void load(e.target.files)} />
      {busy && files.length > 0 && <p className="text-center text-sm text-muted-foreground" role="status">Membaca berkas…</p>}
      {errors.map((e) => <p key={e} role="alert" className="text-sm font-semibold text-expense">{e}</p>)}
    </div>
  );
}
