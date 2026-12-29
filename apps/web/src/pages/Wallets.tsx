import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Trash2, Wallet } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { WalletType } from '@catetin/core';
import { Button, Card, EmptyState, ErrorNote, IconTile, Field, Input, Money, MoneyInput, PageHeader, Select, Sheet, Spinner } from '../components/kit';
import { api } from '../lib/api';
import { formatRupiah } from '../lib/format';
import { WALLET_ICON } from '../lib/icons';
import { useSession } from '../lib/session';

const TYPES: Record<WalletType, { label: string }> = {
  cash: { label: 'Tunai' }, bank: { label: 'Rekening bank' },
  ewallet: { label: 'E-wallet' }, other: { label: 'Lainnya' },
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
      <PageHeader title="Dompet" subtitle={`${wallets.length} dompet di ${space.name}`} action={<Button size="sm" variant="secondary" shape="pill" onClick={() => setOpen(true)}>+ Dompet</Button>} />
      {!q.data ? <Spinner /> : wallets.length === 0 ? (
        <Card><EmptyState icon={Wallet} title="Belum ada dompet" text="Tambahkan dompet untuk mulai mencatat." /></Card>
      ) : (
        <>
          <Card><p className="text-sm text-muted-foreground">Total saldo</p><p className="text-2xl font-extrabold"><Money value={total} /></p></Card>
          <ul className="space-y-3">
            {wallets.map((w) => (
              <li key={w.id}>
                <Card className="flex items-center gap-3" data-testid="wallet-row">
                  <Link to={`/dompet/${w.id}`} className="flex min-w-0 flex-1 items-center gap-3 rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/40">
                    <IconTile icon={WALLET_ICON[w.type]!} />
                    <div className="min-w-0 flex-1"><p className="truncate font-bold">{w.name}</p><p className="text-xs text-muted-foreground">{TYPES[w.type].label}</p></div>
                    <p className="num font-bold">{formatRupiah(w.balance)}</p>
                  </Link>
                  <button aria-label={`Hapus dompet ${w.name}`} onClick={() => remove.mutate(w.id)} className="grid size-9 shrink-0 place-items-center rounded-lg text-muted-foreground hover:hover:bg-destructive/10 hover:text-destructive"><Trash2 size={16} /></button>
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
          <Button type="submit" size="lg" shape="pill" className="w-full" disabled={!name.trim() || save.isPending}>Simpan dompet</Button>
        </form>
      </Sheet>
    </div>
  );
}
