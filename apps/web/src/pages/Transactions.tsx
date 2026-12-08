import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Receipt } from 'lucide-react';
import { useAddTransaction } from '../components/Layout';
import { Button, Card, EmptyState, ErrorNote, MonthNav, PageHeader, Segmented, Spinner, Money } from '../components/kit';
import { TransactionRow } from '../features/transactions/TransactionRow';
import { api } from '../lib/api';
import { currentMonth, dateLabel, monthLabel, shiftMonth } from '../lib/format';
import { useSession } from '../lib/session';
import { useState } from 'react';

type Filter = 'all' | 'expense' | 'income' | 'transfer';

export function TransactionsPage() {
  const { space } = useSession();
  const qc = useQueryClient();
  const add = useAddTransaction();
  const [month, setMonth] = useState(currentMonth());
  const [type, setType] = useState<Filter>('all');
  const q = useQuery({
    queryKey: ['transactions', space.id, month, type],
    queryFn: () => api.transactions(space.id, { month, type: type === 'all' ? '' : type }),
  });
  const remove = useMutation({ mutationFn: (id: string) => api.deleteTransaction(space.id, id), onSuccess: () => qc.invalidateQueries() });

  const txs = q.data?.transactions ?? [];
  const groups = txs.reduce<Array<{ date: string; items: typeof txs }>>((acc, t) => {
    const g = acc.find((x) => x.date === t.date);
    if (g) g.items.push(t); else acc.push({ date: t.date, items: [t] });
    return acc;
  }, []);

  return (
    <div className="space-y-4">
      <PageHeader title="Transaksi" subtitle={`Semua catatan di ${space.name}`} action={<Button size="sm" variant="secondary" shape="pill" onClick={add}>+ Catat</Button>} />
      <MonthNav label={monthLabel(month)} onPrev={() => setMonth(shiftMonth(month, -1))} onNext={() => setMonth(shiftMonth(month, 1))} nextDisabled={month >= currentMonth()} />
      <Segmented<Filter> label="Filter jenis" value={type} onChange={setType} options={[{ value: 'all', label: 'Semua' }, { value: 'expense', label: 'Keluar' }, { value: 'income', label: 'Masuk' }, { value: 'transfer', label: 'Transfer' }]} />
      <ErrorNote error={remove.error} />
      {q.isLoading ? <Spinner /> : groups.length === 0 ? (
        <Card><EmptyState icon={Receipt} title="Belum ada transaksi" text="Tidak ada catatan pada periode ini." action={<Button onClick={add}>Catat transaksi</Button>} /></Card>
      ) : groups.map((g) => (
        <section key={g.date} aria-label={dateLabel(g.date)}>
          <h2 className="mb-1 flex justify-between px-1 text-sm font-bold text-muted-foreground">
            <span>{dateLabel(g.date)}</span>
            <Money value={g.items.reduce((s, t) => s + (t.type === 'income' ? t.amount : t.type === 'expense' ? -t.amount : 0), 0)} className="text-xs" />
          </h2>
          <Card className="py-1"><ul className="divide-y divide-border">{g.items.map((t) => <TransactionRow key={t.id} tx={t} onDelete={() => remove.mutate(t.id)} />)}</ul></Card>
        </section>
      ))}
    </div>
  );
}
