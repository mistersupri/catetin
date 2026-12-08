import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { Goal } from '@catetin/core';
import { Button, Card, EmptyState, ErrorNote, Field, Input, MoneyInput, PageHeader, ProgressBar, Sheet, Spinner } from '../components/ui';
import { api } from '../lib/api';
import { formatRupiah } from '../lib/format';
import { useSession } from '../lib/session';

const ICONS = ['🎯', '🏠', '🚗', '✈️', '🎓', '💍', '🕌', '🛟', '📱', '👶'];

export function GoalsPage() {
  const { space } = useSession();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('🎯');
  const [target, setTarget] = useState(0);
  const [targetDate, setTargetDate] = useState('');
  const [funding, setFunding] = useState<Goal | null>(null);
  const [amount, setAmount] = useState(0);
  const q = useQuery({ queryKey: ['goals', space.id], queryFn: () => api.goals(space.id) });
  const done = () => qc.invalidateQueries();
  const create = useMutation({
    mutationFn: () => api.createGoal(space.id, { name, icon, targetAmount: target, targetDate: targetDate || null }),
    onSuccess: async () => { await done(); setOpen(false); setName(''); setTarget(0); setTargetDate(''); },
  });
  const fund = useMutation({
    mutationFn: () => api.contribute(space.id, funding!.id, amount),
    onSuccess: async () => { await done(); setFunding(null); setAmount(0); },
  });
  const remove = useMutation({ mutationFn: (id: string) => api.deleteGoal(space.id, id), onSuccess: done });
  const goals = q.data?.goals ?? [];
  return (
    <div className="space-y-4">
      <PageHeader title="Tujuan" subtitle="Menabung bersama untuk hal yang penting" action={<Button size="sm" onClick={() => setOpen(true)}>+ Tujuan</Button>} />
      {!q.data ? <Spinner /> : goals.length === 0 ? (
        <Card><EmptyState icon="🎯" title="Belum ada tujuan" text="Dana darurat, liburan, DP rumah — mulai dari satu tujuan." action={<Button onClick={() => setOpen(true)}>Buat tujuan</Button>} /></Card>
      ) : (
        <ul className="space-y-3">
          {goals.map((g) => {
            const ratio = g.savedAmount / g.targetAmount;
            return (
              <li key={g.id}>
                <Card data-testid="goal-card">
                  <div className="flex items-center gap-3">
                    <span className="grid size-12 place-items-center rounded-xl bg-brand-50 text-2xl" aria-hidden>{g.icon}</span>
                    <div className="flex-1"><p className="font-bold">{g.name}</p><p className="text-xs text-muted">{g.targetDate ? `Target ${g.targetDate}` : 'Tanpa tenggat'}</p></div>
                    <button aria-label={`Hapus tujuan ${g.name}`} onClick={() => remove.mutate(g.id)} className="grid size-9 place-items-center rounded-lg text-muted hover:bg-red-50 hover:text-red-600"><Trash2 size={16} /></button>
                  </div>
                  <div className="mt-3 flex justify-between text-sm"><span className="num font-bold">{formatRupiah(g.savedAmount)}</span><span className="num text-muted">{formatRupiah(g.targetAmount)}</span></div>
                  <div className="my-2"><ProgressBar ratio={ratio} label={`Progres ${g.name}`} /></div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-muted">{Math.min(100, Math.round(ratio * 100))}% tercapai</span>
                    <Button size="sm" variant="soft" onClick={() => setFunding(g)}>Setor</Button>
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
      <Sheet open={open} onClose={() => setOpen(false)} title="Tujuan baru">
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); create.mutate(); }}>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Ikon">
            {ICONS.map((i) => <button key={i} type="button" aria-pressed={icon === i} onClick={() => setIcon(i)} className={`grid size-11 place-items-center rounded-xl border text-xl ${icon === i ? 'border-brand-600 bg-brand-50' : 'border-line'}`}>{i}</button>)}
          </div>
          <Field label="Nama tujuan">{(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} placeholder="Mis. Dana darurat" required />}</Field>
          <Field label="Target nominal">{(id) => <MoneyInput id={id} value={target} onChange={setTarget} />}</Field>
          <Field label="Tanggal target (opsional)">{(id) => <Input id={id} type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} />}</Field>
          <ErrorNote error={create.error} />
          <Button type="submit" className="w-full" disabled={!name.trim() || target <= 0 || create.isPending}>Simpan tujuan</Button>
        </form>
      </Sheet>
      <Sheet open={!!funding} onClose={() => setFunding(null)} title={`Setor ke ${funding?.name ?? ''}`}>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); fund.mutate(); }}>
          <Field label="Nominal setoran">{(id) => <MoneyInput id={id} large autoFocus value={amount} onChange={setAmount} />}</Field>
          <ErrorNote error={fund.error} />
          <Button type="submit" className="w-full" disabled={amount <= 0 || fund.isPending}>Setor</Button>
        </form>
      </Sheet>
    </div>
  );
}
