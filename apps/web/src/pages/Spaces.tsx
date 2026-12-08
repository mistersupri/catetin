import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, UserRound, Users } from 'lucide-react';
import { useState } from 'react';
import { Button, Card, ErrorNote, IconTile, Field, Input, PageHeader, Spinner } from '../components/kit';
import { api } from '../lib/api';
import { useSession } from '../lib/session';

export function SpacesPage() {
  const { space, user, setSpaceId } = useSession();
  const qc = useQueryClient();
  const [copied, setCopied] = useState(false);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const detail = useQuery({ queryKey: ['space', space.id], queryFn: () => api.space(space.id) });
  const refresh = () => qc.invalidateQueries();

  const create = useMutation({
    mutationFn: () => api.createSpace(name),
    onSuccess: async (r) => { await refresh(); setSpaceId(r.space.id); setName(''); },
  });
  const join = useMutation({
    mutationFn: () => api.joinSpace(code),
    onSuccess: async (r) => { await refresh(); setSpaceId(r.space.id); setCode(''); },
  });
  const kick = useMutation({
    mutationFn: (uid: string) => api.removeMember(space.id, uid),
    onSuccess: async (_r, uid) => { await refresh(); if (uid === user.id) window.location.assign('/'); },
  });

  const d = detail.data;
  const copy = async () => {
    if (!d) return;
    await navigator.clipboard?.writeText(d.space.inviteCode).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="space-y-4">
      <PageHeader title="Space" subtitle="Ruang keuangan bersama untuk keluarga atau pasangan" />
      {!d ? <Spinner /> : (
        <Card>
          <div className="flex items-center gap-3">
            <IconTile icon={d.space.kind === 'family' ? Users : UserRound} className="size-12" />
            <div><h2 className="text-lg font-extrabold">{d.space.name}</h2><p className="text-xs text-muted-foreground">{d.space.kind === 'family' ? 'Space keluarga' : 'Space pribadi'} · {d.members.length} anggota</p></div>
          </div>

          {d.space.kind === 'family' && (
            <div className="mt-4 rounded-2xl bg-secondary p-4">
              <p className="text-sm font-semibold text-secondary-foreground">Kode undangan</p>
              <div className="mt-1 flex items-center justify-between gap-2">
                <code className="text-2xl font-extrabold tracking-[0.2em] text-secondary-foreground" data-testid="invite-code">{d.space.inviteCode}</code>
                <Button size="sm" variant="secondary" onClick={copy}><Copy size={15} aria-hidden />{copied ? 'Tersalin' : 'Salin'}</Button>
              </div>
              <p className="mt-1 text-xs text-secondary-foreground/80">Bagikan ke anggota keluarga. Mereka masuk lewat “Gabung space”.</p>
            </div>
          )}

          <h3 className="mb-1 mt-5 font-bold">Anggota</h3>
          <ul className="divide-y divide-border" aria-label="Anggota space">
            {d.members.map((m) => (
              <li key={m.userId} className="flex items-center gap-3 py-3" data-testid="member-row">
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-secondary font-extrabold text-secondary-foreground" aria-hidden>{m.name[0]}</span>
                <div className="min-w-0 flex-1">
                  <p className="flex gap-1 font-semibold"><span className="truncate">{m.name}</span>{m.userId === user.id && <span className="shrink-0 text-muted-foreground">(kamu)</span>}</p>
                  <p className="text-xs font-semibold text-secondary-foreground">{m.role === 'owner' ? 'Pemilik' : 'Anggota'}</p>
                  <p className="truncate text-xs text-muted-foreground">{m.email}</p>
                </div>
                {d.space.kind === 'family' && m.role !== 'owner' && (d.role === 'owner' || m.userId === user.id) && (
                  <Button size="sm" variant="destructive" className="shrink-0" onClick={() => kick.mutate(m.userId)}>{m.userId === user.id ? 'Keluar' : 'Keluarkan'}</Button>
                )}
              </li>
            ))}
          </ul>
          <ErrorNote error={kick.error} />
        </Card>
      )}

      <Card>
        <h2 className="mb-3 font-bold">Buat space keluarga</h2>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); create.mutate(); }}>
          <div className="min-w-0 flex-1"><Field label="Nama space">{(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} placeholder="Mis. Keluarga Santoso" />}</Field></div>
          <Button type="submit" className="mt-6" disabled={name.trim().length < 2 || create.isPending}>Buat</Button>
        </form>
        <div className="mt-2"><ErrorNote error={create.error} /></div>
      </Card>

      <Card>
        <h2 className="mb-3 font-bold">Gabung space</h2>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); join.mutate(); }}>
          <div className="min-w-0 flex-1"><Field label="Kode undangan">{(id) => <Input id={id} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="ABCD2345" className="uppercase tracking-widest" />}</Field></div>
          <Button type="submit" className="mt-6" disabled={code.trim().length < 4 || join.isPending}>Gabung</Button>
        </form>
        <div className="mt-2"><ErrorNote error={join.error} /></div>
      </Card>
    </div>
  );
}
