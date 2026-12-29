import { useQuery } from '@tanstack/react-query';
import { BellRing, ChevronRight, Flame, Inbox, Receipt, TrendingUp } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAddTransaction } from '../components/Layout';
import { Button, Card, EmptyState, IconTile, Money, ProgressBar, Spinner, usePrivacy } from '../components/kit';
import { NetWorthCard } from '../features/dashboard/NetWorthCard';
import { SafeToSpendCard } from '../features/dashboard/SafeToSpendCard';
import { WalletCarousel } from '../features/dashboard/WalletCarousel';
import { GoalRings } from '../features/goals/GoalRings';
import { TransactionRow } from '../features/transactions/TransactionRow';
import { api } from '../lib/api';
import { iconByName } from '../lib/icons';
import { currentMonth, formatRupiah, monthLabel, percent, todayStr } from '../lib/format';
import { useSession } from '../lib/session';

const SectionHead = ({ title, to, cta }: { title: string; to: string; cta: string }) => (
  <div className="mb-3 flex items-center justify-between">
    <h2 className="text-base font-bold">{title}</h2>
    <Link to={to} className="flex items-center gap-0.5 rounded-md text-sm font-semibold text-primary outline-none focus-visible:ring-3 focus-visible:ring-ring/40">{cta}<ChevronRight className="size-4" aria-hidden /></Link>
  </div>
);

