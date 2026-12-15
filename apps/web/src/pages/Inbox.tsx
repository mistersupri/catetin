import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Browser } from '@capacitor/browser';
import { App as CapApp } from '@capacitor/app';
import { Bell, BellRing, ChevronDown, Inbox, Mail, Send, RefreshCw, Unplug } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { CaptureView } from '@catetin/core';
import { Badge } from '@/components/ui/badge';
import { Button, Card, EmptyState, ErrorNote, IconTile, Money, PageHeader, Spinner } from '../components/kit';
import { AddTransactionSheet } from '../features/transactions/AddTransactionSheet';
import { api } from '../lib/api';
import { NotificationCapture } from '../lib/notificationCapture';
import { isNative } from '../lib/platform';
import { useSession } from '../lib/session';

const SOURCE = { notification: { label: 'Notifikasi', icon: Bell }, gmail: { label: 'Email', icon: Mail }, telegram: { label: 'Telegram', icon: Send } } as const;
const timeLabel = (iso: string) => new Date(iso).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
const localDate = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

function GmailCard() {
  const { space } = useSession();
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const status = useQuery({ queryKey: ['gmail-status'], queryFn: api.gmailStatus });
  const refresh = () => { void qc.invalidateQueries({ queryKey: ['gmail-status'] }); void qc.invalidateQueries({ queryKey: ['captures'] }); void qc.invalidateQueries({ queryKey: ['capture-counts'] }); };
  const sync = useMutation({ mutationFn: api.gmailSync, onSuccess: refresh });
  const connect = useMutation({
    mutationFn: async () => (await api.gmailConnect(space.id)).url,
    onSuccess: (url) => { if (isNative) void Browser.open({ url }); else window.location.assign(url); },
  });
  const disconnect = useMutation({ mutationFn: api.gmailDisconnect, onSuccess: refresh });

  // Back from Google (browser) or from the system browser (app): pick up the new connection.
  const result = params.get('gmail');
  useEffect(() => { if (result) { refresh(); setParams({}, { replace: true }); } /* eslint-disable-next-line */ }, [result]);
  useEffect(() => {
    if (!isNative) return;
    const h = CapApp.addListener('resume', refresh);
    return () => { void h.then((x) => x.remove()); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const firstSync = useRef(false);
  const s = status.data;
  useEffect(() => {
    if (s?.connected && s.lastSyncAt === null && !firstSync.current) { firstSync.current = true; sync.mutate(); }
  }, [s]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Card className="space-y-3" data-testid="gmail-card">
      <div className="flex items-center gap-3">
        <IconTile icon={Mail} className="size-10" />
        <div className="min-w-0 flex-1">
          <h2 className="font-bold">Gmail</h2>
          <p className="truncate text-sm text-muted-foreground">
            {!s ? 'Memuat…' : s.connected ? s.email : s.available ? 'Belum tersambung' : 'Belum diaktifkan di server ini'}
          </p>
        </div>
        {s?.connected && <Badge>Tersambung</Badge>}
      </div>
      {result === 'denied' && <p role="alert" className="text-sm font-medium text-warning">Izin Gmail tidak diberikan, jadi tidak ada yang tersambung.</p>}
      {result === 'error' && <p role="alert" className="text-sm font-medium text-destructive">Gagal menyambungkan Gmail. Coba lagi.</p>}
      {s && !s.connected && s.available && (
        <>
          <p className="text-sm text-muted-foreground">
            Catetin membaca email pembayaran atau struk (izin baca saja, tidak bisa mengubah atau mengirim email). Yang disimpan hanya nominal, nama toko, waktu, dan nomor referensi. Isi email tidak disimpan.
            {s.readsWithAi && ' Teks email dikirim ke Gemini (Google) untuk dibaca.'}
          </p>
          <Button className="w-full" onClick={() => connect.mutate()} disabled={connect.isPending}>
            <Mail size={18} aria-hidden /> {connect.isPending ? 'Membuka Google…' : 'Sambungkan Gmail'}
          </Button>
          <ErrorNote error={connect.error} />
        </>
      )}
      {s?.connected && (
        <>
          <p className="text-xs text-muted-foreground" data-testid="gmail-last-sync">
            {s.lastSyncAt ? `Terakhir dicek ${timeLabel(s.lastSyncAt)}. Otomatis dicek berkala.` : 'Belum pernah dicek.'}
          </p>
          {sync.data && (
            <p role="status" className="text-sm font-medium" data-testid="gmail-sync-result">
              {sync.data.fetched} email diperiksa: {sync.data.added} baru, {sync.data.duplicates} duplikat disembunyikan.
            </p>
          )}
          <ErrorNote error={sync.error ?? disconnect.error} />
          <div className="flex gap-2">
            <Button variant="secondary" className="flex-1" onClick={() => sync.mutate()} disabled={sync.isPending}>
              <RefreshCw size={16} className={sync.isPending ? 'animate-spin' : ''} aria-hidden /> {sync.isPending ? 'Memeriksa…' : 'Cek sekarang'}
            </Button>
            <Button variant="ghost" onClick={() => disconnect.mutate()} disabled={disconnect.isPending}><Unplug size={16} aria-hidden /> Putuskan</Button>
          </div>
        </>
      )}
    </Card>
  );
}

function NotificationCard() {
  const qc = useQueryClient();
  const status = useQuery({ queryKey: ['notif-status'], queryFn: () => NotificationCapture.status(), enabled: isNative });
  useEffect(() => {
    if (!isNative) return;
    const h = CapApp.addListener('resume', () => void qc.invalidateQueries({ queryKey: ['notif-status'] }));
    return () => { void h.then((x) => x.remove()); };
  }, [qc]);
  const on = isNative && status.data?.enabled;
  return (
    <Card className="space-y-3" data-testid="notification-card">
      <div className="flex items-center gap-3">
        <IconTile icon={Bell} className="size-10" />
        <div className="min-w-0 flex-1">
          <h2 className="font-bold">Notifikasi Android</h2>
          <p className="text-sm text-muted-foreground">{!isNative ? 'Hanya di aplikasi Android' : status.isPending ? 'Memuat…' : on ? 'Aktif' : 'Belum diizinkan'}</p>
        </div>
        {on && <Badge>Aktif</Badge>}
      </div>
      {on && (
        <p className="text-xs text-muted-foreground" data-testid="notif-diagnostic">
          {status.data?.lastSeenAt ? `Terakhir menerima notifikasi: ${timeLabel(new Date(status.data.lastSeenAt).toISOString())}.` : 'Belum ada notifikasi yang masuk sejak diizinkan.'}
          {' '}{status.data?.lastCapturedAt ? `Pembayaran terakhir terbaca: ${timeLabel(new Date(status.data.lastCapturedAt).toISOString())}.` : 'Belum ada pembayaran yang terbaca. Pembayaran lama tidak ikut terbaca.'}
        </p>
      )}
      {isNative && status.data && !on && (
        <>
          <p className="text-sm text-muted-foreground">
            Catetin membaca notifikasi yang memuat nominal Rupiah dari aplikasi bank dan e-wallet (GoPay, DANA, OVO, BCA, BRImo, dan lainnya). Aplikasi chat dan email diabaikan. Notifikasi yang bukan pembayaran dihapus tanpa dikirim. Dari notifikasi pembayaran, hanya nominal, nama, waktu, dan nomor referensi yang dikirim ke server; teks aslinya dihapus dari HP.
          </p>
          <p className="text-xs text-muted-foreground">
            Bila setelah mengizinkan Catetin tidak bisa dicentang di pengaturan, buka Info aplikasi Catetin, ketuk menu titik tiga, lalu pilih "Izinkan pengaturan terbatas".
          </p>
          <Button className="w-full" onClick={() => void NotificationCapture.openSettings()}><BellRing size={18} aria-hidden /> Izinkan akses notifikasi</Button>
        </>
      )}
    </Card>
  );
}

function CaptureRow({ c, onUse, onDismiss, busy }: { c: CaptureView; onUse(): void; onDismiss(): void; busy: boolean }) {
  const Src = SOURCE[c.source].icon;
  return (
    <li className="py-3" data-testid="capture-row">
      <div className="flex items-center gap-3">
        <IconTile icon={Src} className="size-10" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{c.merchant || SOURCE[c.source].label}</p>
          <p className="truncate text-xs text-muted-foreground">{SOURCE[c.source].label} · {timeLabel(c.occurredAt)}</p>
        </div>
        <p className="shrink-0 font-bold"><Money value={c.type === 'income' ? c.amount : -c.amount} tone="auto" /></p>
      </div>
      <div className="mt-2 flex justify-end gap-2">
        <Button size="sm" variant="ghost" onClick={onDismiss} disabled={busy}>Abaikan</Button>
        <Button size="sm" onClick={onUse}>Catat</Button>
      </div>
    </li>
  );
}

export function InboxPage() {
  const { space } = useSession();
  const qc = useQueryClient();
  const pending = useQuery({ queryKey: ['captures', space.id, 'pending'], queryFn: () => api.captures(space.id, 'pending') });
  const dups = useQuery({ queryKey: ['captures', space.id, 'duplicate'], queryFn: () => api.captures(space.id, 'duplicate') });
  const [using, setUsing] = useState<CaptureView | null>(null);
  const [showDups, setShowDups] = useState(false);
  const refresh = () => { void qc.invalidateQueries({ queryKey: ['captures'] }); void qc.invalidateQueries({ queryKey: ['capture-counts'] }); };
  const dismiss = useMutation({ mutationFn: (id: string) => api.dismissCapture(space.id, id), onSuccess: refresh });
  const restore = useMutation({ mutationFn: (id: string) => api.restoreCapture(space.id, id), onSuccess: refresh });
  const list = pending.data?.captures ?? [];
  const dupList = dups.data?.captures ?? [];

  return (
    <div className="space-y-4">
      <PageHeader title="Kotak masuk" subtitle="Pembayaran yang terbaca otomatis. Periksa lalu catat." />
      <div className="grid gap-4 md:grid-cols-2"><GmailCard /><NotificationCard /></div>

      <Card className="py-1">
        {pending.isPending ? <Spinner /> : list.length === 0 ? (
          <EmptyState icon={Inbox} title="Kotak masuk kosong" text="Pembayaran baru dari email atau notifikasi muncul di sini untuk kamu periksa." />
        ) : (
          <ul className="divide-y divide-border" aria-label="Menunggu dicatat">
            {list.map((c) => <CaptureRow key={c.id} c={c} busy={dismiss.isPending} onUse={() => setUsing(c)} onDismiss={() => dismiss.mutate(c.id)} />)}
          </ul>
        )}
      </Card>
      <ErrorNote error={pending.error ?? dismiss.error} />

      {dupList.length > 0 && (
        <Card className="py-2" data-testid="duplicates">
          <button type="button" aria-expanded={showDups} onClick={() => setShowDups((v) => !v)} className="flex w-full items-center justify-between gap-2 py-2 text-left font-semibold">
            <span>{dupList.length} duplikat disembunyikan</span>
            <ChevronDown size={18} className={showDups ? 'rotate-180' : ''} aria-hidden />
          </button>
          {showDups && (
            <ul className="divide-y divide-border">
              {dupList.map((c) => (
                <li key={c.id} className="flex items-center gap-3 py-3" data-testid="duplicate-row">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{c.merchant} · <Money value={c.amount} /></p>
                    <p className="text-xs text-muted-foreground">
                      {SOURCE[c.source].label} sama dengan {c.original ? `${SOURCE[c.original.source].label.toLowerCase()} ${c.original.merchant} (${timeLabel(c.original.occurredAt)})` : 'catatan lain'}
                    </p>
                  </div>
                  <Button size="sm" variant="secondary" className="shrink-0" disabled={restore.isPending} onClick={() => restore.mutate(c.id)}>Bukan duplikat</Button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      <AddTransactionSheet
        open={!!using} onClose={() => setUsing(null)}
        initial={using ? { type: using.type, amount: using.amount, categoryId: using.categoryId, note: using.note || using.merchant, date: localDate(using.occurredAt), captureId: using.id } : null}
      />
    </div>
  );
}
