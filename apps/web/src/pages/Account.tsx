import { ChevronRight, HandCoins, LineChart, LogOut, ReceiptText, Target, TrendingUp, Users, Wallet } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button, Card, IconTile, PageHeader } from '../components/kit';
import { ServerField } from '../components/ServerField';
import { isNative } from '../lib/platform';
import { useSession } from '../lib/session';

const links = [
  { to: '/investasi', icon: TrendingUp, label: 'Investasi', hint: 'Emas, saham, reksadana' },
  { to: '/dompet', icon: Wallet, label: 'Dompet', hint: 'Rekening, e-wallet, tunai' },
  { to: '/tujuan', icon: Target, label: 'Tujuan', hint: 'Target tabungan' },
  { to: '/hutang', icon: HandCoins, label: 'Hutang piutang', hint: 'Pinjaman dan tagihan teman' },
  { to: '/transaksi', icon: ReceiptText, label: 'Semua transaksi', hint: 'Riwayat lengkap' },
  { to: '/pasar', icon: LineChart, label: 'Pasar', hint: 'Harga emas & saham' },
  { to: '/space', icon: Users, label: 'Space & keluarga', hint: 'Anggota dan kode undangan' },
];

export function AccountPage() {
  const { user, logout } = useSession();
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
