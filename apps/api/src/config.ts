export interface Config {
  port: number;
  host: string;
  databaseFile: string;
  jwtSecret: string;
  corsOrigin: string[] | boolean;
  marketProvider: 'yahoo' | 'simulated';
  marketFallback: 'simulated' | 'none';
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
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const production = env.NODE_ENV === 'production';
  if (production && !env.JWT_SECRET) throw new Error('JWT_SECRET is required in production');
  return {
    port: Number(env.PORT ?? 3001),
    host: env.HOST ?? '0.0.0.0',
    databaseFile: env.DATABASE_FILE ?? './catetin.db',
    jwtSecret: env.JWT_SECRET ?? 'dev-only-insecure-secret',
    corsOrigin: env.CORS_ORIGIN ? env.CORS_ORIGIN.split(',').map((s) => s.trim()) : true,
    marketProvider: env.MARKET_PROVIDER === 'simulated' ? 'simulated' : 'yahoo',
    marketFallback: env.MARKET_FALLBACK === 'simulated' ? 'simulated' : 'none',
    authRateLimit: Number(env.AUTH_RATE_LIMIT ?? 20),
    geminiApiKey: env.GEMINI_API_KEY || null,
    geminiModel: env.GEMINI_MODEL || 'gemini-2.5-flash',
    googleClientId: env.GOOGLE_CLIENT_ID || null,
    googleClientSecret: env.GOOGLE_CLIENT_SECRET || null,
    publicApiUrl: (env.PUBLIC_API_URL ?? `http://localhost:${env.PORT ?? 3001}`).replace(/\/+$/, ''),
    webUrl: (env.WEB_URL ?? '').replace(/\/+$/, ''),
    gmailProvider: env.GMAIL_PROVIDER === 'simulated' ? 'simulated' : env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET ? 'google' : 'none',
    encryptionKey: env.ENCRYPTION_KEY || env.JWT_SECRET || 'dev-only-insecure-secret',
    gmailSyncMinutes: Number(env.GMAIL_SYNC_MINUTES ?? 15),
    receiptProvider: env.RECEIPT_PROVIDER === 'simulated' ? 'simulated' : env.GEMINI_API_KEY ? 'gemini' : 'none',
  };
}
