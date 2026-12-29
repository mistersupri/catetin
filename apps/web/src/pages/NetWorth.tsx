import { useQuery } from '@tanstack/react-query';
import { ChevronRight, HandCoins, Landmark, TrendingUp, Wallet } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Card, IconTile, PageHeader, Spinner, usePrivacy } from '../components/kit';
import { api } from '../lib/api';
import { currentMonth, formatRupiah, todayStr } from '../lib/format';
import { WALLET_ICON } from '../lib/icons';
import { useSession } from '../lib/session';

/** Where the net worth number comes from: wallets and investments minus debts. */
export function NetWorthPage() {
  const { space } = useSession();
  const privacy = usePrivacy();
  const month = currentMonth();
  const dash = useQuery({ queryKey: ['dashboard', space.id, month], queryFn: () => api.dashboard(space.id, month, todayStr()) });
  const wallets = useQuery({ queryKey: ['wallets', space.id], queryFn: () => api.wallets(space.id) });
  const debts = useQuery({ queryKey: ['debts', space.id], queryFn: () => api.debts(space.id) });
  if (!dash.data || !wallets.data || !debts.data) return <Spinner />;
  const m = (v: number) => (privacy.hidden ? 'Rp ••••••' : formatRupiah(v));
  const walletTotal = wallets.data.wallets.reduce((n, w) => n + w.balance, 0);
  const invest = dash.data.portfolio.totalValue;
  const assets = walletTotal + invest;
  const owed = debts.data.totalHutang;
  const row = (to: string, icon: typeof Wallet, title: string, text: string, value: string, tid: string) => {
    const I = icon;
    return (
      <Link to={to} className="flex items-center gap-3 py-3 outline-none focus-visible:ring-3 focus-visible:ring-ring/40">
        <IconTile icon={I} />
        <div className="min-w-0 flex-1"><p className="truncate font-semibold">{title}</p><p className="truncate text-xs text-muted-foreground">{text}</p></div>
        <p className="num shrink-0 font-bold" data-testid={tid}>{value}</p>
        <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      </Link>
    );
  };
  return (
    <div className="space-y-4">
      <PageHeader title="Kekayaan bersih" subtitle="Aset dikurangi hutang" />
      <Card>
        <p className="text-sm text-muted-foreground">Kekayaan bersih</p>
        <p className="num text-3xl font-extrabold" data-testid="nw-total">{m(assets - owed)}</p>
        <p className="mt-1 text-sm text-muted-foreground">{m(assets)} aset dikurangi {m(owed)} hutang</p>
      </Card>
      <section aria-label="Aset">
        <h2 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted-foreground">Aset</h2>
        <Card className="divide-y py-1">
          {wallets.data.wallets.map((w) => <div key={w.id}>{row(`/dompet/${w.id}`, WALLET_ICON[w.type]!, w.name, 'Dompet', m(w.balance), 'nw-wallet')}</div>)}
          {row('/investasi', TrendingUp, 'Investasi', dash.data.portfolio.count ? `${dash.data.portfolio.count} aset` : 'Belum ada aset', m(invest), 'nw-invest')}
        </Card>
      </section>
      <section aria-label="Hutang">
        <h2 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted-foreground">Hutang</h2>
        <Card className="py-1">{row('/hutang', HandCoins, 'Hutang', 'Yang masih harus dibayar', m(owed), 'nw-debts')}</Card>
      </section>
      {debts.data.totalPiutang > 0 && (
        <Link to="/hutang" className="flex items-center gap-3 rounded-2xl bg-muted px-4 py-3 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/40">
          <Landmark className="size-5 shrink-0 text-primary" aria-hidden />
          <span className="min-w-0 flex-1">Piutang {m(debts.data.totalPiutang)} tidak dihitung sebagai aset sampai dibayar.</span>
          <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        </Link>
      )}
    </div>
  );
}
