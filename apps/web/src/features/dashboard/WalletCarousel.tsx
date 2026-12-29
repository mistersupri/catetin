import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { WalletView } from '@catetin/core';
import { usePrivacy } from '../../components/kit';
import { formatRupiah } from '../../lib/format';
import { WALLET_ICON } from '../../lib/icons';

const LABEL = { cash: 'Tunai', bank: 'Rekening bank', ewallet: 'E-wallet', other: 'Lainnya' } as const;
const TONE = [
  'from-zinc-900 via-neutral-800 to-zinc-900',
  'from-slate-900 via-blue-950 to-slate-900',
  'from-neutral-900 via-stone-800 to-neutral-900',
];

/** Wallets as swipeable dark cards with a dot indicator. */
export function WalletCarousel({ wallets }: { wallets: WalletView[] }) {
  const privacy = usePrivacy();
  const rail = useRef<HTMLUListElement>(null);
  const [index, setIndex] = useState(0);
  useEffect(() => {
    const el = rail.current;
    if (!el) return;
    const onScroll = () => {
      const card = el.firstElementChild as HTMLElement | null;
      if (!card) return;
      setIndex(Math.min(wallets.length - 1, Math.round(el.scrollLeft / (card.offsetWidth + 12))));
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, [wallets.length]);
  if (wallets.length === 0) return null;
  return (
    <section aria-label="Dompet">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-base font-bold">Dompet</h2>
        <Link to="/dompet" className="rounded-md text-sm font-semibold text-primary outline-none focus-visible:ring-3 focus-visible:ring-ring/40">Kelola</Link>
      </div>
      <ul ref={rail} className="-mx-5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 pb-1 [scrollbar-width:none] md:mx-0 md:px-0 [&::-webkit-scrollbar]:hidden" data-testid="wallet-carousel">
        {wallets.map((w, i) => {
          const I = WALLET_ICON[w.type]!;
          return (
            <li key={w.id} className="w-[80%] max-w-[340px] shrink-0 snap-start">
            <Link to={`/dompet/${w.id}`} aria-label={`Dompet ${w.name}, lihat transaksinya`} data-testid="wallet-card" className={`relative block aspect-[1.9/1] overflow-hidden rounded-3xl bg-gradient-to-br ${TONE[i % TONE.length]} p-4 text-white shadow-md outline-none focus-visible:ring-3 focus-visible:ring-ring/40`}>
              <span aria-hidden className="pointer-events-none absolute -right-8 -top-8 size-40 rounded-full bg-white/5" />
              <span aria-hidden className="pointer-events-none absolute -bottom-12 right-6 size-32 rounded-full bg-white/5" />
              <div className="relative flex items-center gap-2">
                <span className="grid size-8 place-items-center rounded-lg bg-white/15" aria-hidden><I className="size-4" /></span>
                <p className="min-w-0 flex-1 truncate font-bold">{w.name}</p>
              </div>
              <p className="num relative mt-5 text-2xl font-extrabold tracking-tight">{privacy.hidden ? 'Rp ••••••' : formatRupiah(w.balance)}</p>
              <p className="relative mt-0.5 text-xs text-white/70">{LABEL[w.type]}</p>
            </Link>
            </li>
          );
        })}
      </ul>
      {wallets.length > 1 && (
        <div className="mt-2.5 flex justify-center gap-1.5" aria-hidden>
          {wallets.map((w, i) => <span key={w.id} className={`h-1.5 rounded-full transition-all ${i === index ? 'w-6 bg-foreground/70' : 'w-1.5 bg-foreground/20'}`} />)}
        </div>
      )}
    </section>
  );
}
