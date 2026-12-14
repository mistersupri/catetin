import type { TelegramClient } from '@catetin/core';

/** Sends replies through the Telegram Bot API. The token only ever leaves the server in the request URL to Telegram. */
export class HttpTelegramClient implements TelegramClient {
  constructor(
    private readonly token: string,
    readonly botUsername: string,
    private readonly fetchFn: typeof fetch = fetch,
  ) {}
  async sendMessage(chatId: string, text: string): Promise<void> {
    const res = await this.fetchFn(`https://api.telegram.org/bot${this.token}/sendMessage`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text }), signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`Telegram ${res.status}`);
  }
}

/** Records replies instead of sending them. For tests and local development. */
export class SimulatedTelegramClient implements TelegramClient {
  readonly sent: Array<{ chatId: string; text: string }> = [];
  constructor(readonly botUsername = 'catetin_demo_bot') {}
  async sendMessage(chatId: string, text: string): Promise<void> { this.sent.push({ chatId, text }); }
}
