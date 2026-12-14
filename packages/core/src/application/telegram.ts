import { parseQuickEntry } from '../domain/quickEntry.js';
import { conflict } from '../domain/errors.js';
import type { Deps } from './ports.js';
import { requireMember } from './access.js';
import { ingestDrafts } from './captures.js';

/** The part of a Telegram update we use. Everything else in the update is ignored. */
export interface TelegramUpdate {
  update_id: number;
  message?: { message_id: number; date: number; chat: { id: number; type: string }; text?: string };
}

const CODE_TTL_MS = 15 * 60_000;
const HELP = 'Kirim catatan seperti "kopi 18rb" atau "gaji 5jt". Hasilnya masuk Kotak masuk di aplikasi Catetin untuk kamu periksa.';
const rp = (n: number) => `Rp${new Intl.NumberFormat('id-ID').format(n)}`;

export function telegramUseCases(d: Deps) {
  return {
    /** Is the bot configured, and is this user linked? */
    async status(userId: string, spaceId: string) {
      await requireMember(d, spaceId, userId);
      const link = await d.telegramLinks.findByUser(userId);
      return { available: !!d.telegram, botUsername: d.telegram?.botUsername ?? null, linked: !!link, linkedSpaceId: link?.spaceId ?? null };
    },

    /** A short code the user sends to the bot (`/start CODE`) to link their chat. Valid for 15 minutes. */
    async createLinkCode(userId: string, spaceId: string) {
      await requireMember(d, spaceId, userId);
      if (!d.telegram) throw conflict('Bot Telegram belum diaktifkan di server ini');
      const code = d.ids.inviteCode();
      const expiresAt = new Date(d.clock.now().getTime() + CODE_TTL_MS).toISOString();
      await d.telegramLinks.saveCode(code, userId, spaceId, expiresAt);
      return { code, botUsername: d.telegram.botUsername, expiresAt };
    },

    async unlink(userId: string, spaceId: string) {
      await requireMember(d, spaceId, userId);
      await d.telegramLinks.unlink(userId);
    },

    /** Handles one update from the bot webhook. Never throws for bad input: the bot answers instead. */
    async handleUpdate(update: TelegramUpdate): Promise<void> {
      const msg = update.message;
      const tg = d.telegram;
      if (!tg || !msg?.text || msg.chat.type !== 'private') return;
      const chatId = String(msg.chat.id);
      const reply = (text: string) => tg.sendMessage(chatId, text).catch(() => {});
      const text = msg.text.trim();

      const start = /^\/start(?:@\w+)?(?:\s+(\S+))?$/i.exec(text);
      if (start) {
        const code = start[1];
        if (!code) return reply(`Halo! Untuk menghubungkan, buka Catetin lalu Akun > Integrasi > Telegram dan kirim kode yang tampil di sana ke chat ini.`);
        const taken = await d.telegramLinks.takeCode(code.toUpperCase(), d.clock.now().toISOString());
        if (!taken) return reply('Kode tidak ditemukan atau sudah kedaluwarsa. Buat kode baru di aplikasi.');
        await d.telegramLinks.link({ chatId, userId: taken.userId, spaceId: taken.spaceId, linkedAt: d.clock.now().toISOString() });
        return reply(`Terhubung. ${HELP}`);
      }

      const link = await d.telegramLinks.findByChat(chatId);
      if (!link) return reply('Chat ini belum terhubung. Buka Catetin lalu Akun > Integrasi > Telegram untuk mendapat kode.');
      if (text.startsWith('/')) return reply(HELP);

      const cats = await d.categories.listBySpace(link.spaceId);
      const e = parseQuickEntry(text, cats);
      if (e.type === 'transfer' || e.amount <= 0) return reply(`Nominalnya tidak terbaca. ${HELP}`);
      const res = await ingestDrafts(d, link.userId, link.spaceId, [{
        source: 'telegram', externalId: `tg:${chatId}:${update.update_id}`, type: e.type, amount: e.amount,
        merchant: e.note.slice(0, 80), note: e.note, categoryId: e.categoryId, occurredAt: new Date(msg.date * 1000).toISOString(),
      }]);
      if (res.added + res.duplicates === 0) return reply('Pesan ini sudah pernah diproses.');
      return reply(`Tercatat: ${e.type === 'income' ? 'pemasukan' : 'pengeluaran'} ${rp(e.amount)} (${e.note}). Cek di Kotak masuk aplikasi.${res.duplicates ? ' Mirip dengan catatan lain, ditandai duplikat.' : ''}`);
    },
  };
}
