import { BellRing, ChevronRight, Plug, FileSpreadsheet, Tags, HandCoins, Inbox, LineChart, LogOut, ReceiptText, Target, TrendingUp, Users, Wallet } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Button, Card, IconTile, PageHeader } from '../components/kit';
import { ServerField } from '../components/ServerField';
import { isNative } from '../lib/platform';
import { api } from '../lib/api';
import { useSession } from '../lib/session';

const links = [
  { to: '/integrasi', icon: Plug, label: 'Integrasi', hint: 'Notifikasi, Gmail, Telegram' },
  { to: '/kotak-masuk', icon: Inbox, label: 'Kotak masuk', hint: 'Email dan notifikasi pembayaran', badge: true },
  { to: '/pengingat', icon: BellRing, label: 'Pengingat', hint: 'Tagihan, hutang, piutang', reminders: true },
  { to: '/beri-kategori', icon: Tags, label: 'Beri kategori', hint: 'Transaksi yang belum berkategori', uncategorized: true },
  { to: '/impor', icon: FileSpreadsheet, label: 'Impor data', hint: 'Dari berkas CSV atau Excel' },
  { to: '/investasi', icon: TrendingUp, label: 'Investasi', hint: 'Emas, saham, reksadana' },
  { to: '/dompet', icon: Wallet, label: 'Dompet', hint: 'Rekening, e-wallet, tunai' },
  { to: '/tujuan', icon: Target, label: 'Tujuan', hint: 'Target tabungan' },
  { to: '/hutang', icon: HandCoins, label: 'Hutang piutang', hint: 'Pinjaman dan tagihan teman' },
  { to: '/transaksi', icon: ReceiptText, label: 'Semua transaksi', hint: 'Riwayat lengkap' },
  { to: '/pasar', icon: LineChart, label: 'Pasar', hint: 'Harga emas & saham' },
  { to: '/space', icon: Users, label: 'Space & keluarga', hint: 'Anggota dan kode undangan' },
];

export function AccountPage() {
  const { user, logout, space } = useSession();
  const counts = useQuery({ queryKey: ['capture-counts', space.id], queryFn: () => api.captureCounts(space.id) });
  const unc = useQuery({ queryKey: ['uncategorized', space.id], queryFn: () => api.uncategorized(space.id) });
  const rem = useQuery({ queryKey: ['reminders', space.id], queryFn: () => api.reminders(space.id) });
  return (
    <div className="space-y-4">
      <PageHeader title="Akun" />
      <Card className="flex items-center gap-3">
        <span className="grid size-14 shrink-0 place-items-center rounded-full bg-secondary text-xl font-extrabold text-secondary-foreground" aria-hidden>{user.name[0]?.toUpperCase()}</span>
        <div className="min-w-0 flex-1"><p className="truncate text-lg font-bold">{user.name}</p><p className="truncate text-sm text-muted-foreground">{user.email}</p></div>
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
      {isNative && <Card><ServerField /></Card>}
      <Button variant="destructive" shape="pill" className="w-full" onClick={logout}><LogOut size={18} aria-hidden /> Keluar</Button>
    </div>
  );
}
