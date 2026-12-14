import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BellRing, CalendarClock, Check, ChevronRight, HandCoins, Landmark, Receipt, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { ReminderItem, ReminderKind, ReminderRepeat, ReminderStatus } from '@catetin/core';
import { Badge } from '@/components/ui/badge';
import { Button, Card, EmptyState, ErrorNote, Field, IconTile, Input, MoneyInput, PageHeader, Select, Sheet, Spinner, cx } from '../components/kit';
import { api } from '../lib/api';
import { dateLabel, formatRupiah, todayStr } from '../lib/format';
import { disableNotifications, enableNotifications, notificationsAvailable, notificationsWanted, syncNotifications } from '../lib/reminderNotify';
import { useSession } from '../lib/session';

const KIND: Record<ReminderKind, { label: string; icon: typeof Receipt }> = {
  tagihan: { label: 'Tagihan', icon: Receipt }, hutang: { label: 'Hutang', icon: HandCoins },
  piutang: { label: 'Piutang', icon: Landmark }, lainnya: { label: 'Lainnya', icon: CalendarClock },
};
const REPEAT: Record<ReminderRepeat, string> = { none: 'Tidak berulang', weekly: 'Tiap minggu', monthly: 'Tiap bulan', yearly: 'Tiap tahun' };
const LEAD = [['0', 'Pada hari H'], ['1', '1 hari sebelumnya'], ['3', '3 hari sebelumnya'], ['7', '7 hari sebelumnya']] as const;

const SECTIONS: Array<{ status: ReminderStatus[]; title: string }> = [
  { status: ['overdue'], title: 'Terlambat' },
  { status: ['today', 'soon'], title: 'Segera' },
  { status: ['later'], title: 'Nanti' },
];

function when(i: ReminderItem): string {
  if (i.daysLeft < 0) return `Terlambat ${-i.daysLeft} hari`;
  if (i.daysLeft === 0) return 'Hari ini';
  if (i.daysLeft === 1) return 'Besok';
  return `${i.daysLeft} hari lagi`;
}

