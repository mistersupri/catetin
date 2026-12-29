import { createApplication, type Application, type Deps } from '@catetin/core';
import type { Config } from './config.js';
import { openDatabase } from './infrastructure/sqlite/database.js';
import { sqliteRepositories } from './infrastructure/sqlite/repositories.js';
import { aesSecretBox, hmacTokens, scryptHasher, uuidGenerator } from './infrastructure/security/crypto.js';
import { GeminiEmailExtractor, GoogleGmailClient, SimulatedGmailClient } from './infrastructure/gmail/clients.js';
import { GeminiReceiptScanner, SimulatedReceiptScanner } from './infrastructure/receipts/scanners.js';
import { AntamBuybackFirst, CachedGoldSource, LogamMuliaGoldSource, SimulatedGoldSource } from './infrastructure/market/gold.js';
import { HttpTelegramClient, SimulatedTelegramClient } from './infrastructure/telegram/client.js';
import { CachedFxSource, LiveFxSource, SimulatedFxSource } from './infrastructure/market/fx.js';
import { CachedMarketProvider, SimulatedMarketProvider, YahooMarketProvider } from './infrastructure/market/providers.js';

export interface Container {
  app: Application;
  tokens: Deps['tokens'];
  close(): void;
}

/** Composition root: the only place that wires concrete adapters to ports. */
export function buildContainer(config: Config, overrides: Partial<Deps> = {}): Container {
  const db = openDatabase(config.databaseFile);
  const simulated = new SimulatedMarketProvider();
  const gold = new CachedGoldSource(config.marketProvider === 'simulated' ? new SimulatedGoldSource() : new LogamMuliaGoldSource({ sell: config.antamSellUrl, buyback: config.antamBuybackUrl }));
  const market = new AntamBuybackFirst(new CachedMarketProvider(
    config.marketProvider === 'simulated' ? simulated : new YahooMarketProvider(),
    config.marketProvider === 'yahoo' && config.marketFallback === 'simulated' ? simulated : null,
  ), gold);
  const deps: Deps = {
    ...sqliteRepositories(db),
    hasher: scryptHasher,
    tokens: hmacTokens(config.jwtSecret),
    ids: uuidGenerator,
    clock: { now: () => new Date() },
    market,
    gold,
    fx: new CachedFxSource(config.marketProvider === 'simulated' ? new SimulatedFxSource() : new LiveFxSource()),
    telegram: config.telegramProvider === 'simulated' ? new SimulatedTelegramClient()
      : config.telegramProvider === 'telegram' ? new HttpTelegramClient(config.telegramBotToken!, config.telegramBotUsername) : undefined,
    receipts: config.receiptProvider === 'simulated' ? new SimulatedReceiptScanner()
      : config.receiptProvider === 'gemini' && config.geminiApiKey ? new GeminiReceiptScanner(config.geminiApiKey, config.geminiModel)
      : undefined,
    secrets: aesSecretBox(config.encryptionKey),
    gmail: config.gmailProvider === 'simulated' ? new SimulatedGmailClient(`${config.publicApiUrl}/api/v1/gmail/callback`)
      : config.gmailProvider === 'google' && config.googleClientId && config.googleClientSecret
        ? new GoogleGmailClient(config.googleClientId, config.googleClientSecret, `${config.publicApiUrl}/api/v1/gmail/callback`)
        : undefined,
    emailExtractor: config.geminiApiKey && config.gmailProvider !== 'simulated' ? new GeminiEmailExtractor(config.geminiApiKey, config.geminiModel) : undefined,
    ...overrides,
  };
  return { app: createApplication(deps), tokens: deps.tokens, close: () => db.close() };
}
