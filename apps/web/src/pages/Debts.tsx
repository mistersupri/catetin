import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { HandCoins, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { Debt, DebtKind } from '@catetin/core';
import { Button, Card, EmptyState, ErrorNote, Field, Input, Money, MoneyInput, PageHeader, ProgressBar, Segmented, Select, Sheet, Spinner } from '../components/kit';
import { api } from '../lib/api';
import { dateLabel, formatRupiah } from '../lib/format';
import { useSession } from '../lib/session';

const LEAD = [['0', 'Pada hari H'], ['1', '1 hari sebelumnya'], ['3', '3 hari sebelumnya'], ['7', '7 hari sebelumnya'], ['14', '14 hari sebelumnya']] as const;

export function DebtsPage() {
  const { space } = useSession();
  const qc = useQueryClient();
  const [kind, setKind] = useState<DebtKind>('hutang');
  const [open, setOpen] = useState(false);
  const [person, setPerson] = useState('');
  const [amount, setAmount] = useState(0);
  const [dueDate, setDueDate] = useState('');
  const [lead, setLead] = useState('3');
  const [note, setNote] = useState('');
  const [editing, setEditing] = useState<Debt | null>(null);
  const [paying, setPaying] = useState<Debt | null>(null);
  const [payAmount, setPayAmount] = useState(0);
  const q = useQuery({ queryKey: ['debts', space.id], queryFn: () => api.debts(space.id) });
  const done = () => qc.invalidateQueries();
  const create = useMutation({
    mutationFn: () => api.createDebt(space.id, { kind, person, amount, dueDate: dueDate || null, note, remindDaysBefore: Number(lead) }),
    onSuccess: async () => { await done(); closeForm(); },
  });
  const edit = useMutation({
    mutationFn: () => api.editDebt(space.id, editing!.id, { person, amount, dueDate: dueDate || null, note, remindDaysBefore: Number(lead) }),
    onSuccess: async () => { await done(); closeForm(); },
  });
  const pay = useMutation({
    mutationFn: () => api.payDebt(space.id, paying!.id, payAmount),
    onSuccess: async () => { await done(); setPaying(null); setPayAmount(0); },
  });
  const remove = useMutation({ mutationFn: (id: string) => api.deleteDebt(space.id, id), onSuccess: done });

  const closeForm = () => { setOpen(false); setEditing(null); setPerson(''); setAmount(0); setDueDate(''); setNote(''); setLead('3'); create.reset(); edit.reset(); };
  const startEdit = (x: Debt) => {
    setEditing(x); setKind(x.kind); setPerson(x.person); setAmount(x.amount); setDueDate(x.dueDate ?? ''); setNote(x.note); setLead(String(x.remindDaysBefore)); setOpen(true);
  };
  const save = editing ? edit : create;

  const items = (q.data?.items ?? []).filter((x) => x.kind === kind);
  const wording = kind === 'hutang' ? { person: 'Utang ke', action: 'Bayar', add: 'Catat hutang' } : { person: 'Piutang dari', action: 'Terima', add: 'Catat piutang' };
  return (
    <div className="space-y-4">
      <PageHeader title="Hutang piutang" subtitle="Siapa berutang ke siapa" action={<Button size="sm" variant="secondary" shape="pill" onClick={() => setOpen(true)}>+ Catat</Button>} />
      <div className="grid grid-cols-2 gap-3">
        <Card><p className="text-xs font-semibold text-muted-foreground">Total hutang (aku pinjam)</p><p className="mt-1 text-lg font-extrabold" data-testid="total-hutang"><Money value={q.data?.totalHutang ?? 0} tone="expense" /></p></Card>
        <Card><p className="text-xs font-semibold text-muted-foreground">Total piutang (aku pinjamkan)</p><p className="mt-1 text-lg font-extrabold" data-testid="total-piutang"><Money value={q.data?.totalPiutang ?? 0} tone="income" /></p></Card>
      </div>
      <Segmented<DebtKind> label="Jenis" value={kind} onChange={setKind} options={[{ value: 'hutang', label: 'Hutang' }, { value: 'piutang', label: 'Piutang' }]} />
      {!q.data ? <Spinner /> : items.length === 0 ? (
        <Card><EmptyState icon={HandCoins} title={`Belum ada ${kind}`} text={kind === 'hutang' ? 'Catat uang yang kamu pinjam supaya tidak lupa membayar.' : 'Catat uang yang kamu pinjamkan, atau gunakan Split bill.'} /></Card>
      ) : (
        <ul className="space-y-3" aria-label={`Daftar ${kind}`}>
          {items.map((x) => {
            const left = x.amount - x.paidAmount;
            return (
              <li key={x.id}>
                <Card data-testid="debt-card">
                  <div className="flex items-center gap-3">
                    <span className="grid size-11 shrink-0 place-items-center rounded-full bg-secondary font-extrabold text-secondary-foreground" aria-hidden>{x.person[0]?.toUpperCase()}</span>
                    <div className="min-w-0 flex-1"><p className="truncate font-bold">{x.person}</p><p className="text-xs text-muted-foreground">{[x.note, x.dueDate && `jatuh tempo ${dateLabel(x.dueDate)}`].filter(Boolean).join(' · ') || wording.person}</p></div>
                    <button aria-label={`Ubah catatan ${x.person}`} onClick={() => startEdit(x)} className="grid size-9 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"><Pencil size={16} /></button>
                    <button aria-label={`Hapus catatan ${x.person}`} onClick={() => remove.mutate(x.id)} className="grid size-9 shrink-0 place-items-center rounded-lg text-muted-foreground hover:hover:bg-destructive/10 hover:text-destructive"><Trash2 size={16} /></button>
                  </div>
                  <div className="mt-3 flex justify-between text-sm"><span className="num font-bold">{left === 0 ? 'Lunas' : `Sisa ${formatRupiah(left)}`}</span><span className="num text-muted-foreground">dari {formatRupiah(x.amount)}</span></div>
                  <div className="my-2"><ProgressBar ratio={x.paidAmount / x.amount} label={`Pelunasan ${x.person}`} /></div>
                  {left > 0 && <Button size="sm" variant="secondary" onClick={() => { setPaying(x); setPayAmount(left); }}>{wording.action}</Button>}
                </Card>
              </li>
            );
          })}
        </ul>
      )}
      <ErrorNote error={remove.error} />
      <Sheet open={open} onClose={closeForm} title={editing ? 'Ubah catatan' : 'Catat hutang piutang'}>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
          {!editing && <Segmented<DebtKind> label="Jenis catatan" value={kind} onChange={setKind} options={[{ value: 'hutang', label: 'Hutang · aku pinjam' }, { value: 'piutang', label: 'Piutang · aku pinjamkan' }]} />}
          <Field label={kind === 'hutang' ? 'Pinjam dari' : 'Dipinjam oleh'}>{(id) => <Input id={id} value={person} onChange={(e) => setPerson(e.target.value)} placeholder="Nama" />}</Field>
          <Field label="Nominal" hint={editing && editing.paidAmount > 0 ? `Sudah dibayar ${formatRupiah(editing.paidAmount)}, nominal tidak bisa lebih kecil.` : undefined}>{(id) => <MoneyInput id={id} large value={amount} onChange={setAmount} />}</Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Jatuh tempo (opsional)">{(id) => <Input id={id} type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />}</Field>
            <Field label="Ingatkan">{(id) => <Select id={id} value={lead} onChange={(e) => setLead(e.target.value)} disabled={!dueDate}>{LEAD.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>}</Field>
          </div>
          <Field label="Catatan (opsional)">{(id) => <Input id={id} value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder="Untuk apa" />}</Field>
          <ErrorNote error={save.error} />
          <Button type="submit" size="lg" shape="pill" className="w-full" disabled={!person.trim() || amount <= 0 || save.isPending}>{editing ? 'Simpan perubahan' : 'Simpan'}</Button>
        </form>
      </Sheet>
      <Sheet open={!!paying} onClose={() => setPaying(null)} title={`${wording.action} · ${paying?.person ?? ''}`}>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); pay.mutate(); }}>
          <Field label="Nominal">{(id) => <MoneyInput id={id} large autoFocus value={payAmount} onChange={setPayAmount} />}</Field>
          <ErrorNote error={pay.error} />
          <Button type="submit" size="lg" shape="pill" className="w-full" disabled={payAmount <= 0 || pay.isPending}>Simpan</Button>
        </form>
      </Sheet>
    </div>
  );
}