export function RemindersPage() {
  const { space } = useSession();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [notify, setNotify] = useState(notificationsWanted());
  const [denied, setDenied] = useState(false);
  const q = useQuery({ queryKey: ['reminders', space.id], queryFn: () => api.reminders(space.id) });
  const items = q.data?.items ?? [];
  useEffect(() => { if (q.data) void syncNotifications(q.data.items); }, [q.data]);
  const refresh = () => qc.invalidateQueries();
  const done = useMutation({ mutationFn: (id: string) => api.doneReminder(space.id, id), onSuccess: refresh });
  const remove = useMutation({ mutationFn: (id: string) => api.deleteReminder(space.id, id), onSuccess: refresh });

  const toggleNotify = async () => {
    if (notify) { await disableNotifications(); setNotify(false); return; }
    const ok = await enableNotifications(items);
    setDenied(!ok); setNotify(ok);
  };

  return (
    <div className="space-y-4">
      <PageHeader title="Pengingat" subtitle="Tagihan, hutang, dan piutang yang akan jatuh tempo" action={<Button size="sm" variant="secondary" shape="pill" onClick={() => setOpen(true)}>+ Pengingat</Button>} />
      {notificationsAvailable ? (
        <Card className="flex items-center gap-3">
          <IconTile icon={BellRing} />
          <div className="min-w-0 flex-1">
            <p className="font-bold">Notifikasi di HP</p>
            <p className="text-sm text-muted-foreground">{denied ? 'Izin notifikasi ditolak. Aktifkan dari pengaturan Android.' : 'Diingatkan pukul 09.00 di hari jatuh tempo dan sebelumnya.'}</p>
          </div>
          <Button size="sm" variant={notify ? 'secondary' : 'default'} onClick={() => void toggleNotify()} aria-pressed={notify}>{notify ? 'Aktif' : 'Nyalakan'}</Button>
        </Card>
      ) : (
        <p className="rounded-xl bg-muted px-3.5 py-2.5 text-sm text-muted-foreground">Pengingat tampil di sini dan di Beranda. Notifikasi ke HP tersedia di aplikasi Android Catetin.</p>
      )}
      <Link to="/pengingat-harian" className="flex items-center gap-3 rounded-2xl border border-border px-4 py-3 hover:bg-accent/40">
        <IconTile icon={CalendarClock} />
        <span className="min-w-0 flex-1"><span className="block font-bold">Pengingat harian</span><span className="block text-sm text-muted-foreground">Diingatkan untuk mencatat tiap hari</span></span>
        <ChevronRight size={18} className="text-muted-foreground" aria-hidden />
      </Link>
      {!q.data ? <Spinner /> : items.length === 0 ? (
        <Card><EmptyState icon={BellRing} title="Belum ada pengingat" text="Tambahkan tagihan atau cicilan. Hutang dan piutang yang punya jatuh tempo muncul di sini otomatis." action={<Button onClick={() => setOpen(true)}>Tambah pengingat</Button>} /></Card>
      ) : (
        SECTIONS.map((s) => {
          const list = items.filter((i) => s.status.includes(i.status));
          if (list.length === 0) return null;
          return (
            <section key={s.title} aria-label={s.title}>
              <h2 className={cx('mb-2 text-sm font-bold', s.title === 'Terlambat' ? 'text-expense' : 'text-muted-foreground')}>{s.title}</h2>
              <ul className="space-y-3">
                {list.map((i) => {
                  const Icon = KIND[i.kind].icon;
                  return (
                    <li key={i.key}>
                      <Card className="flex items-center gap-3" data-testid="reminder-row">
                        <IconTile icon={Icon} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-bold">{i.title}</p>
                          <p className="text-xs text-muted-foreground">
                            <span className={cx('font-semibold', i.status === 'overdue' && 'text-expense', (i.status === 'today' || i.status === 'soon') && 'text-warning')}>{when(i)}</span>
                            {' · '}{dateLabel(i.dueDate)}{i.repeat !== 'none' && ` · ${REPEAT[i.repeat].toLowerCase()}`}
                          </p>
                        </div>
                        <div className="flex shrink-0 flex-col items-end gap-1.5">
                          {i.amount ? <p className="num text-sm font-bold">{formatRupiah(i.amount)}</p> : null}
                          {i.source === 'debt'
                            ? <Link to="/hutang"><Badge variant="muted">Dari hutang piutang</Badge></Link>
                            : (
                              <span className="flex items-center gap-1">
                                <Button size="sm" variant="secondary" onClick={() => done.mutate(i.id)} aria-label={`Tandai selesai ${i.title}`}><Check size={16} />{i.repeat === 'none' ? 'Selesai' : 'Sudah'}</Button>
                                <button aria-label={`Hapus ${i.title}`} onClick={() => remove.mutate(i.id)} className="grid size-9 place-items-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive"><Trash2 size={16} /></button>
                              </span>
                            )}
                        </div>
                      </Card>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })
      )}
      <ErrorNote error={done.error ?? remove.error} />
      <NewReminderSheet open={open} onClose={() => setOpen(false)} />
    </div>
  );
}

function NewReminderSheet({ open, onClose }: { open: boolean; onClose(): void }) {
  const { space } = useSession();
  const qc = useQueryClient();
  const [kind, setKind] = useState<ReminderKind>('tagihan');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState(0);
  const [dueDate, setDueDate] = useState(todayStr());
  const [repeat, setRepeat] = useState<ReminderRepeat>('none');
  const [lead, setLead] = useState('3');
  const save = useMutation({
    mutationFn: () => api.createReminder(space.id, { kind, title, amount: amount || null, dueDate, repeat, remindDaysBefore: Number(lead) }),
    onSuccess: async () => { await qc.invalidateQueries(); setTitle(''); setAmount(0); setRepeat('none'); onClose(); },
  });
  return (
    <Sheet open={open} onClose={onClose} title="Pengingat baru">
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (title.trim()) save.mutate(); }}>
        <Field label="Jenis">{(id) => <Select id={id} value={kind} onChange={(e) => setKind(e.target.value as ReminderKind)}>{Object.entries(KIND).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</Select>}</Field>
        <Field label="Judul">{(id) => <Input id={id} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Mis. Listrik, cicilan motor" maxLength={80} />}</Field>
        <Field label="Nominal (opsional)">{(id) => <MoneyInput id={id} value={amount} onChange={setAmount} />}</Field>
        <Field label="Jatuh tempo">{(id) => <Input id={id} type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />}</Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Ulangi">{(id) => <Select id={id} value={repeat} onChange={(e) => setRepeat(e.target.value as ReminderRepeat)}>{Object.entries(REPEAT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>}</Field>
          <Field label="Ingatkan">{(id) => <Select id={id} value={lead} onChange={(e) => setLead(e.target.value)}>{LEAD.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>}</Field>
        </div>
        <ErrorNote error={save.error} />
        <Button type="submit" size="lg" shape="pill" className="w-full" disabled={!title.trim() || !dueDate || save.isPending}>Simpan pengingat</Button>
      </form>
    </Sheet>
  );
}
