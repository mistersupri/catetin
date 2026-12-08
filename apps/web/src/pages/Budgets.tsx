import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChartPie, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button, Card, EmptyState, ErrorNote, IconTile, Field, Money, MoneyInput, MonthNav, PageHeader, ProgressBar, Select, Sheet, Spinner } from '../components/kit';
import { api } from '../lib/api';
import { iconByName } from '../lib/icons';
import { currentMonth, formatRupiah, monthLabel, shiftMonth } from '../lib/format';
import { useSession } from '../lib/session';

export function BudgetsPage() {
  const { space } = useSession();
  const qc = useQueryClient();
  const [month, setMonth] = useState(currentMonth());
  const [open, setOpen] = useState(false);
  const [categoryId, setCategoryId] = useState('');
  const [amount, setAmount] = useState(0);

  const budgets = useQuery({ queryKey: ['budgets', space.id, month], queryFn: () => api.budgets(space.id, month) });
  const cats = useQuery({ queryKey: ['categories', space.id], queryFn: () => api.categories(space.id) });
  const expenseCats = (cats.data?.categories ?? []).filter((c) => c.type === 'expense');

  const save = useMutation({
    mutationFn: () => api.setBudget(space.id, { categoryId, amount }),
    onSuccess: async () => { await qc.invalidateQueries(); setOpen(false); setAmount(0); setCategoryId(''); },
  });
  const remove = useMutation({ mutationFn: (id: string) => api.deleteBudget(space.id, id), onSuccess: () => qc.invalidateQueries() });

  const b = budgets.data;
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
            <div className="my-3"><ProgressBar ratio={ratio} level={ratio > 1 ? 'over' : ratio >= 0.8 ? 'warning' : 'ok'} label="Total pemakaian" /></div>
            <p className="num text-sm text-muted-foreground">{formatRupiah(b.totalSpent)} terpakai dari {formatRupiah(b.totalBudget)}</p>
          </Card>
          <ul className="space-y-3" aria-label="Daftar anggaran">
            {b.items.map((i) => (
              <li key={i.id}>
                <Card data-testid="budget-item">
                  <div className="flex items-center gap-3">
                    <IconTile icon={iconByName(i.categoryIcon)} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-bold">{i.categoryName}</p>
                      <p className="num text-xs text-muted-foreground">{formatRupiah(i.spent)} / {formatRupiah(i.amount)}</p>
                    </div>
                    <button aria-label={`Hapus anggaran ${i.categoryName}`} onClick={() => remove.mutate(i.id)} className="grid size-9 shrink-0 place-items-center rounded-lg text-muted-foreground hover:hover:bg-destructive/10 hover:text-destructive"><Trash2 size={16} /></button>
                  </div>
                  <div className="mt-3"><ProgressBar ratio={i.ratio} level={i.level} label={`Anggaran ${i.categoryName}`} /></div>
                  <p className={`mt-1.5 text-xs font-semibold ${i.level === 'over' ? 'text-expense' : i.level === 'warning' ? 'text-warning' : 'text-muted-foreground'}`}>
                    {i.level === 'over' ? `Melebihi ${formatRupiah(-i.remaining)}` : `Sisa ${formatRupiah(i.remaining)}`}
                  </p>
                </Card>
              </li>
            ))}
          </ul>
        </>
      )}
      <Sheet open={open} onClose={() => setOpen(false)} title="Atur anggaran">
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
          <Field label="Kategori">
            {(id) => (
              <Select id={id} value={categoryId} onChange={(e) => setCategoryId(e.target.value)} required>
                <option value="">Pilih kategori…</option>
                {expenseCats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            )}
          </Field>
          <Field label="Batas per bulan">{(id) => <MoneyInput id={id} value={amount} onChange={setAmount} />}</Field>
          <ErrorNote error={save.error} />
          <Button type="submit" size="lg" shape="pill" className="w-full" disabled={!categoryId || amount <= 0 || save.isPending}>Simpan anggaran</Button>
        </form>
      </Sheet>
    </div>
  );
}
