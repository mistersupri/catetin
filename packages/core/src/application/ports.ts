import type {
  AntamPrice, AssetKind, GlobalGold, Reminder, TelegramLink, Budget, Capture, CaptureStatus, Category, Debt, GmailConnection, Goal, Holding, HoldingTrade, Member, MemberView, Quote, Space,
  Transaction, TransactionType, User, Wallet,
} from '../domain/entities.js';

/* ---------- Persistence ports (implemented in infrastructure) ---------- */
export interface UserRepository {
  create(u: User): Promise<void>;
  findByEmail(email: string): Promise<User | null>;
  findById(id: string): Promise<User | null>;
}
export interface SpaceRepository {
  create(space: Space, owner: Member): Promise<void>;
  findById(id: string): Promise<Space | null>;
  findByInviteCode(code: string): Promise<Space | null>;
  listForUser(userId: string): Promise<Array<Space & { role: Member['role']; memberCount: number }>>;
  getMember(spaceId: string, userId: string): Promise<Member | null>;
  addMember(m: Member): Promise<void>;
  removeMember(spaceId: string, userId: string): Promise<void>;
  listMembers(spaceId: string): Promise<MemberView[]>;
}
export interface WalletRepository {
  create(w: Wallet): Promise<void>;
  findById(id: string): Promise<Wallet | null>;
  listBySpace(spaceId: string): Promise<Wallet[]>;
  delete(id: string): Promise<void>;
}
export interface CategoryRepository {
  createMany(c: Category[]): Promise<void>;
  findById(id: string): Promise<Category | null>;
  listBySpace(spaceId: string): Promise<Category[]>;
}
export interface TransactionFilter {
  from?: string;
  to?: string;
  type?: TransactionType;
  walletId?: string;
  categoryId?: string;
  /** Income/expense records that have no category yet (for example imported rows). */
  uncategorized?: boolean;
  limit?: number;
}
export interface TransactionRepository {
  create(t: Transaction): Promise<void>;
  findById(id: string): Promise<Transaction | null>;
  delete(id: string): Promise<void>;
  setCategory(id: string, categoryId: string): Promise<void>;
  list(spaceId: string, f?: TransactionFilter): Promise<Transaction[]>;
  /** Net change per wallet from all transactions (income - expense, transfers in/out). */
  balanceDeltas(spaceId: string): Promise<Record<string, number>>;
  countForWallet(walletId: string): Promise<number>;
}
export interface BudgetRepository {
  upsert(b: Budget): Promise<Budget>;
  findById(id: string): Promise<Budget | null>;
  listBySpace(spaceId: string): Promise<Budget[]>;
  delete(id: string): Promise<void>;
}
export interface GoalRepository {
  create(g: Goal): Promise<void>;
  findById(id: string): Promise<Goal | null>;
  listBySpace(spaceId: string): Promise<Goal[]>;
  update(g: Goal): Promise<void>;
  delete(id: string): Promise<void>;
}
export interface HoldingRepository {
  create(h: Holding, firstTrade: HoldingTrade): Promise<void>;
  findById(id: string): Promise<Holding | null>;
  findBySymbol(spaceId: string, kind: AssetKind, symbol: string): Promise<Holding | null>;
  listBySpace(spaceId: string): Promise<Holding[]>;
  update(h: Holding): Promise<void>;
  delete(id: string): Promise<void>;
  addTrade(t: HoldingTrade): Promise<void>;
  listTrades(holdingId: string): Promise<HoldingTrade[]>;
}

export interface ReminderRepository {
  create(r: Reminder): Promise<void>;
  findById(id: string): Promise<Reminder | null>;
  /** Open (not done) reminders of a space. */
  listOpen(spaceId: string): Promise<Reminder[]>;
  update(r: Reminder): Promise<void>;
  delete(id: string): Promise<void>;
}

export interface DebtRepository {
  create(x: Debt): Promise<void>;
  findById(id: string): Promise<Debt | null>;
  listBySpace(spaceId: string): Promise<Debt[]>;
  update(x: Debt): Promise<void>;
  delete(id: string): Promise<void>;
}

export interface CaptureRepository {
  /** Inserts unless (spaceId, source, externalId) already exists. Returns false when it did. */
  insertIfNew(c: Capture): Promise<boolean>;
  findById(id: string): Promise<Capture | null>;
  listBySpace(spaceId: string, status: CaptureStatus, limit: number): Promise<Capture[]>;
  /** Captures (any status except dismissed) that happened at or after `sinceIso`, for duplicate checks. */
  listSince(spaceId: string, sinceIso: string): Promise<Capture[]>;
  countByStatus(spaceId: string, status: CaptureStatus): Promise<number>;
  update(c: Capture): Promise<void>;
}
export interface GmailConnectionRepository {
  upsert(c: GmailConnection): Promise<void>;
  findByUser(userId: string): Promise<GmailConnection | null>;
  listAll(): Promise<GmailConnection[]>;
  delete(userId: string): Promise<void>;
}

