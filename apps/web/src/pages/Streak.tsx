import { useQuery } from '@tanstack/react-query';
import { Flame } from 'lucide-react';
import { useState } from 'react';
import { Card, MonthNav, PageHeader, Spinner } from '../components/kit';
import { api } from '../lib/api';
import { currentMonth, monthLabel, shiftMonth, todayStr } from '../lib/format';
import { useSession } from '../lib/session';

const DAYS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

/** The recording streak: how many days in a row you wrote something down, and which days of the month you did. */
export function StreakPage() {
  const { space } = useSession();
  const [month, setMonth] = useState(currentMonth());
  const dash = useQuery({ queryKey: ['dashboard', space.id, currentMonth()], queryFn: () => api.dashboard(space.id, currentMonth(), todayStr()) });
  const txs = useQuery({ queryKey: ['transactions', space.id, month, 'all-days'], queryFn: () => api.transactions(space.id, { month, limit: 500 }) });
  if (!dash.data) return <Spinner />;
  const [y, m] = month.split('-').map(Number) as [number, number];
  const days = new Date(y, m, 0).getDate();
  const offset = (new Date(y, m - 1, 1).getDay() + 6) % 7; // Monday first
  const filled = new Set((txs.data?.transactions ?? []).map((t) => t.date));
  const today = todayStr();
  const streak = dash.data.streak;
  return (
    <div className="space-y-4">
      <PageHeader title="Streak mencatat" subtitle="Hari berturut-turut kamu menulis transaksi" />
      <Card className="flex items-center gap-4" data-testid="streak-card">
        <span className="grid size-14 place-items-center rounded-2xl bg-warning/10 text-warning" aria-hidden><Flame className="size-7" /></span>
        <div>
          <p className="num text-3xl font-extrabold" data-testid="streak-days">{streak} hari</p>
          <p className="text-sm text-muted-foreground">{streak === 0 ? 'Catat satu transaksi hari ini untuk memulai.' : 'Terus catat tiap hari supaya tidak putus.'}</p>
        </div>
      </Card>
      <MonthNav label={monthLabel(month)} onPrev={() => setMonth(shiftMonth(month, -1))} onNext={() => setMonth(shiftMonth(month, 1))} nextDisabled={month >= currentMonth()} />
      <Card>
        {txs.isLoading ? <Spinner /> : (
          <div className="grid grid-cols-7 gap-1.5 text-center text-xs" role="grid" aria-label={`Hari tercatat ${monthLabel(month)}`}>
            {DAYS.map((d) => <span key={d} className="pb-1 font-semibold text-muted-foreground" role="columnheader">{d}</span>)}
            {Array.from({ length: offset }, (_, i) => <span key={`b${i}`} aria-hidden />)}
            {Array.from({ length: days }, (_, i) => {
              const date = `${month}-${String(i + 1).padStart(2, '0')}`;
              const on = filled.has(date);
              return (
                <span key={date} role="gridcell" aria-label={`${i + 1}${on ? ', ada catatan' : ''}`} data-on={on} className={`grid aspect-square place-items-center rounded-xl text-sm font-semibold ${on ? 'bg-primary text-primary-foreground' : date > today ? 'text-muted-foreground/40' : 'bg-muted text-muted-foreground'} ${date === today ? 'ring-2 ring-ring' : ''}`}>{i + 1}</span>
              );
            })}
          </div>
        )}
        <p className="mt-3 text-xs text-muted-foreground">Hari yang berwarna biru ada transaksinya. Streak tetap hidup bila kemarin kamu mencatat dan hari ini belum selesai.</p>
      </Card>
    </div>
  );
}
