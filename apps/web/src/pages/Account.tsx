import { LayoutDashboard, Pencil, ArrowLeftRight, ChartPie, BellRing, ChevronRight, Plug, FileSpreadsheet, Tags, HandCoins, Inbox, LineChart, LogOut, ReceiptText, Target, TrendingUp, Users, Wallet } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Avatar, useAvatar } from '../components/Avatar';
import { AvatarPicker } from '../components/AvatarPicker';
import { Button, Card, IconTile, PageHeader } from '../components/kit';
import { ServerField } from '../components/ServerField';
import { isNative } from '../lib/platform';
import { HomeWidget, widgetPref } from '../lib/homeWidget';
import { api } from '../lib/api';
import { useSession } from '../lib/session';

const links = [
  { to: '/integrasi', icon: Plug, label: 'Integrasi', hint: 'Notifikasi, Gmail, Telegram' },
  { to: '/kotak-masuk', icon: Inbox, label: 'Kotak masuk', hint: 'Email dan notifikasi pembayaran', badge: true },
  { to: '/pengingat', icon: BellRing, label: 'Pengingat', hint: 'Tagihan, hutang, piutang', reminders: true },
  { to: '/beri-kategori', icon: Tags, label: 'Beri kategori', hint: 'Transaksi yang belum berkategori', uncategorized: true },
  { to: '/impor', icon: FileSpreadsheet, label: 'Impor data', hint: 'Excel, CSV, e-statement bank, Bibit' },
  { to: '/kurs', icon: ArrowLeftRight, label: 'Konversi mata uang', hint: 'Kurs terkini, SAR, USD, dan lainnya' },
  { to: '/anggaran', icon: ChartPie, label: 'Anggaran', hint: 'Batas belanja per kategori' },
  { to: '/investasi', icon: TrendingUp, label: 'Investasi', hint: 'Emas, saham, reksadana' },
  { to: '/dompet', icon: Wallet, label: 'Dompet', hint: 'Rekening, e-wallet, tunai' },
  { to: '/tujuan', icon: Target, label: 'Tujuan', hint: 'Target tabungan' },
  { to: '/hutang', icon: HandCoins, label: 'Hutang piutang', hint: 'Pinjaman dan tagihan teman' },
  { to: '/transaksi', icon: ReceiptText, label: 'Semua transaksi', hint: 'Riwayat lengkap' },
  { to: '/pasar', icon: LineChart, label: 'Pasar', hint: 'Harga emas & saham' },
  { to: '/space', icon: Users, label: 'Space & keluarga', hint: 'Anggota dan kode undangan' },
];

/** Android: explains the home screen widgets and whether they may show amounts. */
function WidgetCard() {
  const [show, setShow] = useState(widgetPref.get());
  const placed = useQuery({ queryKey: ['widget-status'], queryFn: () => HomeWidget.status() });
  return (
    <Card className="space-y-3" data-testid="widget-card">
      <div className="flex items-center gap-3">
        <IconTile icon={LayoutDashboard} />
        <div className="min-w-0 flex-1"><p className="font-bold">Widget layar utama</p><p className="text-sm text-muted-foreground">Tekan lama layar utama, pilih Widget, lalu Catetin: ringkasan atau catat cepat.</p></div>
      </div>
      <label className="flex cursor-pointer items-start gap-3 rounded-2xl bg-muted p-3 text-sm">
        <input type="checkbox" checked={show} onChange={(e) => { widgetPref.set(e.target.checked); setShow(e.target.checked); }} className="mt-0.5 size-4" />
        <span><b>Tampilkan nominal di widget</b><br /><span className="text-muted-foreground">Mati secara bawaan, karena widget terlihat tanpa membuka kunci HP. Kalau "Sembunyikan nominal" di beranda aktif, widget ikut menyembunyikan.</span></span>
      </label>
      <p className="text-xs text-muted-foreground" data-testid="widget-placed">{placed.data ? (placed.data.placed > 0 ? `${placed.data.placed} widget terpasang. Angkanya diperbarui setiap kali Catetin dibuka atau mencatat.` : 'Belum ada widget terpasang.') : ''}</p>
    </Card>
  );
}

export function AccountPage() {
  const { user, logout, space } = useSession();
  const counts = useQuery({ queryKey: ['capture-counts', space.id], queryFn: () => api.captureCounts(space.id) });
  const unc = useQuery({ queryKey: ['uncategorized', space.id], queryFn: () => api.uncategorized(space.id) });
  const [avatar, setAvatar] = useAvatar(user.id);
  const [picking, setPicking] = useState(false);
  const rem = useQuery({ queryKey: ['reminders', space.id], queryFn: () => api.reminders(space.id) });
  return (
    <div className="space-y-4">
      <PageHeader title="Akun" />
      <Card className="flex items-center gap-3">
        <button onClick={() => setPicking(true)} aria-label="Ganti avatar" className="relative shrink-0 rounded-full outline-none transition active:scale-95 focus-visible:ring-3 focus-visible:ring-ring/40"><Avatar id={avatar} className="size-16 ring-2 ring-white" /><span className="absolute -bottom-0.5 -right-0.5 grid size-6 place-items-center rounded-full bg-primary text-primary-foreground ring-2 ring-card" aria-hidden><Pencil className="size-3" /></span></button>
        <div className="min-w-0 flex-1"><p className="truncate text-lg font-bold">{user.name}</p><p className="truncate text-sm text-muted-foreground">{user.email}</p><button onClick={() => setPicking(true)} className="mt-0.5 text-xs font-bold text-primary">Ganti avatar</button></div>
      </Card>
      <Card className="py-1">
        <ul className="divide-y divide-border">
          {links.map((l) => (
            <li key={l.to}>
              <Link to={l.to} className="flex min-h-14 items-center gap-3 py-2">
                <IconTile icon={l.icon} className="size-10" />
                <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{l.label}</span><span className="block text-xs text-muted-foreground">{l.hint}</span></span>
                {'badge' in l && !!counts.data?.pending && <span className="grid min-w-5 place-items-center rounded-full bg-primary px-1.5 text-[11px] font-bold leading-5 text-primary-foreground" data-testid="account-inbox-badge">{counts.data.pending}</span>}
                {'uncategorized' in l && !!unc.data?.count && <span className="grid min-w-5 place-items-center rounded-full bg-warning px-1.5 text-[11px] font-bold leading-5 text-white" data-testid="account-uncategorized-badge">{unc.data.count}</span>}
                {'reminders' in l && !!rem.data?.dueCount && <span className="grid min-w-5 place-items-center rounded-full bg-warning px-1.5 text-[11px] font-bold leading-5 text-white" data-testid="account-reminder-badge">{rem.data.dueCount}</span>}
                <ChevronRight size={18} className="text-muted-foreground" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      </Card>
      <AvatarPicker open={picking} onClose={() => setPicking(false)} value={avatar} onPick={setAvatar} />
      {isNative && <WidgetCard />}
      {isNative && <Card><ServerField /></Card>}
      <Button variant="destructive" shape="pill" className="w-full" onClick={logout}><LogOut size={18} aria-hidden /> Keluar</Button>
    </div>
  );
}
