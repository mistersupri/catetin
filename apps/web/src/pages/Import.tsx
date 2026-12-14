import { useMutation, useQuery } from '@tanstack/react-query';
import { FileSpreadsheet } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { guessMapping, parseCsv, rowsToDrafts, type CsvMapping } from '@catetin/core';
import { Button, Card, ErrorNote, Field, IconTile, Money, PageHeader, Segmented, Select } from '../components/kit';
import { api } from '../lib/api';
import { dateLabel } from '../lib/format';
import { useSession } from '../lib/session';

const MAX_ROWS = 2000;
const NONE = '-1';

/** Bring old transactions in from a CSV export (bank statement, e-wallet, spreadsheet). Rows arrive without a category. */
export function ImportPage() {
  const { space } = useSession();
  const wallets = useQuery({ queryKey: ['wallets', space.id], queryFn: () => api.wallets(space.id) });
  const [walletId, setWalletId] = useState('');
  const [fileName, setFileName] = useState('');
  const [grid, setGrid] = useState<string[][] | null>(null);
  const [map, setMap] = useState<CsvMapping | null>(null);
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);

  const header = grid?.[0] ?? [];
  const body = useMemo(() => grid?.slice(1) ?? [], [grid]);
  const result = useMemo(() => (map ? rowsToDrafts(body, map) : null), [body, map]);
  const wid = walletId || wallets.data?.wallets[0]?.id || '';

  const load = async (f: File | undefined) => {
    setError('');
    if (!f) return;
    if (f.size > 2_000_000) { setError('Berkas terlalu besar (maksimal 2 MB).'); return; }
    const rows = parseCsv(await f.text());
    if (rows.length < 2) { setError('Isi berkas kosong atau bukan CSV. Simpan dari Excel dengan "Simpan sebagai CSV".'); return; }
    setFileName(f.name); setGrid(rows); setMap(guessMapping(rows[0]!));
  };
  const send = useMutation({ mutationFn: () => api.importRows(space.id, { walletId: wid, rows: result!.drafts }) });

  const col = (label: string, key: 'date' | 'description' | 'amount' | 'expense' | 'income', optional = false) => (
    <Field label={label}>
      {(id) => (
        <Select id={id} value={String(map![key] ?? NONE)} onChange={(e) => setMap({ ...map!, [key]: e.target.value === NONE ? null : Number(e.target.value) })}>
          {optional && <option value={NONE}>Tidak dipakai</option>}
          {header.map((h, i) => <option key={i} value={String(i)}>{h || `Kolom ${i + 1}`}</option>)}
        </Select>
      )}
    </Field>
  );

  if (send.data) {
    return (
      <div className="space-y-4">
        <PageHeader title="Impor selesai" />
        <Card className="space-y-2" data-testid="import-done">
          <p className="text-lg font-bold">{send.data.added} transaksi masuk</p>
          {send.data.duplicates > 0 && <p className="text-sm text-muted-foreground">{send.data.duplicates} baris dilewati karena sudah pernah diimpor.</p>}
          <p className="text-sm text-muted-foreground">Transaksi impor belum punya kategori, jadi belum masuk laporan per kategori dan anggaran.</p>
          <Link to="/beri-kategori"><Button shape="pill" className="mt-2 w-full">Beri kategori sekarang</Button></Link>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader title="Impor data" subtitle="Masukkan transaksi lama dari berkas CSV" />
      <Card className="space-y-4">
        <div className="flex items-center gap-3">
          <IconTile icon={FileSpreadsheet} />
          <div className="min-w-0 flex-1"><p className="font-bold">Excel / CSV</p><p className="text-sm text-muted-foreground">Mutasi rekening, e-wallet, atau catatan lamamu. Dari Excel, simpan sebagai CSV dulu.</p></div>
        </div>
        <Field label="Masuk ke dompet">{(id) => <Select id={id} value={wid} onChange={(e) => setWalletId(e.target.value)}>{(wallets.data?.wallets ?? []).map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</Select>}</Field>
        <input ref={input} type="file" accept=".csv,.tsv,.txt,text/csv,text/plain" aria-label="Pilih berkas CSV" className="sr-only" onChange={(e) => void load(e.target.files?.[0])} />
        <Button variant="secondary" shape="pill" className="w-full" onClick={() => input.current?.click()}>{fileName ? `Ganti berkas (${fileName})` : 'Pilih berkas'}</Button>
        {error && <p role="alert" className="text-sm font-semibold text-expense">{error}</p>}
      </Card>

      {map && result && (
        <>
          <Card className="space-y-3">
            <h2 className="font-bold">Cocokkan kolom</h2>
            {col('Tanggal', 'date')}
            {col('Keterangan', 'description', true)}
            <Segmented<CsvMapping['amountMode']> label="Bentuk nominal" value={map.amountMode} onChange={(v) => setMap({ ...map, amountMode: v })} options={[{ value: 'signed', label: 'Satu kolom' }, { value: 'split', label: 'Debit & kredit' }]} />
            {map.amountMode === 'signed' ? (
              <>
                {col('Nominal', 'amount')}
                <label className="flex cursor-pointer items-center gap-2 text-sm"><input type="checkbox" checked={map.positiveIsExpense} onChange={(e) => setMap({ ...map, positiveIsExpense: e.target.checked })} className="size-4" />Angka positif berarti pengeluaran</label>
              </>
            ) : (<>{col('Kolom pengeluaran (debit)', 'expense', true)}{col('Kolom pemasukan (kredit)', 'income', true)}</>)}
          </Card>
          <Card>
            <h2 className="mb-2 font-bold">Pratinjau</h2>
            <p className="mb-2 text-sm text-muted-foreground" data-testid="import-summary">{result.drafts.length} baris siap{result.skipped > 0 ? `, ${result.skipped} dilewati (tanggal atau nominal tidak terbaca)` : ''}.</p>
            <ul className="divide-y divide-border" aria-label="Pratinjau impor">
              {result.drafts.slice(0, 5).map((d, i) => (
                <li key={i} className="flex items-center gap-3 py-2.5">
                  <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{d.note || (d.type === 'income' ? 'Pemasukan' : 'Pengeluaran')}</p><p className="text-xs text-muted-foreground">{dateLabel(d.date)}</p></div>
                  <Money value={d.type === 'income' ? d.amount : -d.amount} tone={d.type === 'income' ? 'income' : 'expense'} />
                </li>
              ))}
            </ul>
            {result.drafts.length > MAX_ROWS && <p role="alert" className="mt-2 text-sm font-semibold text-expense">Maksimal {MAX_ROWS} baris sekali impor. Pecah berkasmu.</p>}
            <ErrorNote error={send.error} />
            <Button size="lg" shape="pill" className="mt-3 w-full" disabled={result.drafts.length === 0 || result.drafts.length > MAX_ROWS || !wid || send.isPending} onClick={() => send.mutate()}>Impor {result.drafts.length} transaksi</Button>
          </Card>
        </>
      )}
    </div>
  );
}
