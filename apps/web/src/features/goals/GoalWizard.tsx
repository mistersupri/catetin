import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ChevronRight, Plus } from 'lucide-react';
import { useState } from 'react';
import { Button, ErrorNote, Field, IconTile, Input, MoneyInput, Sheet, cx } from '../../components/kit';
import { api } from '../../lib/api';
import { formatRupiah, monthLabel } from '../../lib/format';
import { iconByName } from '../../lib/icons';
import { useSession } from '../../lib/session';
import { GOAL_CATEGORIES, dateAfterMonths, durationLabel, monthlyNeed, type GoalCategory, type GoalTemplate } from './templates';

const DURATIONS = [6, 12, 24, 36, 60];

/** "Tujuan baru" in three steps: pick what for, start from a template, fill in the details. */
export function GoalWizard({ open, onClose }: { open: boolean; onClose(): void }) {
  const { space } = useSession();
  const qc = useQueryClient();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [cat, setCat] = useState<GoalCategory | null>(null);
  const [name, setName] = useState('');
  const [target, setTarget] = useState(0);
  const [months, setMonths] = useState<number | null>(null);
  const [targetDate, setTargetDate] = useState('');

  const reset = () => { setStep(1); setCat(null); setName(''); setTarget(0); setMonths(null); setTargetDate(''); };
  const close = () => { reset(); onClose(); };
  const save = useMutation({
    mutationFn: () => api.createGoal(space.id, { name, icon: cat?.icon ?? 'target', targetAmount: target, targetDate: targetDate || null }),
    onSuccess: async () => { await qc.invalidateQueries(); close(); },
  });

  const chooseMonths = (m: number) => { setMonths(m); setTargetDate(dateAfterMonths(m)); };
  const useTemplate = (t: GoalTemplate | null) => {
    setName(t?.name ?? ''); setTarget(t?.target ?? 0);
    if (t?.months) chooseMonths(t.months); else { setMonths(null); setTargetDate(''); }
    setStep(3);
  };
  const back = () => setStep((s) => (s === 3 ? 2 : 1));
  const ok = name.trim() && target > 0;
  const need = months && target > 0 ? monthlyNeed(target, months) : null;

  return (
    <Sheet open={open} onClose={close} title="Tujuan baru">
      <div className="mb-4 flex items-center gap-3">
        {step > 1 && <button type="button" onClick={back} aria-label="Kembali" className="grid size-9 place-items-center rounded-full hover:bg-muted"><ArrowLeft size={20} /></button>}
        <div className="flex flex-1 gap-1.5" role="progressbar" aria-label="Langkah" aria-valuemin={1} aria-valuemax={3} aria-valuenow={step}>
          {[1, 2, 3].map((n) => <span key={n} className={cx('h-1 flex-1 rounded-full', n <= step ? 'bg-primary' : 'bg-border')} />)}
        </div>
        <span className="text-sm text-muted-foreground">{step} dari 3</span>
      </div>

      {step === 1 && (
        <div>
          <h3 className="text-xl font-extrabold">Mau nabung untuk apa?</h3>
          <p className="mb-4 mt-1 text-sm text-muted-foreground">Pilih yang paling dekat. Nanti tetap bisa diubah.</p>
          <ul className="grid grid-cols-3 gap-2.5" aria-label="Kategori tujuan">
            {GOAL_CATEGORIES.map((c) => (
              <li key={c.key}>
                <button type="button" onClick={() => { setCat(c); setStep(2); }} className="flex h-full w-full flex-col items-center gap-2 rounded-2xl border border-border px-2 py-3.5 text-center text-sm font-semibold hover:border-primary/50 hover:bg-accent/50">
                  <IconTile icon={iconByName(c.icon)} />
                  <span className="leading-tight">{c.label}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {step === 2 && cat && (
        <div>
          <p className="mb-3 inline-flex items-center gap-2 rounded-full bg-muted px-3 py-1.5 text-sm font-semibold"><IconTile icon={iconByName(cat.icon)} className="size-6 rounded-full" />{cat.label}</p>
          <h3 className="text-xl font-extrabold">Mulai dari template?</h3>
          <p className="mb-4 mt-1 text-sm text-muted-foreground">Nominal dan waktunya bisa diubah di langkah berikutnya.</p>
          <button type="button" onClick={() => useTemplate(null)} className="flex w-full items-center gap-3 rounded-2xl border border-dashed border-primary/40 p-3.5 text-left hover:bg-accent/50">
            <span className="grid size-9 place-items-center rounded-full bg-secondary text-primary"><Plus size={18} /></span>
            <span className="min-w-0 flex-1"><span className="block font-bold">Tambah sendiri</span><span className="block text-sm text-muted-foreground">Isi nama dan nominal sesukamu</span></span>
            <ChevronRight size={18} className="text-muted-foreground" aria-hidden />
          </button>
          {cat.templates.length > 0 && (
            <>
              <div className="mb-1 mt-5 flex items-center justify-between text-sm"><h4 className="font-bold">Template</h4><span className="text-muted-foreground">setoran per bulan</span></div>
              <ul className="divide-y divide-border" aria-label="Template">
                {cat.templates.map((t) => (
                  <li key={t.name}>
                    <button type="button" onClick={() => useTemplate(t)} className="flex w-full items-center gap-3 py-3 text-left hover:bg-accent/40">
                      <span className="min-w-0 flex-1"><span className="block font-bold">{t.name}</span><span className="block text-sm text-muted-foreground">{formatRupiah(t.target)} · {t.months ? durationLabel(t.months) : 'tanpa tenggat'}</span></span>
                      {t.months && <span className="num shrink-0 text-sm font-bold text-primary">{formatRupiah(monthlyNeed(t.target, t.months))}/bln</span>}
                      <ChevronRight size={18} className="shrink-0 text-muted-foreground" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}

      {step === 3 && (
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (ok) save.mutate(); }}>
          <Field label="Nama tujuan">{(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} placeholder="Mis. Dana darurat" required />}</Field>
          <Field label="Target nominal">{(id) => <MoneyInput id={id} large value={target} onChange={setTarget} />}</Field>
          <div>
            <p className="mb-2 text-sm font-semibold">Mau tercapai dalam berapa lama?</p>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Jangka waktu">
              {DURATIONS.map((m) => (
                <button key={m} type="button" aria-pressed={months === m} onClick={() => chooseMonths(m)} className={cx('rounded-full border px-3.5 py-1.5 text-sm font-semibold', months === m ? 'border-primary bg-secondary text-primary' : 'border-border text-muted-foreground hover:bg-accent/50')}>{durationLabel(m)}</button>
              ))}
              <button type="button" aria-pressed={months === null && !targetDate} onClick={() => { setMonths(null); setTargetDate(''); }} className={cx('rounded-full border px-3.5 py-1.5 text-sm font-semibold', months === null && !targetDate ? 'border-primary bg-secondary text-primary' : 'border-border text-muted-foreground hover:bg-accent/50')}>Tanpa tenggat</button>
            </div>
          </div>
          <Field label="Tanggal target (opsional)">{(id) => <Input id={id} type="date" value={targetDate} onChange={(e) => { setTargetDate(e.target.value); setMonths(null); }} />}</Field>
          {need !== null && targetDate && (
            <p className="rounded-xl border-l-4 border-primary bg-secondary px-3.5 py-2.5 text-sm" data-testid="monthly-hint">
              Sisihkan <b className="num">{formatRupiah(need)}</b> tiap bulan selama {durationLabel(months!)} supaya tercapai {monthLabel(targetDate.slice(0, 7))}.
            </p>
          )}
          <ErrorNote error={save.error} />
          <Button type="submit" size="lg" shape="pill" className="w-full" disabled={!ok || save.isPending}>Simpan tujuan</Button>
        </form>
      )}
    </Sheet>
  );
}
