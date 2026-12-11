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
    receiptProvider: env.RECEIPT_PROVIDER === 'simulated' ? 'simulated' : env.GEMINI_API_KEY ? 'gemini' : 'none',
  };
}
