import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BellRing, X } from 'lucide-react';
import { useEffect } from 'react';
import { App } from '@capacitor/app';
import { parseNotification, type QuickEntry } from '@catetin/core';
import { Button, Sheet, Spinner } from '../../components/kit';
import { api } from '../../lib/api';
import { formatRupiah } from '../../lib/format';
import { NotificationCapture } from '../../lib/notificationCapture';
import { useSession } from '../../lib/session';

const APP_NAME: Record<string, string> = {
  'com.gojek.app': 'Gojek', 'com.gojek.gopay': 'GoPay', 'id.dana': 'DANA', 'ovo.id': 'OVO', 'com.shopee.id': 'Shopee',
  'com.grabtaxi.passenger': 'Grab', 'com.bca': 'BCA', 'com.bca.mybca.omni.android': 'myBCA', 'id.co.bri.brimo': 'BRImo',
  'id.bmri.livin': 'Livin', 'src.com.bni': 'BNI', 'com.jago.digitalBanking': 'Jago', 'com.telkom.mwallet': 'LinkAja',
  'com.bcadigital.blu': 'blu', 'com.tokopedia.tkpd': 'Tokopedia',
};

/** Android only: payment notifications from bank and e-wallet apps, turned into drafts to confirm. */
export function NotificationSheet({ open, onClose, onPick }: { open: boolean; onClose(): void; onPick(e: QuickEntry, id: string): void }) {
  const { space } = useSession();
  const qc = useQueryClient();
  const status = useQuery({ queryKey: ['notif-status'], queryFn: () => NotificationCapture.status(), enabled: open });
  const items = useQuery({ queryKey: ['notif-items'], queryFn: () => NotificationCapture.pending(), enabled: open && !!status.data?.enabled });
  const cats = useQuery({ queryKey: ['categories', space.id], queryFn: () => api.categories(space.id), enabled: open });

  // Coming back from system settings: re-check permission.
  useEffect(() => {
    if (!open) return;
    const h = App.addListener('resume', () => { void qc.invalidateQueries({ queryKey: ['notif-status'] }); });
    return () => { void h.then((x) => x.remove()); };
  }, [open, qc]);

  const drafts = (items.data?.items ?? [])
    .map((n) => ({ n, entry: parseNotification(n.title, n.text, cats.data?.categories ?? []) }))
    .filter((d): d is { n: typeof d.n; entry: QuickEntry } => d.entry !== null)
    .sort((a, b) => b.n.postedAt - a.n.postedAt);
  const dismiss = async (id: string) => { await NotificationCapture.dismiss({ id }); void qc.invalidateQueries({ queryKey: ['notif-items'] }); };

  return (
    <Sheet open={open} onClose={onClose} title="Dari notifikasi">
      <div className="space-y-4">
        {status.isPending || (status.data?.enabled && items.isPending) ? (
          <Spinner label="Memuat notifikasi…" />
        ) : status.data && !status.data.enabled ? (
          <>
            <p className="text-sm text-muted-foreground">
              Catetin bisa membaca notifikasi pembayaran dari aplikasi bank dan e-wallet (GoPay, DANA, OVO, BCA, BRImo, dan lainnya), lalu menyiapkan catatannya. Teks notifikasi hanya diproses di HP ini dan tidak dikirim ke server. Kamu tetap memeriksa dulu sebelum menyimpan.
            </p>
            <Button size="lg" shape="pill" className="w-full" onClick={() => void NotificationCapture.openSettings()}>
              <BellRing size={18} aria-hidden /> Izinkan akses notifikasi
            </Button>
          </>
        ) : drafts.length === 0 ? (
          <p className="rounded-2xl bg-muted px-4 py-6 text-center text-sm text-muted-foreground" data-testid="notif-empty">
            Belum ada notifikasi pembayaran yang bisa dicatat. Notifikasi baru dari aplikasi bank dan e-wallet akan muncul di sini.
          </p>
        ) : (
          <ul className="divide-y">
            {drafts.map(({ n, entry }) => (
              <li key={n.id} className="flex items-center gap-3 py-3">
                <button type="button" className="min-w-0 flex-1 text-left" onClick={() => onPick(entry, n.id)}>
                  <p className="truncate font-semibold">{n.title || APP_NAME[n.app] || n.app}</p>
                  <p className="truncate text-xs text-muted-foreground">{APP_NAME[n.app] ?? n.app} · {new Date(n.postedAt).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}</p>
                </button>
                <span className={`num shrink-0 font-bold ${entry.type === 'income' ? 'text-income' : 'text-expense'}`}>{entry.type === 'income' ? '+' : '-'}{formatRupiah(entry.amount)}</span>
                <Button variant="ghost" size="icon" aria-label="Abaikan" className="shrink-0" onClick={() => void dismiss(n.id)}><X size={16} aria-hidden /></Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Sheet>
  );
}
