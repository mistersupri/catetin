import { Children, useEffect, useRef, useState, type ReactNode } from 'react';
import { cx } from './kit';

/** Swipeable row of cards that snap into place, with dots below. `dark` is for use on the blue header. */
export function SnapCarousel({ children, label, dark, testId, slideClass = 'w-[86%] max-w-[360px]' }: { children: ReactNode; label: string; dark?: boolean; testId?: string; slideClass?: string }) {
  const rail = useRef<HTMLUListElement>(null);
  const [index, setIndex] = useState(0);
  const items = Children.toArray(children).filter(Boolean);
  useEffect(() => {
    const el = rail.current;
    if (!el) return;
    const on = () => {
      const first = el.firstElementChild as HTMLElement | null;
      if (first) setIndex(Math.max(0, Math.min(items.length - 1, Math.round(el.scrollLeft / (first.offsetWidth + 12)))));
    };
    el.addEventListener('scroll', on, { passive: true });
    return () => el.removeEventListener('scroll', on);
  }, [items.length]);
  const go = (i: number) => {
    const el = rail.current, first = el?.firstElementChild as HTMLElement | undefined;
    if (el && first) el.scrollTo({ left: i * (first.offsetWidth + 12), behavior: 'smooth' });
  };
  return (
    <div role="region" aria-roledescription="carousel" aria-label={label}>
      <ul ref={rail} data-testid={testId} className="-mx-5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 pb-1 [scrollbar-width:none] md:mx-0 md:px-0 [&::-webkit-scrollbar]:hidden">
        {items.map((c, i) => <li key={i} className={cx('shrink-0 snap-start', slideClass)} aria-roledescription="slide" aria-label={`${i + 1} dari ${items.length}`}>{c}</li>)}
      </ul>
      {items.length > 1 && (
        <div className="mt-3 flex justify-center gap-1.5" role="group" aria-label="Halaman">
          {items.map((_, i) => (
            <button key={i} onClick={() => go(i)} aria-label={`Ke kartu ${i + 1}`} aria-current={i === index} className="grid h-4 place-items-center px-0.5 outline-none">
              <span className={cx('h-1.5 rounded-full transition-all duration-300', i === index ? (dark ? 'w-6 bg-white' : 'w-6 bg-primary') : (dark ? 'w-1.5 bg-white/35' : 'w-1.5 bg-foreground/20'))} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
