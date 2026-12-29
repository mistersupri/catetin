import { useEffect, useState, type ReactNode } from 'react';
import { cx } from './kit';

/** Cute round avatars drawn as SVG, so there is nothing to download and they stay sharp at any size. */
const Eyes = ({ y = 33, gap = 9, r = 2.6 }: { y?: number; gap?: number; r?: number }) => (
  <g>
    {[32 - gap, 32 + gap].map((x) => (<g key={x}><circle cx={x} cy={y} r={r} fill="#1b2340" /><circle cx={x + 0.9} cy={y - 0.9} r={r * 0.35} fill="#fff" /></g>))}
  </g>
);
const Cheeks = ({ y = 39 }: { y?: number }) => (<g fill="#ff9db1" opacity=".7"><ellipse cx="20" cy={y} rx="3.4" ry="2.2" /><ellipse cx="44" cy={y} rx="3.4" ry="2.2" /></g>);
const Smile = ({ y = 40 }: { y?: number }) => <path d={`M28 ${y}q4 4 8 0`} fill="none" stroke="#1b2340" strokeWidth="1.8" strokeLinecap="round" />;
const Nose = ({ y = 37.5, c = '#1b2340' }: { y?: number; c?: string }) => <ellipse cx="32" cy={y} rx="2.2" ry="1.5" fill={c} />;

const AVATARS: Array<{ id: string; name: string; bg: string; art: ReactNode }> = [
  { id: 'kucing', name: 'Kucing', bg: '#ffe3a8', art: (<g><path d="M14 30 16 10l14 9zM50 30 48 10 34 19z" fill="#f4a259" /><path d="M18 24l-1-9 8 5zM46 24l1-9-8 5z" fill="#ffc9b0" /><circle cx="32" cy="36" r="19" fill="#f6b26b" /><path d="M32 17v7M26 18l1 5M38 18l-1 5" stroke="#d9822b" strokeWidth="2" strokeLinecap="round" /><Eyes /><Cheeks /><Nose c="#ff7f8a" /><Smile /></g>) },
  { id: 'beruang', name: 'Beruang', bg: '#d6ecff', art: (<g><circle cx="16" cy="20" r="7" fill="#b9825a" /><circle cx="48" cy="20" r="7" fill="#b9825a" /><circle cx="16" cy="20" r="3.5" fill="#e8c4a2" /><circle cx="48" cy="20" r="3.5" fill="#e8c4a2" /><circle cx="32" cy="35" r="20" fill="#c99169" /><ellipse cx="32" cy="41" rx="9" ry="7" fill="#f0d5b8" /><Eyes y={31} /><Cheeks y={38} /><Nose y={38} /><path d="M32 39.5v2M28.5 43q3.5 3 7 0" fill="none" stroke="#1b2340" strokeWidth="1.6" strokeLinecap="round" /></g>) },
  { id: 'kelinci', name: 'Kelinci', bg: '#ffd9e8', art: (<g><ellipse cx="23" cy="14" rx="5" ry="13" fill="#fff" /><ellipse cx="41" cy="14" rx="5" ry="13" fill="#fff" /><ellipse cx="23" cy="15" rx="2.4" ry="9" fill="#ffb3c8" /><ellipse cx="41" cy="15" rx="2.4" ry="9" fill="#ffb3c8" /><circle cx="32" cy="38" r="19" fill="#fff" /><Eyes y={36} /><Cheeks y={42} /><Nose y={40} c="#ff7f8a" /><Smile y={43} /></g>) },
  { id: 'panda', name: 'Panda', bg: '#dff7e6', art: (<g><circle cx="16" cy="19" r="7.5" fill="#222a45" /><circle cx="48" cy="19" r="7.5" fill="#222a45" /><circle cx="32" cy="36" r="20" fill="#fff" /><ellipse cx="23" cy="33" rx="5.5" ry="7" fill="#222a45" transform="rotate(-20 23 33)" /><ellipse cx="41" cy="33" rx="5.5" ry="7" fill="#222a45" transform="rotate(20 41 33)" /><circle cx="23" cy="33" r="2.4" fill="#fff" /><circle cx="41" cy="33" r="2.4" fill="#fff" /><circle cx="23.7" cy="32.3" r="1" fill="#222a45" /><circle cx="41.7" cy="32.3" r="1" fill="#222a45" /><Cheeks y={42} /><Nose y={40} c="#222a45" /><Smile y={42} /></g>) },
  { id: 'katak', name: 'Katak', bg: '#e4f7a8', art: (<g><circle cx="20" cy="20" r="8" fill="#6cc96b" /><circle cx="44" cy="20" r="8" fill="#6cc96b" /><circle cx="20" cy="20" r="5" fill="#fff" /><circle cx="44" cy="20" r="5" fill="#fff" /><circle cx="21" cy="20.5" r="2.6" fill="#1b2340" /><circle cx="43" cy="20.5" r="2.6" fill="#1b2340" /><ellipse cx="32" cy="38" rx="21" ry="17" fill="#6cc96b" /><Cheeks y={40} /><path d="M22 41q10 8 20 0" fill="none" stroke="#1b2340" strokeWidth="1.8" strokeLinecap="round" /></g>) },
  { id: 'anjing', name: 'Anjing', bg: '#ffe0cc', art: (<g><path d="M12 22q-4 14 4 22 6-3 5-16z" fill="#8a5a3c" /><path d="M52 22q4 14-4 22-6-3-5-16z" fill="#8a5a3c" /><circle cx="32" cy="35" r="19" fill="#f2d3ae" /><ellipse cx="32" cy="42" rx="9" ry="7" fill="#fff4e3" /><ellipse cx="25" cy="31" rx="4.5" ry="5.5" fill="#c58f63" transform="rotate(10 25 31)" /><Eyes y={32} /><Cheeks y={40} /><Nose y={39} /><path d="M32 40.5v2M28.5 44q3.5 3 7 0" fill="none" stroke="#1b2340" strokeWidth="1.6" strokeLinecap="round" /></g>) },
  { id: 'anak-ayam', name: 'Anak ayam', bg: '#cfe8ff', art: (<g><path d="M28 14q-2-7 4-9 1 5 4 3 0 4-3 6z" fill="#ffb21f" /><circle cx="32" cy="36" r="21" fill="#ffd84a" /><Eyes y={32} /><Cheeks y={40} /><path d="M27.5 37h9l-4.5 5.5z" fill="#ff8a1f" /></g>) },
  { id: 'rubah', name: 'Rubah', bg: '#e8e0ff', art: (<g><path d="M12 32 14 8l16 14zM52 32 50 8 34 22z" fill="#ee7a2f" /><path d="M17 24l1-10 8 7zM47 24l-1-10-8 7z" fill="#3a2a2a" /><path d="M10 38q22 22 44 0 0-20-22-20T10 38z" fill="#f48a3d" /><path d="M10 38q22 22 44 0-9 6-22 6T10 38z" fill="#fff" /><Eyes y={33} /><Nose y={42} /></g>) },
  { id: 'pinguin', name: 'Pinguin', bg: '#d9f2ff', art: (<g><ellipse cx="32" cy="36" rx="21" ry="20" fill="#2b3a67" /><ellipse cx="32" cy="40" rx="14" ry="14" fill="#fff" /><Eyes y={31} /><Cheeks y={38} /><path d="M28.5 35h7l-3.5 5z" fill="#ffb21f" /></g>) },
];
export const AVATAR_IDS = AVATARS.map((a) => a.id);
export const AVATAR_LIST = AVATARS.map(({ id, name }) => ({ id, name }));

