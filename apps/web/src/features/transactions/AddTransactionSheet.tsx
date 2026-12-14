import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import type { QuickEntry, TransactionType } from '@catetin/core';
import { Button, ErrorNote, Field, Input, MoneyInput, Segmented, Select, Sheet, cx } from '../../components/kit';
import { api } from '../../lib/api';
import { todayStr } from '../../lib/format';
import { iconByName } from '../../lib/icons';
import { enqueueTransaction, isNetworkError } from '../../lib/offline';
import { useSession } from '../../lib/session';

export function AddTransactionSheet({ open, onClose, initial }: { open: boolean; onClose(): void; initial?: (QuickEntry & { captureId?: string }) | null }) {
  const { space } = useSession();
  const qc = useQueryClient();
  const wallets = useQuery({ queryKey: ['wallets', space.id], queryFn: () => api.wallets(space.id), enabled: open });
  const categories = useQuery({ queryKey: ['categories', space.id], queryFn: () => api.categories(space.id), enabled: open });

  const [type, setType] = useState<TransactionType>('expense');
  const [amount, setAmount] = useState(0);
  const [walletId, setWalletId] = useState('');
  const [toWalletId, setToWalletId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [date, setDate] = useState(todayStr());
  const [note, setNote] = useState('');

  const ws = wallets.data?.wallets ?? [];
  useEffect(() => {
    if (!walletId && ws[0]) setWalletId(ws[0].id);
  }, [ws, walletId]);
  // Wallets belong to a space: forget the selection when switching spaces.
  useEffect(() => { setWalletId(''); setToWalletId(''); setCategoryId(''); }, [space.id]);
  const idRef = useRef(crypto.randomUUID());
  const [captureId, setCaptureId] = useState<string | undefined>();
  useEffect(() => {
    if (open && initial) {
      setType(initial.type); setAmount(initial.amount); setCategoryId(initial.categoryId ?? ''); setNote(initial.note);
      if (initial.date) setDate(initial.date);
      setCaptureId(initial.captureId);
    } else if (open) setCaptureId(undefined);
  }, [open, initial]);

  const cats = (categories.data?.categories ?? []).filter((c) => c.type === type);
  const save = useMutation({
    networkMode: 'always', // must run offline so the entry can be queued
    mutationFn: async () => {
      const tx = {
        id: idRef.current, type, amount, walletId, toWalletId: type === 'transfer' ? toWalletId : null,
        categoryId: type === 'transfer' ? null : categoryId, note, date, captureId,
      };
      try {
        await api.createTransaction(space.id, tx);
      } catch (e) {
        // Offline: keep it on this device and send it automatically later.
        if (!isNetworkError(e)) throw e;
        enqueueTransaction(space.id, tx);
      }
    },
    onSuccess: async () => {
      idRef.current = crypto.randomUUID();
      setCaptureId(undefined);
      void qc.invalidateQueries(); // don't await: paused (offline) refetches never settle
      setType('expense'); setAmount(0); setNote(''); setCategoryId(''); setToWalletId(''); setDate(todayStr());
      onClose();
    },
  });

  const ready = amount > 0 && walletId && (type === 'transfer' ? toWalletId && toWalletId !== walletId : categoryId);
  return (
    <Sheet open={open} onClose={onClose} title="Catat transaksi">
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (ready) save.mutate(); }}>
        <Segmented<TransactionType>
          label="Jenis transaksi" value={type} onChange={(t) => { setType(t); setCategoryId(''); }}
          options={[{ value: 'expense', label: 'Pengeluaran' }, { value: 'income', label: 'Pemasukan' }, { value: 'transfer', label: 'Transfer' }]}
        />
        <Field label="Nominal">{(id) => <MoneyInput id={id} large autoFocus value={amount} onChange={setAmount} />}</Field>

        {type !== 'transfer' && (
          <fieldset>
            <legend className="mb-1.5 text-sm font-semibold">Kategori</legend>
            <div className="grid grid-cols-3 gap-2">
              {cats.map((c) => (
                <button
                  key={c.id} type="button" aria-pressed={categoryId === c.id} onClick={() => setCategoryId(c.id)}
                  className={cx('flex min-h-[72px] flex-col items-center justify-center gap-1.5 rounded-2xl border px-1 py-2 text-center text-xs font-semibold outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/40',
                    categoryId === c.id ? 'border-primary bg-secondary text-secondary-foreground' : 'bg-background hover:bg-muted')}
                >
                  {(() => { const I = iconByName(c.icon); return <I className="size-5 text-primary" aria-hidden />; })()}{c.name}
                </button>
              ))}
            </div>
          </fieldset>
        )}

        <div className="grid grid-cols-2 gap-3">
          <Field label={type === 'transfer' ? 'Dari dompet' : 'Dompet'}>
            {(id) => <Select id={id} value={walletId} onChange={(e) => setWalletId(e.target.value)}>{ws.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</Select>}
          </Field>
          {type === 'transfer' ? (
            <Field label="Ke dompet">
              {(id) => (
                <Select id={id} value={toWalletId} onChange={(e) => setToWalletId(e.target.value)}>
                  <option value="">Pilih…</option>
                  {ws.filter((w) => w.id !== walletId).map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                </Select>
              )}
            </Field>
          ) : (
            <Field label="Tanggal">{(id) => <Input id={id} type="date" value={date} onChange={(e) => setDate(e.target.value)} />}</Field>
          )}
        </div>
        {type === 'transfer' && <Field label="Tanggal">{(id) => <Input id={id} type="date" value={date} onChange={(e) => setDate(e.target.value)} />}</Field>}
        <Field label="Catatan (opsional)">{(id) => <Input id={id} value={note} maxLength={200} placeholder="Mis. makan siang bareng" onChange={(e) => setNote(e.target.value)} />}</Field>

        <ErrorNote error={save.error} />
        <Button type="submit" size="lg" shape="pill" className="w-full" disabled={!ready || save.isPending}>{save.isPending ? 'Menyimpan…' : 'Simpan'}</Button>
      </form>
    </Sheet>
  );
}
