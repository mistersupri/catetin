import { Wallet } from 'lucide-react';
import { useState } from 'react';
import { nextPayday, safeToSpend, type ReminderItem } from '@catetin/core';
import { Button, Card, Field, Input, Sheet, usePrivacy } from '../../components/kit';
import { dateLabel, formatRupiah, todayStr } from '../../lib/format';

const KEY = 'catetin.payday';
const read = (): number | null => {
  const n = Number(localStorage.getItem(KEY));
  return Number.isInteger(n) && n >= 1 && n <= 31 ? n : null;
};

/**
 * "Aman dipakai": balance minus the bills and debts due before the next payday, spread over the days left.
 * The payday is kept on this device only.
 */
export function SafeToSpendCard({ balance, reminders }: { balance: number; reminders: ReminderItem[] }) {
  const privacy = usePrivacy();
  const [day, setDay] = useState<number | null>(read());
  const [edit, setEdit] = useState(false);
  const [draft, setDraft] = useState('25');
  const mask = (v: number) => (privacy.hidden ? 'Rp ••••••' : formatRupiah(v));
  const save = () => {
    const n = Number(draft);
    if (!Number.isInteger(n) || n < 1 || n > 31) return;
    localStorage.setItem(KEY, String(n));
    setDay(n); setEdit(false);
  };
  const today = todayStr();
  const r = day ? safeToSpend(balance, reminders, today, nextPayday(today, day)) : null;
  return (
    <>
      {!r ? (
        <Card data-testid="safe-card" className="flex items-center gap-3 border-dashed">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-muted text-primary" aria-hidden><Wallet className="size-5" /></span>
          <div className="min-w-0 flex-1"><p className="font-bold">Aman dipakai sampai gajian</p><p className="text-sm text-muted-foreground">Isi tanggal gajianmu, Catetin hitung sisa uang yang aman dipakai per hari.</p></div>
          <Button size="sm" variant="secondary" onClick={() => setEdit(true)}>Atur</Button>
        </Card>
      ) : (
        <section aria-label="Aman dipakai" data-testid="safe-card" className="rounded-3xl border-2 border-teal-500/70 bg-teal-50 p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0"><h2 className="text-base font-bold">Aman dipakai</h2><p className="text-sm text-muted-foreground">Sampai {dateLabel(r.payday)}, gajian berikutnya</p></div>
            <span className="shrink-0 rounded-full bg-white/80 px-3 py-1 text-xs font-bold text-slate-700">{r.daysLeft} hari lagi</span>
          </div>
          <p className="num mt-3 text-3xl font-extrabold tracking-tight" data-testid="safe-amount">{mask(r.safe)}</p>
          <p className="mt-1 text-sm" data-testid="safe-perday">Sekitar <b className="num">{mask(r.perDay)}</b> per hari sampai gajian.</p>
          <p className="mt-2 text-xs text-muted-foreground" data-testid="safe-reserved">
            {r.reservedCount > 0 ? `${r.reservedCount} tagihan atau hutang senilai ${mask(r.reserved)} sudah disisihkan dari saldo ${mask(r.balance)}.` : `Belum ada tagihan atau hutang sebelum gajian. Dihitung dari saldo ${mask(r.balance)}.`}
          </p>
          <p className="mt-2 text-xs text-muted-foreground">Gajian tiap tanggal {day} · <button className="font-bold text-primary" onClick={() => { setDraft(String(day)); setEdit(true); }}>Ubah</button></p>
        </section>
      )}
      <Sheet open={edit} onClose={() => setEdit(false)} title="Tanggal gajian">
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save(); }}>
          <Field label="Gajian tiap tanggal" hint="Disimpan di HP ini saja. Tanggal 31 dipakai sebagai akhir bulan di bulan yang lebih pendek.">{(id) => <Input id={id} type="number" inputMode="numeric" min={1} max={31} value={draft} onChange={(e) => setDraft(e.target.value)} />}</Field>
          <Button type="submit" size="lg" shape="pill" className="w-full" disabled={!(Number(draft) >= 1 && Number(draft) <= 31)}>Simpan</Button>
        </form>
      </Sheet>
    </>
  );
}