const hash = (s: string) => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7);
const key = (userId: string) => `catetin.avatar.${userId}`;

/** The avatar a person chose on this device, or a stable pick based on their id until they choose one. */
export function useAvatar(userId: string): [string, (id: string) => void] {
  const fallback = AVATAR_IDS[Math.abs(hash(userId)) % AVATAR_IDS.length]!;
  const read = () => { try { const v = localStorage.getItem(key(userId)); return v && AVATAR_IDS.includes(v) ? v : fallback; } catch { return fallback; } };
  const [id, setId] = useState(read);
  useEffect(() => { setId(read()); }, [userId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const on = () => setId(read());
    window.addEventListener('catetin-avatar', on);
    return () => window.removeEventListener('catetin-avatar', on);
  }, [userId]); // eslint-disable-line react-hooks/exhaustive-deps
  return [id, (next) => { try { localStorage.setItem(key(userId), next); } catch { /* private mode */ } setId(next); window.dispatchEvent(new Event('catetin-avatar')); }];
}

export function Avatar({ id, className, label }: { id: string; className?: string; label?: string }) {
  const a = AVATARS.find((x) => x.id === id) ?? AVATARS[0]!;
  return (
    <svg viewBox="0 0 64 64" className={cx('shrink-0 rounded-full', className)} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} data-avatar={a.id}>
      <circle cx="32" cy="32" r="32" fill={a.bg} />
      <g>{a.art}</g>
    </svg>
  );
}
