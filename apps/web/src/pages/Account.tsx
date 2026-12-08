import { ChevronRight, LogOut } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button, Card, PageHeader } from '../components/ui';
import { useSession } from '../lib/session';

const links = [
  { to: '/dompet', icon: '👛', label: 'Dompet', hint: 'Rekening, e-wallet, tunai' },
  { to: '/tujuan', icon: '🎯', label: 'Tujuan', hint: 'Target tabungan' },
  { to: '/hutang', icon: '🤝', label: 'Hutang piutang', hint: 'Pinjaman dan tagihan teman' },
  { to: '/transaksi', icon: '🧾', label: 'Semua transaksi', hint: 'Riwayat lengkap' },
  { to: '/pasar', icon: '📊', label: 'Pasar', hint: 'Harga emas & saham' },
  { to: '/space', icon: '👨‍👩‍👧', label: 'Space & keluarga', hint: 'Anggota dan kode undangan' },
];

export function AccountPage() {
  const { user, logout } = useSession();
  return (
    <div className="space-y-4">
      <PageHeader title="Akun" />
      <Card className="flex items-center gap-3">
        <span className="grid size-14 place-items-center rounded-full bg-brand-100 text-xl font-extrabold text-brand-800" aria-hidden>{user.name[0]}</span>
        <div><p className="text-lg font-bold">{user.name}</p><p className="text-sm text-muted">{user.email}</p></div>
      </Card>
      <Card className="py-1">
        <ul className="divide-y divide-line">
          {links.map((l) => (
            <li key={l.to}>
              <Link to={l.to} className="flex min-h-14 items-center gap-3 py-2">
                <span className="grid size-10 place-items-center rounded-xl bg-canvas text-lg" aria-hidden>{l.icon}</span>
                <span className="flex-1"><span className="block font-semibold">{l.label}</span><span className="block text-xs text-muted">{l.hint}</span></span>
                <ChevronRight size={18} className="text-muted" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      </Card>
      <Button variant="danger" className="w-full" onClick={logout}><LogOut size={18} aria-hidden /> Keluar</Button>
    </div>
  );
}
