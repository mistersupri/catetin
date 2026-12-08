import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { WalletType } from '@catetin/core';
import { Button, Card, EmptyState, ErrorNote, Field, Input, Money, MoneyInput, PageHeader, Select, Sheet, Spinner } from '../components/ui';
import { api } from '../lib/api';
import { formatRupiah } from '../lib/format';
import { useSession } from '../lib/session';

const TYPES: Record<WalletType, { label: string; icon: string }> = {
  cash: { label: 'Tunai', icon: '💵' }, bank: { label: 'Rekening bank', icon: '🏦' },
  ewallet: { label: 'E-wallet', icon: '📱' }, other: { label: 'Lainnya', icon: '👛' },
};

export function WalletsPage() {
  const { space } = useSession();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [type, setType] = useState<WalletType>('bank');
  const [balance, setBalance] = useState(0);
  const q = useQuery({ queryKey: ['wallets', space.id], queryFn: () => api.wallets(space.id) });
  const save = useMutation({
    mutationFn: () => api.createWallet(space.id, { name, type, initialBalance: balance }),
    onSuccess: async () => { await qc.invalidateQueries(); setOpen(false); setName(''); setBalance(0); },
  });
  const remove = useMutation({ mutationFn: (id: string) => api.deleteWallet(space.id, id), onSuccess: () => qc.invalidateQueries() });
  const wallets = q.data?.wallets ?? [];
  const total = wallets.reduce((s, w) => s + w.balance, 0);
  return (
    <div className="space-y-4">
      <PageHeader title="Dompet" subtitle={`${wallets.length} dompet di ${space.name}`} action={<Button size="sm" onClick={() => setOpen(true)}>+ Dompet</Button>} />
      {!q.data ? <Spinner /> : wallets.length === 0 ? (
        <Card><EmptyState icon="👛" title="Belum ada dompet" text="Tambahkan dompet untuk mulai mencatat." /></Card>
      ) : (
        <>
          <Card><p className="text-sm text-muted">Total saldo</p><p className="text-2xl font-extrabold"><Money value={total} /></p></Card>
          <ul className="space-y-3">
            {wallets.map((w) => (
              <li key={w.id}>
                <Card className="flex items-center gap-3" data-testid="wallet-row">
                  <span className="grid size-11 place-items-center rounded-xl bg-canvas text-xl" aria-hidden>{TYPES[w.type].icon}</span>
                  <div className="flex-1"><p className="font-bold">{w.name}</p><p className="text-xs text-muted">{TYPES[w.type].label}</p></div>
                  <p className="num font-bold">{formatRupiah(w.balance)}</p>
                  <button aria-label={`Hapus dompet ${w.name}`} onClick={() => remove.mutate(w.id)} className="grid size-9 place-items-center rounded-lg text-muted hover:bg-red-50 hover:text-red-600"><Trash2 size={16} /></button>
                </Card>
              </li>
            ))}
          </ul>
        </>
      )}
      <ErrorNote error={remove.error} />
      <Sheet open={open} onClose={() => setOpen(false)} title="Dompet baru">
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
          <Field label="Nama dompet">{(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} placeholder="Mis. BCA, GoPay" required />}</Field>
          <Field label="Jenis">{(id) => <Select id={id} value={type} onChange={(e) => setType(e.target.value as WalletType)}>{Object.entries(TYPES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</Select>}</Field>
          <Field label="Saldo awal">{(id) => <MoneyInput id={id} value={balance} onChange={setBalance} />}</Field>
          <ErrorNote error={save.error} />
          <Button type="submit" className="w-full" disabled={!name.trim() || save.isPending}>Simpan dompet</Button>
        </form>
      </Sheet>
    </div>
  );
}
