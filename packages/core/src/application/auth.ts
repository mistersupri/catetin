import { conflict, unauthorized, validation } from '../domain/errors.js';
import type { PublicUser, User } from '../domain/entities.js';
import type { Deps } from './ports.js';
import { createSpaceWithDefaults } from './spaces.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const strip = ({ passwordHash: _p, ...rest }: User): PublicUser => rest;

export function authUseCases(d: Deps) {
  return {
    async register(input: { name: string; email: string; password: string }) {
      const name = input.name.trim();
      const email = input.email.trim().toLowerCase();
      if (name.length < 2) throw validation('Nama minimal 2 karakter');
      if (!EMAIL_RE.test(email)) throw validation('Email tidak valid');
      if (input.password.length < 8) throw validation('Kata sandi minimal 8 karakter');
      if (await d.users.findByEmail(email)) throw conflict('Email sudah terdaftar');

      const user: User = {
        id: d.ids.next(),
        email,
        name,
        passwordHash: await d.hasher.hash(input.password),
        createdAt: d.clock.now().toISOString(),
      };
      await d.users.create(user);
      await createSpaceWithDefaults(d, { name: 'Pribadi', kind: 'personal', ownerId: user.id });
      return { token: d.tokens.sign(user.id), user: strip(user) };
    },

    async login(input: { email: string; password: string }) {
      const user = await d.users.findByEmail(input.email.trim().toLowerCase());
      // Same error for unknown email and wrong password: no account enumeration.
      if (!user || !(await d.hasher.verify(input.password, user.passwordHash))) {
        throw unauthorized('Email atau kata sandi salah');
      }
      return { token: d.tokens.sign(user.id), user: strip(user) };
    },

    async me(userId: string) {
      const user = await d.users.findById(userId);
      if (!user) throw unauthorized('Sesi tidak valid');
      return strip(user);
    },
  };
}
