import { useQuery } from '@tanstack/react-query';
import { ChevronLeft } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { Card, EmptyState, IconTile, Money, PageHeader, Spinner, usePrivacy } from '../components/kit';
import { TransactionRow } from '../features/transactions/TransactionRow';
import { api } from '../lib/api';
import { dateLabel, formatRupiah } from '../lib/format';
import { WALLET_ICON } from '../lib/icons';
import { useSession } from '../lib/session';
import { Receipt } from 'lucide-react';

const LABEL = { cash: 'Tunai', bank: 'Rekening bank', ewallet: 'E-wallet', other: 'Lainnya' } as const;

/** One wallet: its balance and what moved through it. */
export function WalletDetailPage() {
  const { id = '' } = useParams();
  const { space } = useSession();
  const privacy = usePrivacy();
  const wallets = useQuery({ queryKey: ['wallets', space.id], queryFn: () => api.wallets(space.id) });
  const txs = useQuery({ queryKey: ['transactions', space.id, 'wallet', id], queryFn: () => api.transactions(space.id, { walletId: id, limit: 200 }) });
  const w = wallets.data?.wallets.find((x) => x.id === id);
  if (!wallets.data || txs.isLoading) return <Spinner />;
  if (!w) return <Card><EmptyState icon={Receipt} title="Dompet tidak ditemukan" text="Mungkin sudah dihapus." action={<Link to="/dompet" className="font-bold text-primary">Ke daftar dompet</Link>} /></Card>;
  const list = txs.data?.transactions ?? [];
  const groups = list.reduce<Array<{ date: string; items: typeof list }>>((acc, t) => {
    const g = acc.find((x) => x.date === t.date);
    if (g) g.items.push(t); else acc.push({ date: t.date, items: [t] });
    return acc;
  }, []);
  const I = WALLET_ICON[w.type]!;
  return (
    <div className="space-y-4">
      <Link to="/dompet" className="inline-flex items-center gap-1 text-sm font-semibold text-muted-foreground"><ChevronLeft className="size-4" aria-hidden />Semua dompet</Link>
      <PageHeader title={w.name} subtitle={LABEL[w.type]} />
      <Card className="flex items-center gap-3" data-testid="wallet-detail">
        <IconTile icon={I} className="size-12" />
        <div className="min-w-0 flex-1"><p className="text-sm text-muted-foreground">Saldo</p><p className="num text-2xl font-extrabold" data-testid="wallet-balance">{privacy.hidden ? 'Rp ••••••' : formatRupiah(w.balance)}</p></div>
      </Card>
      {groups.length === 0 ? (
        <Card><EmptyState icon={Receipt} title="Belum ada transaksi" text="Catatan yang memakai dompet ini muncul di sini." /></Card>
      ) : groups.map((g) => (
        <section key={g.date} aria-label={dateLabel(g.date)}>
          <div className="mb-1 flex items-center justify-between text-sm font-semibold text-muted-foreground"><h2>{dateLabel(g.date)}</h2><Money value={g.items.reduce((n, t) => n + (t.type === 'transfer' ? (t.walletId === id ? -t.amount : t.amount) : t.type === 'income' ? t.amount : -t.amount), 0)} tone="auto" /></div>
          <Card className="py-1"><ul className="divide-y">{g.items.map((t) => <TransactionRow key={t.id} tx={t} />)}</ul></Card>
        </section>
      ))}
      {list.length >= 200 && <p className="text-center text-xs text-muted-foreground">Menampilkan 200 transaksi terbaru. Lihat semuanya di halaman Transaksi.</p>}
    </div>
  );
}
