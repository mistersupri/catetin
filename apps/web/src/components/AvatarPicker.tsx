import { Check } from 'lucide-react';
import { Avatar, AVATAR_LIST } from './Avatar';
import { Sheet, cx } from './kit';

/** Bottom drawer with the avatars to choose from. */
export function AvatarPicker({ open, onClose, value, onPick }: { open: boolean; onClose(): void; value: string; onPick(id: string): void }) {
  return (
    <Sheet open={open} onClose={onClose} title="Pilih avatar">
      <p className="mb-4 text-sm text-muted-foreground">Tampil di beranda dan akunmu. Pilihan disimpan di perangkat ini.</p>
      <ul className="grid grid-cols-3 gap-3" role="radiogroup" aria-label="Avatar">
        {AVATAR_LIST.map((a) => (
          <li key={a.id}>
            <button
              role="radio" aria-checked={a.id === value} aria-label={a.name} onClick={() => { onPick(a.id); onClose(); }}
              className={cx('relative grid w-full place-items-center rounded-3xl p-3 outline-none transition active:scale-95 focus-visible:ring-3 focus-visible:ring-ring/40', a.id === value ? 'bg-secondary ring-2 ring-primary' : 'bg-muted hover:bg-accent')}
            >
              <Avatar id={a.id} className="size-16" />
              <span className="mt-1.5 text-xs font-semibold">{a.name}</span>
              {a.id === value && <span className="absolute right-2 top-2 grid size-5 place-items-center rounded-full bg-primary text-primary-foreground"><Check className="size-3" aria-hidden /></span>}
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
