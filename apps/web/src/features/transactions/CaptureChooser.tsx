import { Bell, Camera, HandCoins, Keyboard, Mic, PenLine, Users, WifiOff } from 'lucide-react';
import type { ReactNode } from 'react';
import { Sheet, cx } from '../../components/ui';
import { useConnectivity } from '../../lib/offline';

export type CaptureMode = 'manual' | 'type' | 'voice' | 'split' | 'debt';

export function OfflineNotice({ compact }: { compact?: boolean }) {
  const { online, pending } = useConnectivity();
  if (online && pending === 0) return null;
  return (
    <div role="status" data-testid="offline-banner" className={cx('flex items-start gap-3 rounded-2xl px-4 py-3 text-sm', online ? 'bg-brand-50 text-brand-900' : 'bg-slate-100 text-slate-700')}>
      <WifiOff size={18} className="mt-0.5 shrink-0" aria-hidden />
      <p>
        {online
          ? <><b>Mengirim {pending} catatan…</b> Catatan yang tersimpan di perangkat sedang disinkronkan.</>
          : <><b>Offline.</b> {compact ? '' : 'Catatan disimpan di perangkat dulu, lalu dikirim otomatis saat ada sinyal.'}{pending > 0 && ` ${pending} catatan menunggu dikirim.`}</>}
      </p>
    </div>
  );
}

const Tile = ({ icon, label, badge, onClick, disabled }: { icon: ReactNode; label: string; badge?: string; onClick?: () => void; disabled?: boolean }) => (
  <button
    type="button" onClick={onClick} disabled={disabled}
    className="relative flex min-h-28 flex-col justify-between rounded-2xl border border-line bg-white p-3.5 text-left transition hover:border-brand-200 hover:bg-brand-50/40 disabled:cursor-not-allowed disabled:opacity-55 disabled:hover:bg-white"
  >
    <span className="text-brand-700" aria-hidden>{icon}</span>
    <span className="text-[15px] font-bold leading-tight">{label}</span>
    {badge && <span className="absolute right-2.5 top-2.5 rounded-full bg-brand-700 px-2 py-0.5 text-[10px] font-bold text-white">{badge}</span>}
  </button>
);

/** "Mau catat pakai apa?" entry-point picker. */
export function CaptureChooser({ open, onClose, onPick }: { open: boolean; onClose(): void; onPick(m: CaptureMode): void }) {
  return (
    <Sheet open={open} onClose={onClose} title="Mau catat pakai apa?">
      <div className="space-y-4">
        <OfflineNotice />
        <div className="grid grid-cols-3 gap-3">
          <Tile icon={<Keyboard size={26} />} label="Ketik" onClick={() => onPick('type')} />
          <Tile icon={<Mic size={26} />} label="Bicara" onClick={() => onPick('voice')} />
          <Tile icon={<Camera size={26} />} label="Foto struk" badge="Segera" disabled />
          <Tile icon={<Users size={26} />} label="Split bill" badge="Baru" onClick={() => onPick('split')} />
          <Tile icon={<HandCoins size={26} />} label="Hutang piutang" onClick={() => onPick('debt')} />
          <Tile icon={<PenLine size={26} />} label="Catat manual" onClick={() => onPick('manual')} />
        </div>
        <div className="flex items-center gap-3 text-sm text-muted">
          <span>Otomatis</span>
          <span className="inline-flex items-center gap-2 rounded-full border border-line px-3.5 py-2 font-semibold opacity-60"><Bell size={15} aria-hidden /> Notifikasi · segera di Android</span>
        </div>
      </div>
    </Sheet>
  );
}
