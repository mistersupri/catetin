import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, ErrorNote, Field, Input } from '../components/ui';
import { api } from '../lib/api';
import { startSession } from '../lib/session';

function Shell({ title, subtitle, children, footer }: { title: string; subtitle: string; children: React.ReactNode; footer: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh place-items-center bg-[radial-gradient(60rem_30rem_at_50%_-10%,var(--color-brand-100),transparent)] px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 grid size-14 place-items-center rounded-2xl bg-brand-700 text-2xl text-white">✓</div>
          <p className="text-sm font-bold uppercase tracking-widest text-brand-700">Catetin</p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight">{title}</h1>
          <p className="mt-1 text-sm text-muted">{subtitle}</p>
        </div>
        <div className="rounded-3xl border border-line bg-white p-6 shadow-sm">{children}</div>
        <p className="mt-5 text-center text-sm text-muted">{footer}</p>
      </div>
    </div>
  );
}

export function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const login = useMutation({ mutationFn: () => api.login({ email, password }), onSuccess: (r) => startSession(r.token) });
  return (
    <Shell title="Selamat datang kembali" subtitle="Masuk untuk melanjutkan mencatat keuangan keluarga." footer={<>Belum punya akun? <Link className="font-bold text-brand-700" to="/daftar">Daftar</Link></>}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); login.mutate(); }}>
        <Field label="Email">{(id) => <Input id={id} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="kamu@email.com" />}</Field>
        <Field label="Kata sandi">{(id) => <Input id={id} type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />}</Field>
        <ErrorNote error={login.error} />
        <Button type="submit" className="w-full" disabled={login.isPending}>{login.isPending ? 'Masuk…' : 'Masuk'}</Button>
      </form>
    </Shell>
  );
}

export function RegisterPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const register = useMutation({ mutationFn: () => api.register({ name, email, password }), onSuccess: (r) => startSession(r.token) });
  return (
    <Shell title="Buat akun" subtitle="Gratis. Mulai catat, rencanakan anggaran, dan pantau investasi." footer={<>Sudah punya akun? <Link className="font-bold text-brand-700" to="/masuk">Masuk</Link></>}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); register.mutate(); }}>
        <Field label="Nama">{(id) => <Input id={id} autoComplete="name" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Nama panggilan" />}</Field>
        <Field label="Email">{(id) => <Input id={id} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="kamu@email.com" />}</Field>
        <Field label="Kata sandi" hint="Minimal 8 karakter">{(id) => <Input id={id} type="password" autoComplete="new-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />}</Field>
        <ErrorNote error={register.error} />
        <Button type="submit" className="w-full" disabled={register.isPending}>{register.isPending ? 'Mendaftar…' : 'Daftar'}</Button>
      </form>
    </Shell>
  );
}
