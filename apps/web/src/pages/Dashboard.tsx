import { useQuery } from '@tanstack/react-query';
import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAddTransaction } from '../components/Layout';
import { Button, Card, EmptyState, Money, ProgressBar, Spinner } from '../components/ui';
import { TransactionRow } from '../features/transactions/TransactionRow';
import { api } from '../lib/api';
import { currentMonth, formatRupiah, monthLabel, percent, todayStr } from '../lib/format';
import { useSession } from '../lib/session';

export function DashboardPage() {
  const { user, space } = useSession();
  const month = currentMonth();
  const q = useQuery({ queryKey: ['dashboard', space.id, month], queryFn: () => api.dashboard(space.id, month, todayStr()) });
  const add = useAddTransaction();
  if (q.isLoading || !q.data) return <Spinner />;
  const d = q.data;
  const ratio = d.budget.total ? d.budget.spent / d.budget.total : 0;

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm text-muted">Halo, {user.name.split(' ')[0]} 👋</p>
          <h1 className="text-2xl font-extrabold tracking-tight">{space.name}</h1>
        </div>
        <span data-testid="streak" title="Hari berturut-turut kamu mencatat" className="mt-1 rounded-full bg-orange-50 px-3 py-1.5 text-sm font-bold text-orange-700">🔥 {d.streak} hari</span>
      </div>

      <section aria-label="Ringkasan kekayaan" className="rounded-3xl bg-gradient-to-br from-brand-700 to-brand-900 p-5 text-white shadow-lg shadow-brand-900/20">
        <p className="text-sm font-medium text-brand-100">Kekayaan bersih</p>
        <p className="num mt-1 text-3xl font-extrabold tracking-tight" data-testid="net-worth">{formatRupiah(d.netWorth)}</p>
        <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
          <div className="rounded-2xl bg-white/10 p-3"><p className="text-brand-100">Saldo dompet</p><p className="num font-bold" data-testid="total-balance">{formatRupiah(d.totalBalance)}</p></div>
          <div className="rounded-2xl bg-white/10 p-3"><p className="text-brand-100">Investasi</p><p className="num font-bold">{formatRupiah(d.portfolio.totalValue)}</p></div>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3">
        <Card><p className="text-xs font-semibold text-muted">Pemasukan · {monthLabel(month).split(' ')[0]}</p><p className="mt-1 text-lg font-extrabold"><Money value={d.income} tone="income" /></p></Card>
        <Card><p className="text-xs font-semibold text-muted">Pengeluaran · {monthLabel(month).split(' ')[0]}</p><p className="mt-1 text-lg font-extrabold"><Money value={d.expense} tone="expense" /></p></Card>
      </div>

      <Card>
        <div className="mb-3 flex items-center justify-between"><h2 className="font-bold">Anggaran bulan ini</h2><Link to="/anggaran" className="flex items-center text-sm font-semibold text-brand-700">Kelola <ChevronRight size={16} /></Link></div>
        {d.budget.count === 0 ? (
          <p className="text-sm text-muted">Belum ada anggaran. <Link to="/anggaran" className="font-bold text-brand-700">Buat anggaran</Link> supaya tahu kapan hampir melebihi batas.</p>
        ) : (
          <>
            <div className="mb-2 flex justify-between text-sm"><span className="num">{formatRupiah(d.budget.spent)} <span className="text-muted">dari {formatRupiah(d.budget.total)}</span></span><span className="font-bold">{Math.round(ratio * 100)}%</span></div>
            <ProgressBar ratio={ratio} level={ratio > 1 ? 'over' : ratio >= 0.8 ? 'warning' : 'ok'} label="Pemakaian anggaran" />
            {d.budget.overCount > 0 && <p className="mt-2 text-sm font-semibold text-expense">{d.budget.overCount} kategori melebihi batas</p>}
          </>
        )}
      </Card>

      <Card>
        <div className="mb-2 flex items-center justify-between"><h2 className="font-bold">Investasi</h2><Link to="/investasi" className="flex items-center text-sm font-semibold text-brand-700">Portofolio <ChevronRight size={16} /></Link></div>
        {d.portfolio.count === 0 ? (
          <p className="text-sm text-muted">Pantau emas, saham, dan reksadana dengan harga terbaru. <Link to="/investasi" className="font-bold text-brand-700">Tambah aset</Link></p>
        ) : (
          <div className="flex items-end justify-between">
            <p className="num text-xl font-extrabold">{formatRupiah(d.portfolio.totalValue)}</p>
            <p className="text-sm font-bold"><Money value={d.portfolio.totalPnl} tone="auto" /> <span className={d.portfolio.totalPnl >= 0 ? 'text-income' : 'text-expense'}>({percent(d.portfolio.totalPnlPct)})</span></p>
          </div>
        )}
      </Card>

      {d.goals.length > 0 && (
        <Card>
          <div className="mb-3 flex items-center justify-between"><h2 className="font-bold">Tujuan keuangan</h2><Link to="/tujuan" className="flex items-center text-sm font-semibold text-brand-700">Semua <ChevronRight size={16} /></Link></div>
          <ul className="space-y-3">
            {d.goals.map((g) => (
              <li key={g.id}>
                <div className="mb-1 flex justify-between text-sm"><span className="font-semibold">{g.icon} {g.name}</span><span className="num text-muted">{Math.round((g.savedAmount / g.targetAmount) * 100)}%</span></div>
                <ProgressBar ratio={g.savedAmount / g.targetAmount} label={`Progres ${g.name}`} />
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card>
        <div className="flex items-center justify-between"><h2 className="font-bold">Transaksi terakhir</h2><Link to="/transaksi" className="flex items-center text-sm font-semibold text-brand-700">Semua <ChevronRight size={16} /></Link></div>
        {d.recent.length === 0 ? (
          <EmptyState icon="🧾" title="Belum ada transaksi" text="Catat pemasukan atau pengeluaran pertamamu." action={<Button onClick={add}>Catat transaksi</Button>} />
        ) : (
          <ul className="divide-y divide-line">{d.recent.map((t) => <TransactionRow key={t.id} tx={t} />)}</ul>
        )}
      </Card>
    </div>
  );
}
