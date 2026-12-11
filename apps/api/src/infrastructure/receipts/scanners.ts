import { z } from 'zod';
import { DomainError, type ReceiptImage, type ReceiptReading, type ReceiptScanner } from '@catetin/core';

const reading = z.object({
  merchant: z.string().nullable().optional(),
  total: z.number().nullable().optional(),
  date: z.string().nullable().optional(),
  category: z.string().nullable().optional(),
});

/** Reads receipts with Google Gemini (vision + structured JSON output). */
export class GeminiReceiptScanner implements ReceiptScanner {
  constructor(
    private readonly apiKey: string,
    private readonly model = 'gemini-2.5-flash',
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  async scan(image: ReceiptImage, categories: string[], today: string): Promise<ReceiptReading> {
    const prompt = [
      'Kamu membaca foto struk belanja Indonesia. Ambil data berikut dan jawab hanya dengan JSON.',
      '- merchant: nama toko/merchant, atau null jika tidak terbaca.',
      '- total: total yang harus dibayar (setelah pajak/diskon) dalam Rupiah sebagai bilangan bulat tanpa pemisah ribuan, atau null jika tidak terbaca. Jangan menebak.',
      `- date: tanggal transaksi format YYYY-MM-DD (hari ini ${today}), atau null jika tidak terbaca.`,
      `- category: pilih satu persis dari daftar ini yang paling cocok, atau null: ${categories.join(', ')}.`,
      'Jika foto bukan struk, semua isi null.',
    ].join('\n');
    let res: Response;
    try {
      res = await this.fetchFn(`https://generativelanguage.googleapis.com/v1beta/models/${this.model}:generateContent`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': this.apiKey },
        signal: AbortSignal.timeout(30_000),
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: image.mimeType, data: image.base64 } }] }],
          generationConfig: {
            temperature: 0,
            responseMimeType: 'application/json',
            responseSchema: {
              type: 'OBJECT',
              properties: {
                merchant: { type: 'STRING', nullable: true }, total: { type: 'NUMBER', nullable: true },
                date: { type: 'STRING', nullable: true }, category: { type: 'STRING', nullable: true },
              },
            },
          },
        }),
      });
    } catch {
      throw new DomainError('UNAVAILABLE', 'Layanan baca struk tidak bisa dihubungi. Coba lagi atau catat manual');
    }
    if (!res.ok) throw new DomainError('UNAVAILABLE', `Layanan baca struk menolak permintaan (${res.status}). Coba lagi nanti`);
    const json = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    const text = json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
    let parsed: z.infer<typeof reading>;
    try { parsed = reading.parse(JSON.parse(text)); } catch {
      throw new DomainError('UNAVAILABLE', 'Hasil baca struk tidak bisa dipahami. Coba foto ulang');
    }
    return {
      merchant: parsed.merchant ?? null, total: parsed.total ?? null, date: parsed.date ?? null,
      categoryName: parsed.category ?? null, source: 'gemini',
    };
  }
}

/** Test double for e2e only: returns one fixed reading and says so (source "simulated"). */
export class SimulatedReceiptScanner implements ReceiptScanner {
  async scan(_i: ReceiptImage, categories: string[], today: string): Promise<ReceiptReading> {
    return {
      merchant: 'Toko contoh (simulasi)', total: 87_500, date: today,
      categoryName: categories.includes('Belanja') ? 'Belanja' : (categories[0] ?? null), source: 'simulated',
    };
  }
}
