import type { EmailExtractor, EmailMessage, EmailReading, GmailClient } from '@catetin/core';
import { extractReference } from '@catetin/core';
import { z } from 'zod';

const SCOPE = 'https://www.googleapis.com/auth/gmail.readonly openid email';
const SEARCH =
  '(struk OR receipt OR invoice OR "bukti pembayaran" OR "pembayaran berhasil" OR "payment" OR transaksi OR pesanan OR "top up") ' +
  '-in:spam -in:trash -category:promotions -category:social';
const MAX_MESSAGES = 30;
const MAX_BODY = 12_000;

interface GmailPart { mimeType?: string; body?: { data?: string }; parts?: GmailPart[]; headers?: { name: string; value: string }[] }

const b64 = (s: string) => Buffer.from(s, 'base64url').toString('utf8');
const stripHtml = (h: string) => h.replace(/<(style|script)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

function bodyText(part: GmailPart): string {
  const found: { plain: string[]; html: string[] } = { plain: [], html: [] };
  const walk = (p: GmailPart) => {
    if (p.mimeType === 'text/plain' && p.body?.data) found.plain.push(b64(p.body.data));
    else if (p.mimeType === 'text/html' && p.body?.data) found.html.push(stripHtml(b64(p.body.data)));
    p.parts?.forEach(walk);
  };
  walk(part);
  return (found.plain.join('\n') || found.html.join('\n')).replace(/\s+/g, ' ').trim().slice(0, MAX_BODY);
}

/** Real Gmail via OAuth 2.0 (read-only scope). Nothing is stored except the refresh token (encrypted by the caller). */
export class GoogleGmailClient implements GmailClient {
  constructor(
    private readonly clientId: string,
    private readonly clientSecret: string,
    private readonly redirectUri: string,
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  authUrl(state: string): string {
    const q = new URLSearchParams({
      client_id: this.clientId, redirect_uri: this.redirectUri, response_type: 'code', scope: SCOPE,
      access_type: 'offline', prompt: 'consent', state,
    });
    return `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
  }

  private async token(params: Record<string, string>) {
    const res = await this.fetchFn('https://oauth2.googleapis.com/token', {
      method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: this.clientId, client_secret: this.clientSecret, ...params }),
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) throw new Error(`Google menolak permintaan token (${res.status})`);
    return (await res.json()) as { access_token?: string; refresh_token?: string; id_token?: string };
  }

  async exchange(code: string) {
    const t = await this.token({ code, grant_type: 'authorization_code', redirect_uri: this.redirectUri });
    let email = '';
    try { email = (JSON.parse(Buffer.from(t.id_token?.split('.')[1] ?? '', 'base64url').toString()) as { email?: string }).email ?? ''; } catch { /* no id_token */ }
    return { refreshToken: t.refresh_token ?? null, email: email || 'akun Google' };
  }

  async fetchRecent(refreshToken: string, sinceEpochSec: number): Promise<EmailMessage[]> {
    const access = (await this.token({ refresh_token: refreshToken, grant_type: 'refresh_token' })).access_token;
    if (!access) throw new Error('Akses Gmail ditolak. Sambungkan ulang');
    const api = async <T,>(path: string) => {
      const res = await this.fetchFn(`https://gmail.googleapis.com/gmail/v1/users/me/${path}`, {
        headers: { authorization: `Bearer ${access}` }, signal: AbortSignal.timeout(20_000),
      });
      if (!res.ok) throw new Error(`Gmail menolak permintaan (${res.status})`);
      return (await res.json()) as T;
    };
    const list = await api<{ messages?: { id: string }[] }>(
      `messages?${new URLSearchParams({ q: `after:${sinceEpochSec} ${SEARCH}`, maxResults: String(MAX_MESSAGES) })}`,
    );
    const out: EmailMessage[] = [];
    for (const { id } of list.messages ?? []) {
      const m = await api<GmailPart & { internalDate?: string; payload?: GmailPart }>(`messages/${id}?format=full`);
      const payload = m.payload ?? m;
      const h = (n: string) => payload.headers?.find((x) => x.name.toLowerCase() === n)?.value ?? '';
      out.push({
        id, from: h('from'), subject: h('subject'), body: bodyText(payload),
        receivedAt: new Date(Number(m.internalDate) || Date.now()).toISOString(),
      });
    }
    return out;
  }

  async revoke(refreshToken: string): Promise<void> {
    await this.fetchFn('https://oauth2.googleapis.com/revoke', {
      method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ token: refreshToken }), signal: AbortSignal.timeout(10_000),
    });
  }
}

