import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Button, ErrorNote, Field, Input, MoneyInput, Select, Sheet, TagInput } from '../../components/kit';
import { api } from '../../lib/api';
import { formatRupiah, todayStr } from '../../lib/format';
import { useSession } from '../../lib/session';

/** Splits a bill equally. My share becomes an expense; every friend's share becomes a piutang. */
export function SplitBillSheet({ open, onClose }: { open: boolean; onClose(): void }) {
  const { space } = useSession();
  const qc = useQueryClient();
  const [total, setTotal] = useState(0);
  const [tags, setTags] = useState<string[]>([]);
  const [draft, setDraft] = useState('');
  const [note, setNote] = useState('');
  const [walletId, setWalletId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const wallets = useQuery({ queryKey: ['wallets', space.id], queryFn: () => api.wallets(space.id), enabled: open });
  const cats = useQuery({ queryKey: ['categories', space.id], queryFn: () => api.categories(space.id), enabled: open });
  // what is still being typed counts as a name, so pressing Simpan right after typing loses nothing
  const names = [...tags, ...draft.split(/[,;]/).map((n) => n.trim()).filter(Boolean)].filter((n, i, a) => a.findIndex((m) => m.toLowerCase() === n.toLowerCase()) === i);
  const people = names.length + 1;
  const share = Math.floor(total / people);
  const myShare = total - share * names.length; // remainder rounds onto me, so shares sum exactly to the total
  const wid = walletId || wallets.data?.wallets[0]?.id || '';
  const expenseCats = (cats.data?.categories ?? []).filter((c) => c.type === 'expense');
  const cid = categoryId || expenseCats.find((c) => c.name === 'Makan & Minum')?.id || '';

  const save = useMutation({
    mutationFn: async () => {
      await api.createTransaction(space.id, { type: 'expense', amount: myShare, walletId: wid, categoryId: cid, note: note || 'Split bill', date: todayStr() });
      for (const person of names) await api.createDebt(space.id, { kind: 'piutang', person, amount: share, note: note || 'Split bill' });
    },
    onSuccess: async () => { await qc.invalidateQueries(); setTotal(0); setTags([]); setDraft(''); setNote(''); onClose(); },
  });
  const ok = total > 0 && names.length > 0 && share > 0 && wid && cid;

  return (
    <Sheet open={open} onClose={onClose} title="Split bill">
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (ok) save.mutate(); }}>
        <Field label="Total tagihan (yang kamu bayar)">{(id) => <MoneyInput id={id} large autoFocus value={total} onChange={setTotal} />}</Field>
        <Field label="Teman yang ikut" hint="Ketik nama lalu tekan Enter atau koma. Bagian mereka dicatat sebagai piutang.">
          {(id) => <TagInput id={id} tags={tags} onTags={setTags} draft={draft} onDraft={setDraft} placeholder="Andi, Budi, Citra" />}
        </Field>
        <Field label="Catatan (opsional)">{(id) => <Input id={id} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Mis. makan malam" />}</Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Dompet">{(id) => <Select id={id} value={wid} onChange={(e) => setWalletId(e.target.value)}>{wallets.data?.wallets.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</Select>}</Field>
          <Field label="Kategori">{(id) => <Select id={id} value={cid} onChange={(e) => setCategoryId(e.target.value)}>{expenseCats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>}</Field>
        </div>
        {total > 0 && names.length > 0 && (
          <div className="rounded-2xl bg-secondary p-4 text-sm" data-testid="split-summary">
            <p><b>{people} orang</b> · masing-masing <b className="num">{formatRupiah(share)}</b></p>
            <p className="mt-1 text-muted-foreground">Bagianmu {formatRupiah(myShare)} dicatat sebagai pengeluaran. {names.length} teman berutang total {formatRupiah(share * names.length)}.</p>
          </div>
        )}
        <ErrorNote error={save.error} />
        <Button type="submit" size="lg" shape="pill" className="w-full" disabled={!ok || save.isPending}>Simpan</Button>
      </form>
    </Sheet>
  );
}
