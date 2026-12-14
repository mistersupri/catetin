export interface Config {
  port: number;
  host: string;
  databaseFile: string;
  jwtSecret: string;
  corsOrigin: string[] | boolean;
  marketProvider: 'yahoo' | 'simulated';
  marketFallback: 'simulated' | 'none';
  telegramBotToken: string | null;
  telegramBotUsername: string;
  telegramWebhookSecret: string | null;
  telegramProvider: 'telegram' | 'simulated' | 'off';
  antamSellUrl: string;
  antamBuybackUrl: string;
  authRateLimit: number;
  geminiApiKey: string | null;
  geminiModel: string;
  receiptProvider: 'gemini' | 'simulated' | 'none';
  googleClientId: string | null;
  googleClientSecret: string | null;
  /** Public address of this API, used for the Google redirect URI. */
  publicApiUrl: string;
  /** Where the browser lands after Google sign-in (the web app). Empty = same origin. */
  webUrl: string;
  gmailProvider: 'google' | 'simulated' | 'none';
  gmailSyncMinutes: number;
  /** Key for encrypting stored OAuth tokens. Defaults to the JWT secret. */
  encryptionKey: string;
  /** Trust X-Forwarded-For from the reverse proxy (needed for per-client rate limits behind nginx/Caddy). */
  trustProxy: boolean;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const production = env.NODE_ENV === 'production';
  if (production) {
    const secret = env.JWT_SECRET ?? '';
    if (!secret) throw new Error('JWT_SECRET is required in production');
    if (secret.length < 32 || /^(change|secret|dev-only)/i.test(secret)) {
      throw new Error('JWT_SECRET must be a random string of at least 32 characters (try: openssl rand -hex 32)');
    }
  }
  return {
    port: Number(env.PORT ?? 3001),
    host: env.HOST ?? '0.0.0.0',
    databaseFile: env.DATABASE_FILE ?? './catetin.db',
    jwtSecret: env.JWT_SECRET ?? 'dev-only-insecure-secret',
    corsOrigin: env.CORS_ORIGIN ? env.CORS_ORIGIN.split(',').map((s) => s.trim()) : true,
    marketProvider: env.MARKET_PROVIDER === 'simulated' ? 'simulated' : 'yahoo',
    marketFallback: env.MARKET_FALLBACK === 'simulated' ? 'simulated' : 'none',
    telegramBotToken: env.TELEGRAM_BOT_TOKEN || null,
    telegramBotUsername: (env.TELEGRAM_BOT_USERNAME || '').replace(/^@/, ''),
    telegramWebhookSecret: env.TELEGRAM_WEBHOOK_SECRET || null,
    telegramProvider: env.TELEGRAM_PROVIDER === 'simulated' ? 'simulated' : env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_BOT_USERNAME && env.TELEGRAM_WEBHOOK_SECRET ? 'telegram' : 'off',
    antamSellUrl: env.ANTAM_SELL_URL || 'https://logammulia.com/harga-hari-ini/emas?tab=beli',
    antamBuybackUrl: env.ANTAM_BUYBACK_URL || 'https://logammulia.com/harga-hari-ini/emas?tab=jual',
    authRateLimit: Number(env.AUTH_RATE_LIMIT ?? 20),
    geminiApiKey: env.GEMINI_API_KEY || null,
    geminiModel: env.GEMINI_MODEL || 'gemini-2.5-flash',
    googleClientId: env.GOOGLE_CLIENT_ID || null,
    googleClientSecret: env.GOOGLE_CLIENT_SECRET || null,
    publicApiUrl: (env.PUBLIC_API_URL ?? `http://localhost:${env.PORT ?? 3001}`).replace(/\/+$/, ''),
    webUrl: (env.WEB_URL ?? '').replace(/\/+$/, ''),
    gmailProvider: env.GMAIL_PROVIDER === 'simulated' ? 'simulated' : env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET ? 'google' : 'none',
    trustProxy: env.TRUST_PROXY === 'true',
    encryptionKey: env.ENCRYPTION_KEY || env.JWT_SECRET || 'dev-only-insecure-secret',
    gmailSyncMinutes: Number(env.GMAIL_SYNC_MINUTES ?? 15),
    receiptProvider: env.RECEIPT_PROVIDER === 'simulated' ? 'simulated' : env.GEMINI_API_KEY ? 'gemini' : 'none',
  };
}
