import { ArrowLeft, BellRing } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Card, Field, IconTile, Input, PageHeader } from '../components/kit';
import { applyDaily, notificationsAvailable, readDaily } from '../lib/reminderNotify';

export function DailyReminderPage() {
  const [s, setS] = useState(readDaily());
  const [denied, setDenied] = useState(false);
  const save = async (next: typeof s) => {
    setS(next);
    setDenied(!(await applyDaily(next)));
  };
  return (
    <div className="space-y-4">
      <Link to="/pengingat" className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary"><ArrowLeft size={16} aria-hidden />Pengingat</Link>
      <PageHeader title="Pengingat harian" subtitle="Biar pencatatanmu tidak bolong" />
      <Card className="bg-muted/60">
        <p className="mb-2 text-center text-xs text-muted-foreground">Tampilannya nanti kira-kira begini</p>
        <div className="flex items-center gap-3 rounded-2xl bg-background p-3">
          <IconTile icon={BellRing} />
          <div className="min-w-0 flex-1"><p className="text-sm font-bold">Catetin</p><p className="text-sm text-muted-foreground">Jangan lupa catat pengeluaran hari ini ya</p></div>
          <span className="num shrink-0 text-xs text-muted-foreground">{s.time}</span>
        </div>
      </Card>
      <Card className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div><p className="font-bold">Ingatkan aku tiap hari</p><p className="text-sm text-muted-foreground">Pengingat mati, kamu tidak akan dapat notifikasi.</p></div>
          <button
            role="switch" aria-checked={s.on} aria-label="Ingatkan aku tiap hari" onClick={() => void save({ ...s, on: !s.on })}
            className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${s.on ? 'bg-primary' : 'bg-border'}`}
          ><span className={`absolute left-0.5 top-0.5 size-6 rounded-full bg-white transition-transform ${s.on ? 'translate-x-5' : ''}`} /></button>
        </div>
        <Field label="Jam">{(id) => <Input id={id} type="time" value={s.time} onChange={(e) => e.target.value && void save({ ...s, time: e.target.value })} />}</Field>
        {denied && <p role="alert" className="text-sm font-semibold text-expense">Izin notifikasi ditolak. Aktifkan dari pengaturan Android.</p>}
        {!notificationsAvailable && <p className="text-sm text-muted-foreground">Pengaturan tersimpan di perangkat ini. Notifikasinya hanya muncul di aplikasi Android Catetin.</p>}
        {s.on && notificationsAvailable && <Button variant="secondary" size="sm" onClick={() => void save({ ...s, on: false })}>Matikan</Button>}
      </Card>
    </div>
  );
}
