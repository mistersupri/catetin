import { useQuery } from '@tanstack/react-query';
import { ChartColumn } from 'lucide-react';
import { useState } from 'react';
import { CHART_COLORS, DailyBars, Donut } from '../components/charts';
import { Card, EmptyState, Money, MonthNav, PageHeader, Segmented, Spinner } from '../components/kit';
import { api } from '../lib/api';
import { iconByName } from '../lib/icons';
import { currentMonth, formatRupiah, monthLabel, rupiahCompact, shiftMonth } from '../lib/format';
import { useSession } from '../lib/session';

export function ReportsPage() {
  const { space } = useSession();
  const [month, setMonth] = useState(currentMonth());
  const [view, setView] = useState<'expense' | 'income'>('expense');
  const q = useQuery({ queryKey: ['report', space.id, month], queryFn: () => api.report(space.id, month) });
  const r = q.data;
  const list = r ? (view === 'expense' ? r.expenseByCategory : r.incomeByCategory) : [];
  const total = view === 'expense' ? r?.expense ?? 0 : r?.income ?? 0;

  return (
    <div className="space-y-4">
      <PageHeader title="Laporan" subtitle="Ke mana uang pergi dan datang" />
      <MonthNav label={monthLabel(month)} onPrev={() => setMonth(shiftMonth(month, -1))} onNext={() => setMonth(shiftMonth(month, 1))} nextDisabled={month >= currentMonth()} />
      {!r ? <Spinner /> : (
        <>
          <div className="grid grid-cols-3 gap-2 text-center">
            <Card className="px-2"><p className="text-xs font-semibold text-muted-foreground">Masuk</p><p className="num text-sm font-extrabold text-income">{rupiahCompact(r.income)}</p></Card>
            <Card className="px-2"><p className="text-xs font-semibold text-muted-foreground">Keluar</p><p className="num text-sm font-extrabold text-expense">{rupiahCompact(r.expense)}</p></Card>
            <Card className="px-2"><p className="text-xs font-semibold text-muted-foreground">Selisih</p><p className="num text-sm font-extrabold">{rupiahCompact(r.net)}</p></Card>
          </div>

          <Card>
            <Segmented<'expense' | 'income'> label="Jenis laporan" value={view} onChange={setView} options={[{ value: 'expense', label: 'Pengeluaran' }, { value: 'income', label: 'Pemasukan' }]} />
            {list.length === 0 ? <EmptyState icon={ChartColumn} title="Belum ada data" text="Catat transaksi agar laporan muncul di sini." /> : (
              <>
                <div className="py-4"><Donut slices={list.map((c) => ({ label: c.name, value: c.amount }))} centerLabel={view === 'expense' ? 'Total keluar' : 'Total masuk'} centerValue={rupiahCompact(total)} /></div>
                <ul className="space-y-2.5" aria-label="Rincian kategori">
                  {list.map((c, i) => (
                    <li key={c.categoryId} className="flex items-center gap-3 text-sm">
                      <span className="size-3 rounded-full" style={{ background: CHART_COLORS[i % CHART_COLORS.length] }} aria-hidden />
                      <span className="flex flex-1 items-center gap-2 font-semibold">{(() => { const I = iconByName(c.icon); return <I className="size-4 text-muted-foreground" aria-hidden />; })()}{c.name}</span>
                      <span className="text-muted-foreground">{Math.round(c.share * 100)}%</span>
                      <span className="num w-28 text-right font-bold">{formatRupiah(c.amount)}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </Card>

          {view === 'expense' && r.expense > 0 && (
            <Card><h2 className="mb-2 font-bold">Pengeluaran harian</h2><DailyBars data={r.daily} /></Card>
          )}

          {space.kind === 'family' && (
            <Card>
              <h2 className="mb-3 font-bold">Per anggota</h2>
              <ul className="space-y-3">
                {r.byMember.map((m) => (
                  <li key={m.userId} className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-2 font-semibold"><span className="grid size-8 place-items-center rounded-full bg-secondary text-xs font-extrabold text-secondary-foreground">{m.name[0]}</span>{m.name}</span>
                    <span className="text-right"><Money value={m.expense} tone="expense" className="font-bold" /><span className="block text-xs text-muted-foreground">masuk <Money value={m.income} /></span></span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
