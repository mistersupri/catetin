import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { useState } from 'react';
import type { BudgetRollover } from '@catetin/core';
import { Button, ErrorNote, Field, Input, MoneyInput, Segmented, Select, Sheet, cx } from '../../components/kit';
import { api } from '../../lib/api';
import { currentMonth, formatRupiah, rupiahCompact } from '../../lib/format';
import { useSession } from '../../lib/session';

type Period = 'monthly' | 'range';
type Mode = 'nominal' | 'percent';

const ROLLOVER: Array<{ value: BudgetRollover; title: string; text: (cat: string, amount: number) => string }> = [
  { value: 'none', title: 'Tidak dibawa', text: (c, a) => `Tiap bulan mulai lagi dari ${formatRupiah(a)}${c ? ` untuk ${c}` : ''}.` },
  { value: 'carry', title: 'Sisanya ditambahkan', text: (_c, a) => `Sisa ${rupiahCompact(Math.round(a * 0.2))} bulan ini, bulan depan batasnya jadi ${rupiahCompact(Math.round(a * 1.2))}.` },
  { value: 'carry_net', title: 'Sisa ditambahkan, kelebihan dikurangi', text: (_c, a) => `Lewat ${rupiahCompact(Math.round(a * 0.15))} bulan ini, bulan depan batasnya jadi ${rupiahCompact(Math.round(a * 0.85))}.` },
];

const Choice = ({ selected, title, text, onClick }: { selected: boolean; title: string; text: string; onClick(): void }) => (
  <button type="button" role="radio" aria-checked={selected} onClick={onClick} className={cx('w-full rounded-2xl border p-3.5 text-left', selected ? 'border-primary bg-secondary' : 'border-border hover:bg-accent/40')}>
    <span className="block font-bold">{title}</span>
    <span className="mt-0.5 block text-sm text-muted-foreground">{text}</span>
  </button>
);

