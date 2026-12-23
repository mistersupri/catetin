import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Bell, BellRing, ChevronRight, Mail, Send } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button, Card, ErrorNote, IconTile, PageHeader } from '../components/kit';
import { api } from '../lib/api';
import { NotificationCapture } from '../lib/notificationCapture';
import { inboxAlertsOn, setInboxAlerts } from '../lib/inboxAlerts';
import { isNative } from '../lib/platform';
import { useSession } from '../lib/session';

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section><h2 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted-foreground">{title}</h2><Card className="divide-y divide-border py-1">{children}</Card></section>
);

function Row({ icon, title, text, status, to }: { icon: typeof Bell; title: string; text: string; status?: { label: string; on?: boolean }; to: string }) {
  return (
    <Link to={to} className="flex min-h-16 items-center gap-3 py-3">
      <IconTile icon={icon} className="size-10" />
      <span className="min-w-0 flex-1"><span className="block font-semibold">{title}</span><span className="block text-xs text-muted-foreground">{text}</span></span>
      {status && <Badge variant={status.on ? 'success' : 'muted'}>{status.label}</Badge>}
      <ChevronRight size={18} className="shrink-0 text-muted-foreground" aria-hidden />
    </Link>
  );
}

function TelegramCard() {
  const { space } = useSession();
  const qc = useQueryClient();
  const st = useQuery({ queryKey: ['telegram', space.id], queryFn: () => api.telegramStatus(space.id) });
  const code = useMutation({ mutationFn: () => api.telegramCode(space.id) });
  const unlink = useMutation({ mutationFn: () => api.telegramUnlink(space.id), onSuccess: async () => { code.reset(); await qc.invalidateQueries({ queryKey: ['telegram'] }); } });
  const d = st.data;
  return (
    <div className="py-3" data-testid="telegram-card">
      <div className="flex items-center gap-3">
        <IconTile icon={Send} className="size-10" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold">Telegram</p>
          <p className="text-xs text-muted-foreground">Ketik "kopi 18rb" ke bot, masuk ke Kotak masuk</p>
        </div>
        {d && <Badge variant={d.linked ? 'success' : 'muted'}>{!d.available ? 'Belum aktif' : d.linked ? 'Terhubung' : 'Belum'}</Badge>}
      </div>
      {d && !d.available && <p className="mt-2 text-sm text-muted-foreground">Bot Telegram belum diaktifkan di server ini. Pemilik server perlu mengisi token bot (lihat panduan deploy).</p>}
      {d?.available && !d.linked && !code.data && <Button className="mt-3 w-full" variant="secondary" shape="pill" onClick={() => code.mutate()} disabled={code.isPending}>Hubungkan</Button>}
      {d?.available && !d.linked && code.data && (
        <div className="mt-3 space-y-2 rounded-xl bg-secondary p-3.5 text-sm" data-testid="telegram-code">
          <p>Buka <a className="font-bold text-primary underline" href={`https://t.me/${code.data.botUsername}`} target="_blank" rel="noreferrer">@{code.data.botUsername}</a> lalu kirim pesan ini (berlaku 15 menit):</p>
          <p className="num rounded-lg bg-background px-3 py-2 text-center text-lg font-extrabold tracking-widest">/start {code.data.code}</p>
          <Button size="sm" variant="secondary" onClick={() => void st.refetch()}>Sudah kukirim</Button>
        </div>
      )}
      {d?.linked && <Button className="mt-3 w-full" variant="destructive" shape="pill" onClick={() => unlink.mutate()} disabled={unlink.isPending}>Putuskan</Button>}
      <ErrorNote error={code.error ?? unlink.error} />
    </div>
  );
}

function InboxAlertsCard() {
  const [on, setOn] = useState(inboxAlertsOn());
  const [denied, setDenied] = useState(false);
  const toggle = async () => {
    const next = await setInboxAlerts(!on);
    setOn(next); setDenied(!on && !next);
  };
  return (
    <Card className="space-y-2" data-testid="inbox-alerts-card">
      <div className="flex items-center gap-3">
        <IconTile icon={BellRing} className="size-10" />
        <div className="min-w-0 flex-1">
          <h2 className="font-bold">Beri tahu pesan masuk</h2>
          <p className="text-sm text-muted-foreground">Bunyikan notifikasi saat ada catatan baru di Kotak masuk.</p>
        </div>
        <button role="switch" aria-checked={on} aria-label="Beri tahu pesan masuk" onClick={() => void toggle()} className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${on ? 'bg-primary' : 'bg-muted-foreground/30'}`}>
          <span className={`absolute left-0.5 top-0.5 size-6 rounded-full bg-white transition-transform ${on ? 'translate-x-5' : ''}`} />
        </button>
      </div>
      <p className="text-xs text-muted-foreground">Pembayaran dari notifikasi HP diberitahukan langsung, bahkan saat aplikasi tertutup. Pesan dari Telegram dan Gmail diberitahukan saat aplikasi dibuka atau berjalan di latar, karena belum ada layanan push dari server.</p>
      {denied && <p className="text-sm font-semibold text-destructive" role="alert">Izin notifikasi ditolak. Aktifkan lewat Info aplikasi, lalu coba lagi.</p>}
    </Card>
  );
}

export function IntegrationsPage() {
  const { space } = useSession();
  const gmail = useQuery({ queryKey: ['gmail-status'], queryFn: api.gmailStatus });
  const notif = useQuery({ queryKey: ['notif-status'], queryFn: () => NotificationCapture.status(), enabled: isNative });
  return (
    <div className="space-y-5">
      <PageHeader title="Integrasi" subtitle={`Catatan masuk sendiri ke ${space.name}`} />
      <Section title="Otomatis dari HP">
        <Row icon={Bell} title="Notifikasi aplikasi" text={isNative ? 'Bank dan e-wallet' : 'Hanya di aplikasi Android'} to="/kotak-masuk" status={isNative ? { label: notif.data?.enabled ? 'Aktif' : 'Belum aktif', on: notif.data?.enabled } : undefined} />
      </Section>
      {isNative && <InboxAlertsCard />}
      <Section title="Otomatis dari email">
        <Row icon={Mail} title="Gmail" text="Struk dan bukti bayar di kotak masukmu" to="/kotak-masuk" status={gmail.data ? { label: !gmail.data.available ? 'Belum aktif' : gmail.data.connected ? 'Terhubung' : 'Belum', on: gmail.data.connected } : undefined} />
      </Section>
      <Section title="Catat lewat chat">
        <TelegramCard />
      </Section>
      <p className="text-xs text-muted-foreground">Semua catatan otomatis masuk ke Kotak masuk dulu. Kamu yang memutuskan mana yang dicatat, dan pembayaran yang sama dari dua sumber ditandai duplikat.</p>
    </div>
  );
}
