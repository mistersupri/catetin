import { Link } from 'react-router-dom';
import type { Goal } from '@catetin/core';
import { Ring, usePrivacy } from '../../components/kit';
import { iconByName } from '../../lib/icons';
import { formatRupiah, rupiahCompact } from '../../lib/format';

/** Goals as ring cards in a swipeable row. */
export function GoalRings({ goals }: { goals: Goal[] }) {
  const privacy = usePrivacy();
  if (goals.length === 0) return null;
  return (
    <ul className="-mx-5 flex snap-x gap-3 overflow-x-auto px-5 pb-1 [scrollbar-width:none] md:mx-0 md:px-0 [&::-webkit-scrollbar]:hidden" data-testid="goal-rings" aria-label="Tujuan dalam lingkaran">
      {goals.map((g) => {
        const I = iconByName(g.icon);
        const ratio = g.savedAmount / g.targetAmount;
        return (
          <li key={g.id} className="w-[132px] shrink-0 snap-start">
            <Link to="/tujuan" className="flex flex-col items-center gap-2 rounded-2xl border bg-card p-3 text-center outline-none focus-visible:ring-3 focus-visible:ring-ring/40">
              <Ring ratio={ratio} label={`${g.name} ${Math.min(100, Math.round(ratio * 100))} persen`}><I className="size-6 text-primary" aria-hidden /></Ring>
              <p className="w-full truncate text-sm font-bold">{g.name}</p>
              <p className="num text-xs text-muted-foreground">{privacy.hidden ? 'Rp ••••' : `${rupiahCompact(g.savedAmount)} · ${Math.min(100, Math.round(ratio * 100))}%`}</p>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
