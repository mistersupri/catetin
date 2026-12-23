import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Target, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { Goal } from '@catetin/core';
import { Button, Card, EmptyState, ErrorNote, IconTile, Field, MoneyInput, PageHeader, ProgressBar, Sheet, Spinner } from '../components/kit';
import { GoalRings } from '../features/goals/GoalRings';
import { GoalWizard } from '../features/goals/GoalWizard';
import { api } from '../lib/api';
import { formatRupiah } from '../lib/format';
import { iconByName } from '../lib/icons';
import { useSession } from '../lib/session';


export function GoalsPage() {
  const { space } = useSession();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [funding, setFunding] = useState<Goal | null>(null);
  const [amount, setAmount] = useState(0);
  const q = useQuery({ queryKey: ['goals', space.id], queryFn: () => api.goals(space.id) });
  const done = () => qc.invalidateQueries();
  const fund = useMutation({
    mutationFn: () => api.contribute(space.id, funding!.id, amount),
    onSuccess: async () => { await done(); setFunding(null); setAmount(0); },
  });
  const remove = useMutation({ mutationFn: (id: string) => api.deleteGoal(space.id, id), onSuccess: done });
  const goals = q.data?.goals ?? [];
  return (
    <div className="space-y-4">
      <PageHeader title="Tujuan" subtitle="Menabung bersama untuk hal yang penting" action={<Button size="sm" variant="secondary" shape="pill" onClick={() => setOpen(true)}>+ Tujuan</Button>} />
      {!q.data ? <Spinner /> : goals.length === 0 ? (
        <Card><EmptyState icon={Target} title="Belum ada tujuan" text="Dana darurat, liburan, DP rumah. Mulai dari satu tujuan." action={<Button onClick={() => setOpen(true)}>Buat tujuan</Button>} /></Card>
      ) : (
        <>
        <Card>
          <p className="text-sm text-muted-foreground">Terkumpul</p>
          <p className="num text-xl font-extrabold" data-testid="goals-total">{formatRupiah(goals.reduce((n, g) => n + g.savedAmount, 0))} <span className="text-sm font-semibold text-muted-foreground">dari {formatRupiah(goals.reduce((n, g) => n + g.targetAmount, 0))}</span></p>
          <div className="mt-3"><GoalRings goals={goals} /></div>
        </Card>
        <ul className="space-y-3">
          {goals.map((g) => {
            const ratio = g.savedAmount / g.targetAmount;
            return (
              <li key={g.id}>
                <Card data-testid="goal-card">
                  <div className="flex items-center gap-3">
                    <IconTile icon={iconByName(g.icon)} className="size-12" />
                    <div className="min-w-0 flex-1"><p className="truncate font-bold">{g.name}</p><p className="text-xs text-muted-foreground">{g.targetDate ? `Target ${g.targetDate}` : 'Tanpa tenggat'}</p></div>
                    <button aria-label={`Hapus tujuan ${g.name}`} onClick={() => remove.mutate(g.id)} className="grid size-9 shrink-0 place-items-center rounded-lg text-muted-foreground hover:hover:bg-destructive/10 hover:text-destructive"><Trash2 size={16} /></button>
                  </div>
                  <div className="mt-3 flex justify-between text-sm"><span className="num font-bold">{formatRupiah(g.savedAmount)}</span><span className="num text-muted-foreground">{formatRupiah(g.targetAmount)}</span></div>
                  <div className="my-2"><ProgressBar ratio={ratio} label={`Progres ${g.name}`} /></div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-muted-foreground">{Math.min(100, Math.round(ratio * 100))}% tercapai</span>
                    <Button size="sm" variant="secondary" onClick={() => setFunding(g)}>Setor</Button>
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
        </>
      )}
      <GoalWizard open={open} onClose={() => setOpen(false)} />
      <Sheet open={!!funding} onClose={() => setFunding(null)} title={`Setor ke ${funding?.name ?? ''}`}>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); fund.mutate(); }}>
          <Field label="Nominal setoran">{(id) => <MoneyInput id={id} large autoFocus value={amount} onChange={setAmount} />}</Field>
          <ErrorNote error={fund.error} />
          <Button type="submit" size="lg" shape="pill" className="w-full" disabled={amount <= 0 || fund.isPending}>Setor</Button>
        </form>
      </Sheet>
    </div>
  );
}