/** "Buat anggaran" in three steps: category and period, limit, then what to do with what is left over. */
export function BudgetWizard({ open, onClose, categories }: { open: boolean; onClose(): void; categories: Array<{ id: string; name: string }> }) {
  const { space } = useSession();
  const qc = useQueryClient();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [categoryId, setCategoryId] = useState('');
  const [period, setPeriod] = useState<Period>('monthly');
  const [from, setFrom] = useState(currentMonth());
  const [to, setTo] = useState(currentMonth());
  const [mode, setMode] = useState<Mode>('nominal');
  const [amount, setAmount] = useState(0);
  const [percent, setPercent] = useState('');
  const [rollover, setRollover] = useState<BudgetRollover>('none');

  const suggest = useQuery({
    queryKey: ['budget-suggest', space.id, categoryId], enabled: open && !!categoryId && step >= 2,
    queryFn: () => api.budgetSuggest(space.id, categoryId, currentMonth()),
  });
  const sg = suggest.data;
  const cat = categories.find((c) => c.id === categoryId);
  const pct = Number(percent.replace(',', '.'));
  const effective = mode === 'percent' ? Math.round(((sg?.averageIncome ?? 0) * (Number.isFinite(pct) ? pct : 0)) / 100) : amount;

  const reset = () => { setStep(1); setCategoryId(''); setPeriod('monthly'); setMode('nominal'); setAmount(0); setPercent(''); setRollover('none'); };
  const close = () => { reset(); onClose(); };
  const save = useMutation({
    mutationFn: () => api.setBudget(space.id, { categoryId, amount: effective, rollover, startMonth: period === 'range' ? from : null, endMonth: period === 'range' ? to : null }),
    onSuccess: async () => { await qc.invalidateQueries(); close(); },
  });
  const rangeOk = period === 'monthly' || (!!from && !!to && to >= from);
  const step1Ok = !!categoryId && rangeOk;

  return (
    <Sheet open={open} onClose={close} title="Buat anggaran">
      <div className="mb-4 flex items-center gap-3">
        {step > 1 && <button type="button" onClick={() => setStep((s) => (s === 3 ? 2 : 1))} aria-label="Kembali" className="grid size-9 place-items-center rounded-full hover:bg-muted"><ArrowLeft size={20} /></button>}
        <div className="flex flex-1 gap-1.5" role="progressbar" aria-label="Langkah" aria-valuemin={1} aria-valuemax={3} aria-valuenow={step}>
          {[1, 2, 3].map((n) => <span key={n} className={cx('h-1 flex-1 rounded-full', n <= step ? 'bg-primary' : 'bg-border')} />)}
        </div>
        <span className="text-sm text-muted-foreground">{step} dari 3</span>
      </div>

      {step === 1 && (
        <div className="space-y-4">
          <Field label="Kategori">
            {(id) => (
              <Select id={id} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                <option value="">Pilih kategori…</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            )}
          </Field>
          <h3 className="text-lg font-extrabold">Berlaku berapa lama?</h3>
          <div className="space-y-2.5" role="radiogroup" aria-label="Berlaku berapa lama">
            <Choice selected={period === 'monthly'} title="Berulang · tiap bulan" text="Diperbarui tiap bulan sampai kamu hapus." onClick={() => setPeriod('monthly')} />
            <Choice selected={period === 'range'} title="Bulan tertentu" text="Pilih bulan mulai dan selesai. Tidak berulang setelahnya." onClick={() => setPeriod('range')} />
          </div>
          {period === 'range' && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Mulai">{(id) => <Input id={id} type="month" value={from} onChange={(e) => setFrom(e.target.value)} />}</Field>
              <Field label="Selesai">{(id) => <Input id={id} type="month" value={to} min={from} onChange={(e) => setTo(e.target.value)} />}</Field>
            </div>
          )}
          {period === 'range' && !rangeOk && <p role="alert" className="text-sm font-semibold text-expense">Bulan selesai tidak boleh sebelum bulan mulai.</p>}
          <Button size="lg" shape="pill" className="w-full" disabled={!step1Ok} onClick={() => setStep(2)}>Lanjut</Button>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4">
          <h3 className="text-lg font-extrabold">Batas belanja {cat?.name}</h3>
          <Segmented<Mode> label="Cara menentukan" value={mode} onChange={setMode} options={[{ value: 'nominal', label: 'Nominal' }, { value: 'percent', label: '% pemasukan' }]} />
          {mode === 'nominal' ? (
            <>
              <Field label="Batas per bulan">{(id) => <MoneyInput id={id} large value={amount} onChange={setAmount} />}</Field>
              <div className="flex flex-wrap gap-2" aria-label="Saran nominal">
                {!!sg?.lastMonth && <button type="button" onClick={() => setAmount(sg.lastMonth)} className="rounded-full border border-border px-3.5 py-1.5 text-sm font-semibold hover:bg-accent/50">Bulan lalu <b className="num">{rupiahCompact(sg.lastMonth)}</b></button>}
                {!!sg?.average && <button type="button" onClick={() => setAmount(sg.average)} className="rounded-full border border-border px-3.5 py-1.5 text-sm font-semibold hover:bg-accent/50">Rata-rata <b className="num">{rupiahCompact(sg.average)}</b></button>}
              </div>
            </>
          ) : (
            <>
              <Field label="Persen dari pemasukan" hint={sg?.averageIncome ? `Rata-rata pemasukan 3 bulan terakhir ${formatRupiah(sg.averageIncome)}` : 'Belum ada data pemasukan 3 bulan terakhir. Pakai nominal saja.'}>
                {(id) => <Input id={id} inputMode="decimal" value={percent} onChange={(e) => setPercent(e.target.value.replace(/[^\d.,]/g, ''))} placeholder="Mis. 10" />}
              </Field>
              {effective > 0 && <p className="rounded-xl bg-secondary px-3.5 py-2.5 text-sm" data-testid="percent-result">Sama dengan <b className="num">{formatRupiah(effective)}</b> per bulan.</p>}
            </>
          )}
          <Button size="lg" shape="pill" className="w-full" disabled={effective <= 0} onClick={() => setStep(3)}>Lanjut</Button>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-4">
          <h3 className="text-lg font-extrabold">Kalau ada sisa di akhir bulan?</h3>
          <p className="-mt-2 text-sm text-muted-foreground">Contoh anggaran {cat?.name} {formatRupiah(effective)}.</p>
          <div className="space-y-2.5" role="radiogroup" aria-label="Sisa di akhir bulan">
            {ROLLOVER.map((r) => <Choice key={r.value} selected={rollover === r.value} title={r.title} text={r.text('', effective)} onClick={() => setRollover(r.value)} />)}
          </div>
          <ErrorNote error={save.error} />
          <Button size="lg" shape="pill" className="w-full" disabled={save.isPending} onClick={() => save.mutate()}>Simpan anggaran</Button>
        </div>
      )}
    </Sheet>
  );
}
