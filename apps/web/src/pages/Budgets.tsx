import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChartPie, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button, Card, EmptyState, IconTile, Money, MonthNav, PageHeader, ProgressBar, Spinner } from '../components/kit';
import { BudgetWizard } from '../features/budgets/BudgetWizard';
import { api } from '../lib/api';
import { iconByName } from '../lib/icons';
import { currentMonth, formatRupiah, monthLabel, shiftMonth, todayStr } from '../lib/format';
import { useSession } from '../lib/session';

export function BudgetsPage() {
  const { space } = useSession();
  const qc = useQueryClient();
  const [month, setMonth] = useState(currentMonth());
  const [open, setOpen] = useState(false);

  const budgets = useQuery({ queryKey: ['budgets', space.id, month], queryFn: () => api.budgets(space.id, month) });
  const cats = useQuery({ queryKey: ['categories', space.id], queryFn: () => api.categories(space.id) });
  const expenseCats = (cats.data?.categories ?? []).filter((c) => c.type === 'expense');

  const remove = useMutation({ mutationFn: (id: string) => api.deleteBudget(space.id, id), onSuccess: () => qc.invalidateQueries() });

  const b = budgets.data;
  // Only the running month has a "today": how far through it we are, so the bar can show where spending should be by now.
  const [ty, tm, td] = todayStr().split('-').map(Number) as [number, number, number];
  const monthDays = new Date(ty, tm, 0).getDate();
  const live = month === currentMonth();
  const pace = live ? td / monthDays : undefined;
  const daysLeft = monthDays - td + 1;
  const ratio = b && b.totalBudget ? b.totalSpent / b.totalBudget : 0;
  return (
    <div className="space-y-4">
      <PageHeader title="Anggaran" subtitle="Batas belanja per kategori, berulang tiap bulan" action={<Button size="sm" variant="secondary" shape="pill" onClick={() => setOpen(true)}>+ Anggaran</Button>} />
      <MonthNav label={monthLabel(month)} onPrev={() => setMonth(shiftMonth(month, -1))} onNext={() => setMonth(shiftMonth(month, 1))} nextDisabled={month >= currentMonth()} />
      {!b ? <Spinner /> : b.items.length === 0 ? (
        <Card><EmptyState icon={ChartPie} title="Belum ada anggaran" text="Tentukan batas belanja per kategori. Catetin memberi tahu saat hampir melewatinya." action={<Button onClick={() => setOpen(true)}>Buat anggaran</Button>} /></Card>
      ) : (
        <>
          <Card>
            <p className="text-sm text-muted-foreground">Sisa anggaran bulan ini</p>
            <p className="mt-0.5 text-2xl font-extrabold" data-testid="budget-remaining"><Money value={b.remaining} tone={b.remaining < 0 ? 'expense' : undefined} /></p>
            <div className="my-3"><ProgressBar ratio={ratio} level={ratio > 1 ? 'over' : ratio >= 0.8 ? 'warning' : 'ok'} label="Total pemakaian" marker={pace} /></div>
            <p className="num text-sm text-muted-foreground">{formatRupiah(b.totalSpent)} terpakai dari {formatRupiah(b.totalBudget)}</p>
            {live && (
              <p className="mt-1.5 text-sm" data-testid="budget-pace-total">
                {b.remaining > 0 ? <>Sisa <b className="num">{formatRupiah(b.remaining)}</b> untuk {daysLeft} hari lagi, sekitar <b className="num">{formatRupiah(Math.floor(b.remaining / daysLeft))}</b> per hari.</> : <span className="font-semibold text-expense">Anggaran bulan ini sudah habis.</span>}
              </p>
            )}
            {live && <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground"><span aria-hidden className="inline-block h-3 w-0.5 rounded-full bg-foreground/70" />Garis: batas wajar hari ini ({Math.round((pace ?? 0) * 100)}%)</p>}
          </Card>
          <ul className="space-y-3" aria-label="Daftar anggaran">
            {b.items.map((i) => (
              <li key={i.id}>
                <Card data-testid="budget-item">
                  <div className="flex items-center gap-3">
                    <IconTile icon={iconByName(i.categoryIcon)} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-bold">{i.categoryName}</p>
                      <p className="num text-xs text-muted-foreground">{formatRupiah(i.spent)} / {formatRupiah(i.limit)}{i.carried !== 0 && <span className="text-muted-foreground"> · {i.carried > 0 ? '+' : '−'}{formatRupiah(Math.abs(i.carried))} dari bulan lalu</span>}</p>
                    </div>
                    <button aria-label={`Hapus anggaran ${i.categoryName}`} onClick={() => remove.mutate(i.id)} className="grid size-9 shrink-0 place-items-center rounded-lg text-muted-foreground hover:hover:bg-destructive/10 hover:text-destructive"><Trash2 size={16} /></button>
                  </div>
                  <div className="mt-3"><ProgressBar ratio={i.ratio} level={i.level} label={`Anggaran ${i.categoryName}`} marker={pace} /></div>
                  <p className={`mt-1.5 text-xs font-semibold ${i.level === 'over' ? 'text-expense' : i.level === 'warning' ? 'text-warning' : 'text-muted-foreground'}`}>
                    {i.level === 'over' ? `Melebihi ${formatRupiah(-i.remaining)}` : `Sisa ${formatRupiah(i.remaining)}`}
                    {live && pace !== undefined && i.level !== 'over' && (
                      <span className="font-medium text-muted-foreground"> · {i.ratio > pace + 0.05 ? 'lebih cepat dari jatah hari ini' : 'sesuai jatah hari ini'}</span>
                    )}
                  </p>
                </Card>
              </li>
            ))}
          </ul>
        </>
      )}
      <BudgetWizard open={open} onClose={() => setOpen(false)} categories={expenseCats} />
    </div>
  );
}
