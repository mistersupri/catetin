import { describe, expect, it } from 'vitest';
import { GeminiReceiptScanner } from './infrastructure/receipts/scanners.js';

const image = { mimeType: 'image/jpeg', base64: 'aGVsbG8=' };
const reply = (body: unknown, status = 200) => async () => new Response(JSON.stringify(body), { status });
const gemini = (obj: unknown) => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(obj) }] } }] });

describe('GeminiReceiptScanner', () => {
  it('sends the key as a header and parses structured output', async () => {
    let seen: { url: string; init: RequestInit } | undefined;
    const f = (async (url: string, init: RequestInit) => {
      seen = { url, init };
      return new Response(JSON.stringify(gemini({ merchant: 'Indomaret', total: 53200, date: '2026-12-01', category: 'Belanja' })));
    }) as unknown as typeof fetch;
    const r = await new GeminiReceiptScanner('KEY', 'm1', f).scan(image, ['Belanja'], '2026-12-08');
    expect(r).toEqual({ merchant: 'Indomaret', total: 53200, date: '2026-12-01', categoryName: 'Belanja', source: 'gemini' });
    expect(seen!.url).toContain('models/m1:generateContent');
    expect((seen!.init.headers as Record<string, string>)['x-goog-api-key']).toBe('KEY');
    expect(seen!.url).not.toContain('KEY');
  });

  it('maps upstream failures and garbage to a friendly UNAVAILABLE error', async () => {
    await expect(new GeminiReceiptScanner('K', 'm', reply({}, 429) as unknown as typeof fetch).scan(image, [], 'x')).rejects.toMatchObject({ code: 'UNAVAILABLE' });
    const bad = reply({ candidates: [{ content: { parts: [{ text: 'bukan json' }] } }] }) as unknown as typeof fetch;
    await expect(new GeminiReceiptScanner('K', 'm', bad).scan(image, [], 'x')).rejects.toMatchObject({ code: 'UNAVAILABLE' });
  });
});