/* ---------- Service ports ---------- */
export interface PasswordHasher {
  hash(plain: string): Promise<string>;
  verify(plain: string, hash: string): Promise<boolean>;
}
export interface TokenService {
  sign(userId: string): string;
  /** Returns the user id, or null when invalid / expired. */
  verify(token: string): string | null;
}
export interface IdGenerator {
  next(): string;
  inviteCode(): string;
}
export interface Clock {
  now(): Date;
}
export interface MarketDataProvider {
  /** Rupiah quote for one instrument, or null when unavailable. */
  getQuote(kind: AssetKind, symbol: string): Promise<Quote | null>;
}

export interface FxRateSource {
  /** Current rates against the Rupiah, or null when unavailable. */
  rates(): Promise<import('../domain/fx.js').FxRates | null>;
}

export interface GoldPriceSource {
  /** Antam sell and buyback price per gram, or null when the page cannot be read. */
  antam(): Promise<AntamPrice | null>;
  /** World gold price in USD/oz and Rupiah/gram, or null when unavailable. */
  global(): Promise<GlobalGold | null>;
}

export interface TelegramLinkRepository {
  saveCode(code: string, userId: string, spaceId: string, expiresAt: string): Promise<void>;
  /** Returns and deletes a code that has not expired. */
  takeCode(code: string, now: string): Promise<{ userId: string; spaceId: string } | null>;
  /** One chat per user: linking again replaces the old chat. */
  link(l: TelegramLink): Promise<void>;
  findByChat(chatId: string): Promise<TelegramLink | null>;
  findByUser(userId: string): Promise<TelegramLink | null>;
  unlink(userId: string): Promise<void>;
}
export interface TelegramClient {
  /** Public @username of the bot, shown to the user so they can open the chat. */
  readonly botUsername: string;
  sendMessage(chatId: string, text: string): Promise<void>;
}

export interface EmailMessage {
  id: string;
  from: string;
  subject: string;
  /** Plain text, already trimmed to a size that is safe to process. */
  body: string;
  receivedAt: string;
}
export interface GmailClient {
  authUrl(state: string): string;
  exchange(code: string): Promise<{ refreshToken: string | null; email: string }>;
  /** Payment-looking messages received at or after `sinceEpochSec`. */
  fetchRecent(refreshToken: string, sinceEpochSec: number): Promise<EmailMessage[]>;
  revoke(refreshToken: string): Promise<void>;
}
/** Encrypts secrets (OAuth refresh tokens) before they touch the database. */
export interface SecretBox {
  encrypt(plain: string): string;
  decrypt(enc: string): string;
}
/** What an e-mail says about one payment. `null` from the extractor means "not a payment". */
export interface EmailReading {
  type: 'expense' | 'income';
  amount: number;
  merchant: string;
  categoryName: string | null;
  reference: string | null;
}
export interface EmailExtractor {
  extract(msg: EmailMessage, expenseCategoryNames: string[]): Promise<EmailReading | null>;
}

export interface ReceiptImage { mimeType: string; base64: string }
/** What the scanner read off a receipt. Every field may be missing when it is not legible. */
export interface ReceiptReading {
  merchant: string | null;
  total: number | null;
  date: string | null;
  categoryName: string | null;
  source: 'gemini' | 'simulated';
}
export interface ReceiptScanner {
  scan(image: ReceiptImage, expenseCategoryNames: string[], today: string): Promise<ReceiptReading>;
}

export interface Deps {
  users: UserRepository;
  spaces: SpaceRepository;
  wallets: WalletRepository;
  categories: CategoryRepository;
  transactions: TransactionRepository;
  budgets: BudgetRepository;
  goals: GoalRepository;
  holdings: HoldingRepository;
  debts: DebtRepository;
  reminders: ReminderRepository;
  telegramLinks: TelegramLinkRepository;
  captures: CaptureRepository;
  gmailConnections: GmailConnectionRepository;
  hasher: PasswordHasher;
  tokens: TokenService;
  ids: IdGenerator;
  clock: Clock;
  market: MarketDataProvider;
  gold?: GoldPriceSource;
  fx?: FxRateSource;
  telegram?: TelegramClient;
  /** Optional: receipt OCR is only available when a scanner is configured. */
  receipts?: ReceiptScanner;
  /** Optional: Gmail integration is only available when a client and secret box are configured. */
  gmail?: GmailClient;
  secrets?: SecretBox;
  /** Optional smarter e-mail reader (e.g. Gemini). Falls back to the built-in rules. */
  emailExtractor?: EmailExtractor;
}