/** E2E/dev double: no Google involved. Connect "succeeds" instantly and three canned mails come back. */
export class SimulatedGmailClient implements GmailClient {
  constructor(private readonly redirectUri: string, private readonly now: () => Date = () => new Date()) {}
  authUrl(state: string) {
    return `${this.redirectUri}?${new URLSearchParams({ code: 'simulated', state })}`;
  }
  async exchange() {
    return { refreshToken: 'simulated-refresh-token', email: 'akun-simulasi@example.com' };
  }
  async fetchRecent(): Promise<EmailMessage[]> {
    const at = (minAgo: number) => new Date(this.now().getTime() - minAgo * 60_000).toISOString();
    return [
      { id: 'sim-1', from: '"Gojek" <no-reply@gojek.com>', subject: 'Pembayaran GoFood berhasil', body: 'Terima kasih. Pembayaran GoFood Rp45.000 berhasil.', receivedAt: at(0) },
      { id: 'sim-2', from: '"Tokopedia" <no-reply@tokopedia.com>', subject: 'Pesanan dibayar', body: 'Pembayaran Rp 150.000 berhasil. Invoice INV/20261214/XVIII/123456', receivedAt: at(300) },
      { id: 'sim-3', from: '"Toko Promo" <promo@example.com>', subject: 'Diskon besar', body: 'Hemat sampai Rp50.000 hari ini saja', receivedAt: at(10) },
    ];
  }
  async revoke() {}
}

const reading = z.object({
  isPayment: z.boolean().nullable().optional(),
  direction: z.enum(['expense', 'income']).nullable().optional(),
  total: z.number().nullable().optional(),
  merchant: z.string().nullable().optional(),
  category: z.string().nullable().optional(),
  reference: z.string().nullable().optional(),
});

/** Reads one e-mail with Gemini. The mail text goes to Google's Gemini API, so this is opt-in via GEMINI_API_KEY. */
export class GeminiEmailExtractor implements EmailExtractor {
  constructor(
    private readonly apiKey: string,
    private readonly model = 'gemini-2.5-flash',
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  async extract(msg: EmailMessage, categories: string[]): Promise<EmailReading | null> {
    const prompt = [
      'Kamu membaca satu email dan memutuskan apakah itu bukti pembayaran/struk/transaksi uang yang SUDAH terjadi (bukan promo, tagihan yang belum dibayar, atau newsletter). Jawab hanya JSON.',
      '- isPayment: true hanya jika pembayaran atau uang masuk sudah terjadi.',
      '- direction: "expense" jika pengguna membayar, "income" jika pengguna menerima uang.',
      '- total: jumlah Rupiah sebagai bilangan bulat tanpa pemisah ribuan, atau null jika tidak jelas. Jangan menebak.',
      '- merchant: nama toko/merchant/pengirim, atau null.',
      `- category: salah satu persis dari: ${categories.join(', ')}, atau null.`,
      '- reference: nomor referensi/invoice/order bila ada, atau null.',
      '',
      `Dari: ${msg.from}`, `Subjek: ${msg.subject}`, `Isi: ${msg.body.slice(0, 6000)}`,
    ].join('\n');
    const res = await this.fetchFn(`https://generativelanguage.googleapis.com/v1beta/models/${this.model}:generateContent`, {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': this.apiKey },
      signal: AbortSignal.timeout(30_000),
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0, responseMimeType: 'application/json',
          responseSchema: {
            type: 'OBJECT',
            properties: {
              isPayment: { type: 'BOOLEAN', nullable: true }, direction: { type: 'STRING', nullable: true },
              total: { type: 'NUMBER', nullable: true }, merchant: { type: 'STRING', nullable: true },
              category: { type: 'STRING', nullable: true }, reference: { type: 'STRING', nullable: true },
            },
          },
        },
      }),
    });
    if (!res.ok) throw new Error(`Gemini menolak permintaan (${res.status})`);
    const json = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    const text = json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
    const r = reading.parse(JSON.parse(text));
    const total = r.total != null ? Math.round(r.total) : 0;
    if (!r.isPayment || !r.direction || total <= 0) return null;
    return {
      type: r.direction, amount: total, merchant: (r.merchant ?? '').trim() || msg.from,
      categoryName: r.category ?? null, reference: r.reference?.trim() || extractReference(`${msg.subject}. ${msg.body}`),
    };
  }
}
