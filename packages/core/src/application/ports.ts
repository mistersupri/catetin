import type {
  AssetKind, Budget, Category, Debt, Goal, Holding, HoldingTrade, Member, MemberView, Quote, Space,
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
  limit?: number;
}
export interface TransactionRepository {
  create(t: Transaction): Promise<void>;
  findById(id: string): Promise<Transaction | null>;
  delete(id: string): Promise<void>;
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

export interface DebtRepository {
  create(x: Debt): Promise<void>;
  findById(id: string): Promise<Debt | null>;
  listBySpace(spaceId: string): Promise<Debt[]>;
  update(x: Debt): Promise<void>;
  delete(id: string): Promise<void>;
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
  hasher: PasswordHasher;
  tokens: TokenService;
  ids: IdGenerator;
  clock: Clock;
  market: MarketDataProvider;
  /** Optional: receipt OCR is only available when a scanner is configured. */
  receipts?: ReceiptScanner;
}