export function DashboardPage() {
  const { user, space } = useSession();
  const month = currentMonth();
  const q = useQuery({ queryKey: ['dashboard', space.id, month], queryFn: () => api.dashboard(space.id, month, todayStr()) });
  const inbox = useQuery({ queryKey: ['capture-counts', space.id], queryFn: () => api.captureCounts(space.id) });
  const unc = useQuery({ queryKey: ['uncategorized', space.id], queryFn: () => api.uncategorized(space.id) });
  const reminders = useQuery({ queryKey: ['reminders', space.id], queryFn: () => api.reminders(space.id) });
  const wallets = useQuery({ queryKey: ['wallets', space.id], queryFn: () => api.wallets(space.id) });
  const debts = useQuery({ queryKey: ['debts', space.id], queryFn: () => api.debts(space.id) });
  const add = useAddTransaction();
  const privacy = usePrivacy();
  if (q.isLoading || !q.data) return <Spinner />;
  const d = q.data;
  const ratio = d.budget.total ? d.budget.spent / d.budget.total : 0;
  const mask = (v: number) => (privacy.hidden ? 'Rp ••••••' : formatRupiah(v));

  return (
    <div className="space-y-5">
      <section aria-label="Pengeluaran bulan ini">
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <p>Hai {user.name.split(' ')[0]} · pengeluaran {monthLabel(month).split(' ')[0]}</p>
          <button onClick={privacy.toggle} aria-label={privacy.hidden ? 'Tampilkan nominal' : 'Sembunyikan nominal'} className="grid size-9 shrink-0 place-items-center rounded-full outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/40">
            <privacy.Icon className="size-5" aria-hidden />
          </button>
        </div>
        <div className="mt-1 flex items-start justify-between gap-3">
          <p className="num text-[40px] font-extrabold leading-none tracking-tight" data-testid="month-expense">{mask(d.expense)}</p>
          <Link to="/streak" data-testid="streak" title="Hari berturut-turut kamu mencatat" className="mt-1 inline-flex shrink-0 items-center gap-1.5 rounded-full bg-muted px-3 py-1.5 text-sm font-bold text-warning outline-none focus-visible:ring-3 focus-visible:ring-ring/40">
            <Flame className="size-4" aria-hidden />{d.streak} hari
          </Link>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl bg-muted p-3.5 text-sm">
          <Link to="/transaksi" className="-m-1.5 rounded-xl p-1.5 outline-none hover:bg-background/60 focus-visible:ring-3 focus-visible:ring-ring/40"><p className="text-muted-foreground">Hari ini</p><p className="num mt-0.5 font-bold" data-testid="today-expense">{mask(d.todayExpense)}</p></Link>
          <Link to="/dompet" className="-m-1.5 rounded-xl p-1.5 outline-none hover:bg-background/60 focus-visible:ring-3 focus-visible:ring-ring/40"><p className="text-muted-foreground">Total saldo</p><p className="num mt-0.5 font-bold" data-testid="total-balance">{mask(d.totalBalance)}</p></Link>
          <Link to="/anggaran" className="-m-1.5 rounded-xl p-1.5 outline-none hover:bg-background/60 focus-visible:ring-3 focus-visible:ring-ring/40">
            <p className="text-muted-foreground">Sisa anggaran</p>
            {d.budget.count === 0
              ? <span className="mt-0.5 block font-bold text-primary">Buat</span>
              : <p className="num mt-0.5 font-bold">{mask(d.budget.remaining)}</p>}
          </Link>
        </div>
      </section>

      <NetWorthCard assets={d.netWorth} debts={debts.data?.totalHutang ?? 0} walletCount={wallets.data?.wallets.length ?? 0} cashflow={d.income - d.expense} />
      <WalletCarousel wallets={wallets.data?.wallets ?? []} />
      <SafeToSpendCard balance={d.totalBalance} reminders={reminders.data?.items ?? []} />

      {!!inbox.data?.pending && (
        <Link to="/kotak-masuk" data-testid="inbox-card" className="flex items-center gap-3 rounded-2xl bg-secondary px-4 py-3 text-secondary-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/40">
          <Inbox size={20} className="shrink-0" aria-hidden />
          <span className="min-w-0 flex-1 text-sm font-semibold">{inbox.data.pending} pembayaran terbaca otomatis, menunggu kamu catat</span>
          <ChevronRight size={18} className="shrink-0" aria-hidden />
        </Link>
      )}

      {!!unc.data?.count && (
        <Link to="/beri-kategori" data-testid="uncategorized-card" className="flex items-center gap-3 rounded-2xl border border-warning/30 px-4 py-3 outline-none focus-visible:ring-3 focus-visible:ring-ring/40">
          <span className="grid size-7 shrink-0 place-items-center rounded-full border-2 border-warning text-xs font-extrabold text-warning" aria-hidden>{unc.data.count}</span>
          <span className="min-w-0 flex-1 text-sm">belum berkategori · <b className="num">{formatRupiah(unc.data.total)}</b></span>
          <span className="shrink-0 text-sm font-bold text-primary">Atur</span>
        </Link>
      )}

      {!!reminders.data?.dueCount && (() => {
        const due = reminders.data.items.filter((i) => i.status !== 'later');
        const first = due[0]!;
        return (
          <Link to="/pengingat" data-testid="reminder-card" className="flex items-center gap-3 rounded-2xl bg-warning/10 px-4 py-3 outline-none focus-visible:ring-3 focus-visible:ring-ring/40">
            <BellRing size={20} className="shrink-0 text-warning" aria-hidden />
            <span className="min-w-0 flex-1 text-sm"><span className="block font-semibold">{due.length === 1 ? first.title : `${due.length} pengingat jatuh tempo`}</span><span className="block truncate text-muted-foreground">{first.status === 'overdue' ? `Terlambat ${-first.daysLeft} hari` : first.status === 'today' ? 'Hari ini' : `${first.daysLeft} hari lagi`}{due.length > 1 ? ` · ${first.title}` : ''}</span></span>
            <ChevronRight size={18} className="shrink-0 text-muted-foreground" aria-hidden />
          </Link>
        );
      })()}

      <div className="grid grid-cols-2 gap-3">
        <Link to="/laporan" className="rounded-2xl outline-none focus-visible:ring-3 focus-visible:ring-ring/40"><Card className="h-full"><p className="text-xs font-semibold text-muted-foreground">Pemasukan bulan ini</p><p className="mt-1 text-lg font-extrabold"><Money value={d.income} tone="income" /></p></Card></Link>
        <Link to="/space" className="rounded-2xl outline-none focus-visible:ring-3 focus-visible:ring-ring/40"><Card className="h-full"><p className="text-xs font-semibold text-muted-foreground">Space</p><p className="mt-1 truncate text-lg font-extrabold">{space.name}</p><p className="text-xs text-muted-foreground">{d.memberCount} anggota</p></Card></Link>
      </div>

      <Card>
        <SectionHead title="Anggaran bulan ini" to="/anggaran" cta="Kelola" />
        {d.budget.count === 0 ? (
          <p className="text-sm text-muted-foreground">Belum ada anggaran. <Link to="/anggaran" className="font-bold text-primary">Buat anggaran</Link> agar tahu saat belanja hampir melewati batas.</p>
        ) : (
          <>
            <div className="mb-2 flex justify-between text-sm"><span className="num">{formatRupiah(d.budget.spent)} <span className="text-muted-foreground">dari {formatRupiah(d.budget.total)}</span></span><span className="font-bold">{Math.round(ratio * 100)}%</span></div>
            <ProgressBar ratio={ratio} level={ratio > 1 ? 'over' : ratio >= 0.8 ? 'warning' : 'ok'} label="Pemakaian anggaran" />
            {d.budget.overCount > 0 && <p className="mt-2 text-sm font-semibold text-expense">{d.budget.overCount} kategori melebihi batas</p>}
          </>
        )}
      </Card>

      <Card>
        <SectionHead title="Investasi" to="/investasi" cta="Portofolio" />
        {d.portfolio.count === 0 ? (
          <div className="flex items-center gap-3">
            <IconTile icon={TrendingUp} />
            <p className="text-sm text-muted-foreground">Pantau emas, saham, dan reksadana. <Link to="/investasi" className="font-bold text-primary">Tambah aset</Link></p>
          </div>
        ) : (
          <div className="flex items-end justify-between">
            <p className="num text-xl font-extrabold">{mask(d.portfolio.totalValue)}</p>
            <p className="text-sm font-bold"><Money value={d.portfolio.totalPnl} tone="auto" /> <span className={d.portfolio.totalPnl >= 0 ? 'text-income' : 'text-expense'}>({percent(d.portfolio.totalPnlPct)})</span></p>
          </div>
        )}
      </Card>

      {d.goals.length > 0 && (
        <Card>
          <SectionHead title="Tujuan keuangan" to="/tujuan" cta="Semua" />
          <GoalRings goals={d.goals} />
        </Card>
      )}

      <Card>
        <SectionHead title="Transaksi terakhir" to="/transaksi" cta="Semua" />
        {d.recent.length === 0 ? (
          <EmptyState icon={Receipt} title="Belum ada transaksi" text="Catat pemasukan atau pengeluaran pertamamu." action={<Button shape="pill" onClick={add}>Catat transaksi</Button>} />
        ) : (
          <ul className="divide-y">{d.recent.map((t) => <TransactionRow key={t.id} tx={t} />)}</ul>
        )}
      </Card>
    </div>
  );
}
