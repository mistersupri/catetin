import { useQuery } from '@tanstack/react-query';
import { ArrowLeftRight, Bell, BellRing, ChevronRight, Flame, Inbox, Plus, Receipt, TrendingUp } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { SpaceSwitcher, useAddTransaction, useAddTransfer } from '../components/Layout';
import { Avatar, useAvatar } from '../components/Avatar';
import { AvatarPicker } from '../components/AvatarPicker';
import { SnapCarousel } from '../components/SnapCarousel';
import { RateTicker } from '../features/fx/RateTicker';
import { Button, Card, EmptyState, IconTile, Money, Spinner, usePrivacy } from '../components/kit';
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
  const transfer = useAddTransfer();
  const [picking, setPicking] = useState(false);
  const [avatar, setAvatar] = useAvatar(user.id);
  const privacy = usePrivacy();
  if (q.isLoading || !q.data) return <Spinner />;
  const d = q.data;
  const ratio = d.budget.total ? d.budget.spent / d.budget.total : 0;
  const mask = (v: number) => (privacy.hidden ? 'Rp ••••••' : formatRupiah(v));

  const budgetSlide = (
    <Link to="/anggaran" data-testid="budget-slide" className="glass-dark block h-full rounded-3xl p-5 text-white outline-none focus-visible:ring-2 focus-visible:ring-white/70">
      <div className="flex items-start justify-between gap-3"><h2 className="text-base font-bold">Anggaran {monthLabel(month).split(' ')[0]}</h2>{d.budget.count > 0 && <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-bold">{Math.round(ratio * 100)}%</span>}</div>
      {d.budget.count === 0 ? (
        <p className="mt-3 text-sm text-white/75">Belum ada anggaran. Buat satu supaya tahu saat belanja hampir melewati batas.</p>
      ) : (
        <>
          <p className="num mt-2 text-[28px] font-extrabold leading-none tracking-tight">{mask(d.budget.remaining)}</p>
          <p className="mt-1 text-sm text-white/70">tersisa dari {mask(d.budget.total)}</p>
          <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/20" role="progressbar" aria-label="Pemakaian anggaran" aria-valuenow={Math.round(Math.min(1, ratio) * 100)} aria-valuemin={0} aria-valuemax={100}>
            <div className={`h-full rounded-full ${ratio > 1 ? 'bg-rose-400' : ratio >= 0.8 ? 'bg-amber-300' : 'bg-sky-300'}`} style={{ width: `${Math.min(100, ratio * 100)}%` }} />
          </div>
          {d.budget.overCount > 0 && <p className="mt-2 text-xs font-semibold text-rose-200">{d.budget.overCount} kategori melebihi batas</p>}
        </>
      )}
    </Link>
  );

  return (
    <div>
      <section aria-label="Ringkasan" className="hero-bg relative -mx-5 overflow-hidden rounded-b-[2rem] px-5 pb-6 pt-safe text-white md:mx-0 md:mt-4 md:rounded-[2rem]">
        <div className="flex items-center gap-2.5">
          <button onClick={() => setPicking(true)} aria-label="Ganti avatar" data-testid="avatar-button" className="rounded-full outline-none ring-2 ring-white/70 transition active:scale-95 focus-visible:ring-4"><Avatar id={avatar} className="size-11" /></button>
          <Link to="/streak" data-testid="streak" title="Hari berturut-turut kamu mencatat" className="glass-dark inline-flex h-11 items-center gap-1.5 rounded-full px-3.5 text-sm font-bold outline-none focus-visible:ring-2 focus-visible:ring-white/70">
            <Flame className="size-4 text-amber-300" aria-hidden />{d.streak} hari
          </Link>
          <span className="flex-1" />
          <Link to="/kurs" aria-label="Konversi mata uang" className="glass-dark grid size-11 place-items-center rounded-full outline-none transition active:scale-90 focus-visible:ring-2 focus-visible:ring-white/70"><ArrowLeftRight className="size-5" aria-hidden /></Link>
          <Link to="/kotak-masuk" aria-label={inbox.data?.pending ? `Kotak masuk, ${inbox.data.pending} baru` : 'Kotak masuk'} className="glass-dark relative grid size-11 place-items-center rounded-full outline-none transition active:scale-90 focus-visible:ring-2 focus-visible:ring-white/70">
            <Bell className="size-5" aria-hidden />
            {!!inbox.data?.pending && <span className="absolute -right-1 -top-1 grid min-w-5 place-items-center rounded-full bg-rose-500 px-1 text-[11px] font-bold leading-5 ring-2 ring-[#123a9e]">{inbox.data.pending}</span>}
          </Link>
        </div>

        <RateTicker className="-mx-5 mt-4 px-5" />

        <div className="mt-5 flex items-center justify-between gap-3">
          <p className="text-sm text-white/75">Hai {user.name.split(' ')[0]} · pengeluaran {monthLabel(month).split(' ')[0]}</p>
          <button onClick={privacy.toggle} aria-label={privacy.hidden ? 'Tampilkan nominal' : 'Sembunyikan nominal'} className="glass-dark grid size-9 shrink-0 place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-white/70">
            <privacy.Icon className="size-[18px]" aria-hidden />
          </button>
        </div>
        <p className="num mt-1 text-[42px] font-extrabold leading-none tracking-tight" data-testid="month-expense">{mask(d.expense)}</p>
        <SpaceSwitcher dark className="mt-3 w-44" />

        <div className="glass-dark mt-4 grid grid-cols-3 gap-2 rounded-3xl p-3.5 text-sm">
          <Link to="/transaksi" className="-m-1.5 rounded-2xl p-1.5 outline-none hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-white/70"><p className="text-white/65">Hari ini</p><p className="num mt-0.5 font-bold" data-testid="today-expense">{mask(d.todayExpense)}</p></Link>
          <Link to="/dompet" className="-m-1.5 rounded-2xl p-1.5 outline-none hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-white/70"><p className="text-white/65">Total saldo</p><p className="num mt-0.5 font-bold" data-testid="total-balance">{mask(d.totalBalance)}</p></Link>
          <Link to="/anggaran" className="-m-1.5 rounded-2xl p-1.5 outline-none hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-white/70">
            <p className="text-white/65">Sisa anggaran</p>
            {d.budget.count === 0 ? <span className="mt-0.5 block font-bold text-sky-200">Buat</span> : <p className="num mt-0.5 font-bold">{mask(d.budget.remaining)}</p>}
          </Link>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <button onClick={add} className="flex min-h-12 items-center justify-center gap-2 rounded-full bg-white font-bold text-[#0b2a6f] shadow-lg shadow-black/20 outline-none transition active:scale-95 focus-visible:ring-4 focus-visible:ring-white/50"><Plus className="size-5" aria-hidden />Catat</button>
          <button onClick={transfer} className="glass-dark flex min-h-12 items-center justify-center gap-2 rounded-full font-bold outline-none transition active:scale-95 focus-visible:ring-2 focus-visible:ring-white/70"><ArrowLeftRight className="size-5" aria-hidden />Transfer</button>
        </div>

        <div className="mt-5">
          <SnapCarousel label="Ringkasan keuangan" dark testId="summary-carousel">
            {budgetSlide}
            <NetWorthCard assets={d.netWorth} debts={debts.data?.totalHutang ?? 0} walletCount={wallets.data?.wallets.length ?? 0} cashflow={d.income - d.expense} />
            <SafeToSpendCard balance={d.totalBalance} reminders={reminders.data?.items ?? []} />
          </SnapCarousel>
        </div>
      </section>

      <div className="space-y-5 pt-5">
      <WalletCarousel wallets={wallets.data?.wallets ?? []} />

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
      <AvatarPicker open={picking} onClose={() => setPicking(false)} value={avatar} onPick={setAvatar} />
    </div>
  );
}
