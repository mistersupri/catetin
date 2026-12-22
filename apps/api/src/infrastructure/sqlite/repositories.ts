import type { DatabaseSync, SQLInputValue } from 'node:sqlite';
import type {
  Capture, CaptureRepository, TelegramLink, TelegramLinkRepository, Reminder, ReminderRepository, GmailConnection, GmailConnectionRepository, Budget, BudgetRepository, Category, Debt, DebtRepository, CategoryRepository, Deps, Goal, GoalRepository, Holding,
  HoldingRepository, HoldingTrade, Member, MemberView, Space, SpaceRepository, Transaction,
  TransactionFilter, TransactionRepository, User, UserRepository, Wallet, WalletRepository,
} from '@catetin/core';
import { inTransaction } from './database.js';

type Row = Record<string, unknown>;
const all = (db: DatabaseSync, sql: string, ...p: SQLInputValue[]) => db.prepare(sql).all(...p) as Row[];
const one = (db: DatabaseSync, sql: string, ...p: SQLInputValue[]) => (db.prepare(sql).get(...p) as Row | undefined) ?? null;
const run = (db: DatabaseSync, sql: string, ...p: SQLInputValue[]) => void db.prepare(sql).run(...p);

const toUser = (r: Row): User => ({
  id: r.id as string, email: r.email as string, name: r.name as string,
  passwordHash: r.password_hash as string, createdAt: r.created_at as string,
});
const toSpace = (r: Row): Space => ({
  id: r.id as string, name: r.name as string, kind: r.kind as Space['kind'],
  inviteCode: r.invite_code as string, ownerId: r.owner_id as string, createdAt: r.created_at as string,
});
const toWallet = (r: Row): Wallet => ({
  id: r.id as string, spaceId: r.space_id as string, name: r.name as string, type: r.type as Wallet['type'],
  initialBalance: r.initial_balance as number, createdAt: r.created_at as string,
});
const toCategory = (r: Row): Category => ({
  id: r.id as string, spaceId: r.space_id as string, name: r.name as string,
  type: r.type as Category['type'], icon: r.icon as string,
});
const toTx = (r: Row): Transaction => ({
  id: r.id as string, spaceId: r.space_id as string, type: r.type as Transaction['type'],
  amount: r.amount as number, walletId: r.wallet_id as string, toWalletId: (r.to_wallet_id as string) ?? null,
  categoryId: (r.category_id as string) ?? null, note: r.note as string, date: r.date as string,
  createdBy: r.created_by as string, createdAt: r.created_at as string,
});
const toBudget = (r: Row): Budget => ({
  id: r.id as string, spaceId: r.space_id as string, categoryId: r.category_id as string, amount: r.amount as number,
  rollover: (r.rollover as Budget['rollover']) ?? 'none', startMonth: (r.start_month as string | null) ?? null, endMonth: (r.end_month as string | null) ?? null,
});
const toGoal = (r: Row): Goal => ({
  id: r.id as string, spaceId: r.space_id as string, name: r.name as string, icon: r.icon as string,
  targetAmount: r.target_amount as number, savedAmount: r.saved_amount as number,
  targetDate: (r.target_date as string) ?? null, createdAt: r.created_at as string,
});
const toHolding = (r: Row): Holding => ({
  id: r.id as string, spaceId: r.space_id as string, kind: r.kind as Holding['kind'], symbol: r.symbol as string,
  name: r.name as string, quantity: r.quantity as number, avgCost: r.avg_cost as number,
  manualPrice: (r.manual_price as number) ?? null, manualPriceAt: (r.manual_price_at as string) ?? null,
  createdAt: r.created_at as string,
});
const toTrade = (r: Row): HoldingTrade => ({
  id: r.id as string, holdingId: r.holding_id as string, side: r.side as HoldingTrade['side'],
  quantity: r.quantity as number, price: r.price as number, date: r.date as string, createdBy: r.created_by as string,
});

const toDebt = (r: Row): Debt => ({
  id: r.id as string, spaceId: r.space_id as string, kind: r.kind as Debt['kind'], person: r.person as string,
  amount: r.amount as number, paidAmount: r.paid_amount as number, dueDate: (r.due_date as string) ?? null,
  remindDaysBefore: (r.remind_days_before as number) ?? 3,
  note: r.note as string, createdBy: r.created_by as string, createdAt: r.created_at as string,
});

const toCapture = (r: Row): Capture => ({
  id: r.id as string, spaceId: r.space_id as string, userId: r.user_id as string, source: r.source as Capture['source'],
  externalId: r.external_id as string, type: r.type as Capture['type'], amount: r.amount as number,
  merchant: r.merchant as string, note: r.note as string, categoryId: (r.category_id as string) ?? null,
  occurredAt: r.occurred_at as string, reference: (r.reference as string) ?? null, status: r.status as Capture['status'],
  duplicateOf: (r.duplicate_of as string) ?? null, transactionId: (r.transaction_id as string) ?? null,
  createdAt: r.created_at as string,
});
const toGmail = (r: Row): GmailConnection => ({
  userId: r.user_id as string, spaceId: r.space_id as string, email: r.email as string,
  refreshTokenEnc: r.refresh_token_enc as string, connectedAt: r.connected_at as string,
  lastSyncAt: (r.last_sync_at as string) ?? null,
});

export function sqliteRepositories(db: DatabaseSync): Pick<
  Deps,
  'users' | 'spaces' | 'wallets' | 'categories' | 'transactions' | 'budgets' | 'goals' | 'holdings' | 'debts' | 'reminders' | 'telegramLinks' | 'captures' | 'gmailConnections'
> {
  const users: UserRepository = {
    async create(u) {
      run(db, 'INSERT INTO users (id,email,name,password_hash,created_at) VALUES (?,?,?,?,?)',
        u.id, u.email, u.name, u.passwordHash, u.createdAt);
    },
    async findByEmail(email) {
      const r = one(db, 'SELECT * FROM users WHERE email = ?', email);
      return r && toUser(r);
    },
    async findById(id) {
      const r = one(db, 'SELECT * FROM users WHERE id = ?', id);
      return r && toUser(r);
    },
  };

  const spaces: SpaceRepository = {
    async create(s, owner) {
      inTransaction(db, () => {
        run(db, 'INSERT INTO spaces (id,name,kind,invite_code,owner_id,created_at) VALUES (?,?,?,?,?,?)',
          s.id, s.name, s.kind, s.inviteCode, s.ownerId, s.createdAt);
        run(db, 'INSERT INTO members (space_id,user_id,role,joined_at) VALUES (?,?,?,?)',
          owner.spaceId, owner.userId, owner.role, owner.joinedAt);
      });
    },
    async findById(id) {
      const r = one(db, 'SELECT * FROM spaces WHERE id = ?', id);
      return r && toSpace(r);
    },
    async findByInviteCode(code) {
      const r = one(db, 'SELECT * FROM spaces WHERE invite_code = ?', code);
      return r && toSpace(r);
    },
    async listForUser(userId) {
      return all(db,
        `SELECT s.*, m.role, (SELECT COUNT(*) FROM members x WHERE x.space_id = s.id) AS member_count
         FROM spaces s JOIN members m ON m.space_id = s.id WHERE m.user_id = ? ORDER BY s.created_at`, userId,
      ).map((r) => ({ ...toSpace(r), role: r.role as Member['role'], memberCount: r.member_count as number }));
    },
    async getMember(spaceId, userId) {
      const r = one(db, 'SELECT * FROM members WHERE space_id = ? AND user_id = ?', spaceId, userId);
      return r && { spaceId, userId, role: r.role as Member['role'], joinedAt: r.joined_at as string };
    },
    async addMember(m) {
      run(db, 'INSERT INTO members (space_id,user_id,role,joined_at) VALUES (?,?,?,?)', m.spaceId, m.userId, m.role, m.joinedAt);
    },
    async removeMember(spaceId, userId) {
      run(db, 'DELETE FROM members WHERE space_id = ? AND user_id = ?', spaceId, userId);
    },
    async listMembers(spaceId): Promise<MemberView[]> {
      return all(db,
        `SELECT m.*, u.name, u.email FROM members m JOIN users u ON u.id = m.user_id
         WHERE m.space_id = ? ORDER BY m.joined_at`, spaceId,
      ).map((r) => ({
        spaceId, userId: r.user_id as string, role: r.role as Member['role'], joinedAt: r.joined_at as string,
        name: r.name as string, email: r.email as string,
      }));
    },
  };

  const wallets: WalletRepository = {
    async create(w) {
      run(db, 'INSERT INTO wallets (id,space_id,name,type,initial_balance,created_at) VALUES (?,?,?,?,?,?)',
        w.id, w.spaceId, w.name, w.type, w.initialBalance, w.createdAt);
    },
    async findById(id) {
      const r = one(db, 'SELECT * FROM wallets WHERE id = ?', id);
      return r && toWallet(r);
    },
    async listBySpace(spaceId) {
      return all(db, 'SELECT * FROM wallets WHERE space_id = ? ORDER BY created_at, rowid', spaceId).map(toWallet);
    },
    async delete(id) {
      run(db, 'DELETE FROM wallets WHERE id = ?', id);
    },
  };

  const categories: CategoryRepository = {
    async createMany(cs) {
      inTransaction(db, () => {
        for (const c of cs) run(db, 'INSERT INTO categories (id,space_id,name,type,icon) VALUES (?,?,?,?,?)', c.id, c.spaceId, c.name, c.type, c.icon);
      });
    },
    async findById(id) {
      const r = one(db, 'SELECT * FROM categories WHERE id = ?', id);
      return r && toCategory(r);
    },
    async listBySpace(spaceId) {
      return all(db, 'SELECT * FROM categories WHERE space_id = ? ORDER BY rowid', spaceId).map(toCategory);
    },
  };

  const transactions: TransactionRepository = {
    async create(t) {
      run(db,
        `INSERT INTO transactions (id,space_id,type,amount,wallet_id,to_wallet_id,category_id,note,date,created_by,created_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
        t.id, t.spaceId, t.type, t.amount, t.walletId, t.toWalletId, t.categoryId, t.note, t.date, t.createdBy, t.createdAt);
    },
    async findById(id) {
      const r = one(db, 'SELECT * FROM transactions WHERE id = ?', id);
      return r && toTx(r);
    },
    async delete(id) {
      run(db, 'DELETE FROM transactions WHERE id = ?', id);
    },
    async setCategory(id, categoryId) {
      run(db, 'UPDATE transactions SET category_id = ? WHERE id = ?', categoryId, id);
    },
    async list(spaceId, f: TransactionFilter = {}) {
      const where = ['space_id = ?'];
      const params: SQLInputValue[] = [spaceId];
      const add = (cond: string, v: SQLInputValue | undefined) => {
        if (v !== undefined) { where.push(cond); params.push(v); }
      };
      add('date >= ?', f.from);
      add('date <= ?', f.to);
      add('type = ?', f.type);
      add('(wallet_id = ? OR to_wallet_id = ?)', f.walletId);
      if (f.walletId) params.push(f.walletId);
      add('category_id = ?', f.categoryId);
      if (f.uncategorized) where.push("category_id IS NULL AND type != 'transfer'");
      const limit = f.limit && f.limit > 0 ? ` LIMIT ${Math.min(Math.floor(f.limit), 1000)}` : '';
      return all(db, `SELECT * FROM transactions WHERE ${where.join(' AND ')} ORDER BY date DESC, created_at DESC, rowid DESC${limit}`, ...params).map(toTx);
    },
    async balanceDeltas(spaceId) {
      const out: Record<string, number> = {};
      const add = (id: unknown, v: unknown) => { out[id as string] = (out[id as string] ?? 0) + (v as number); };
      for (const r of all(db,
        `SELECT wallet_id AS id, SUM(CASE type WHEN 'income' THEN amount ELSE -amount END) AS d
         FROM transactions WHERE space_id = ? GROUP BY wallet_id`, spaceId)) add(r.id, r.d);
      for (const r of all(db,
        `SELECT to_wallet_id AS id, SUM(amount) AS d FROM transactions
         WHERE space_id = ? AND type = 'transfer' GROUP BY to_wallet_id`, spaceId)) add(r.id, r.d);
      return out;
    },
    async countForWallet(walletId) {
      const r = one(db, 'SELECT COUNT(*) AS n FROM transactions WHERE wallet_id = ? OR to_wallet_id = ?', walletId, walletId);
      return (r?.n as number) ?? 0;
    },
  };

  const budgets: BudgetRepository = {
    async upsert(b) {
      run(db,
        `INSERT INTO budgets (id,space_id,category_id,amount,rollover,start_month,end_month) VALUES (?,?,?,?,?,?,?)
         ON CONFLICT(space_id, category_id) DO UPDATE SET amount = excluded.amount, rollover = excluded.rollover,
           start_month = excluded.start_month, end_month = excluded.end_month`,
        b.id, b.spaceId, b.categoryId, b.amount, b.rollover, b.startMonth, b.endMonth);
      return toBudget(one(db, 'SELECT * FROM budgets WHERE space_id = ? AND category_id = ?', b.spaceId, b.categoryId)!);
    },
    async findById(id) {
      const r = one(db, 'SELECT * FROM budgets WHERE id = ?', id);
      return r && toBudget(r);
    },
    async listBySpace(spaceId) {
      return all(db, 'SELECT * FROM budgets WHERE space_id = ?', spaceId).map(toBudget);
    },
    async delete(id) {
      run(db, 'DELETE FROM budgets WHERE id = ?', id);
    },
  };

  const goals: GoalRepository = {
    async create(g) {
      run(db, 'INSERT INTO goals (id,space_id,name,icon,target_amount,saved_amount,target_date,created_at) VALUES (?,?,?,?,?,?,?,?)',
        g.id, g.spaceId, g.name, g.icon, g.targetAmount, g.savedAmount, g.targetDate, g.createdAt);
    },
    async findById(id) {
      const r = one(db, 'SELECT * FROM goals WHERE id = ?', id);
      return r && toGoal(r);
    },
    async listBySpace(spaceId) {
      return all(db, 'SELECT * FROM goals WHERE space_id = ? ORDER BY created_at, rowid', spaceId).map(toGoal);
    },
    async update(g) {
      run(db, 'UPDATE goals SET name=?, icon=?, target_amount=?, saved_amount=?, target_date=? WHERE id=?',
        g.name, g.icon, g.targetAmount, g.savedAmount, g.targetDate, g.id);
    },
    async delete(id) {
      run(db, 'DELETE FROM goals WHERE id = ?', id);
    },
  };

  const addTrade = (t: HoldingTrade) =>
    run(db, 'INSERT INTO holding_trades (id,holding_id,side,quantity,price,date,created_by) VALUES (?,?,?,?,?,?,?)',
      t.id, t.holdingId, t.side, t.quantity, t.price, t.date, t.createdBy);

  const holdings: HoldingRepository = {
    async create(h, first) {
      inTransaction(db, () => {
        run(db,
          `INSERT INTO holdings (id,space_id,kind,symbol,name,quantity,avg_cost,manual_price,manual_price_at,created_at)
           VALUES (?,?,?,?,?,?,?,?,?,?)`,
          h.id, h.spaceId, h.kind, h.symbol, h.name, h.quantity, h.avgCost, h.manualPrice, h.manualPriceAt, h.createdAt);
        addTrade(first);
      });
    },
    async findById(id) {
      const r = one(db, 'SELECT * FROM holdings WHERE id = ?', id);
      return r && toHolding(r);
    },
    async findBySymbol(spaceId, kind, symbol) {
      const r = one(db, 'SELECT * FROM holdings WHERE space_id = ? AND kind = ? AND symbol = ?', spaceId, kind, symbol);
      return r && toHolding(r);
    },
    async listBySpace(spaceId) {
      return all(db, 'SELECT * FROM holdings WHERE space_id = ? ORDER BY created_at, rowid', spaceId).map(toHolding);
    },
    async update(h) {
      run(db, 'UPDATE holdings SET name=?, quantity=?, avg_cost=?, manual_price=?, manual_price_at=? WHERE id=?',
        h.name, h.quantity, h.avgCost, h.manualPrice, h.manualPriceAt, h.id);
    },
    async delete(id) {
      run(db, 'DELETE FROM holdings WHERE id = ?', id);
    },
    async addTrade(t) {
      addTrade(t);
    },
    async listTrades(holdingId) {
      return all(db, 'SELECT * FROM holding_trades WHERE holding_id = ? ORDER BY date DESC, rowid DESC', holdingId).map(toTrade);
    },
  };

  const debts: DebtRepository = {
    async create(x) {
      run(db, 'INSERT INTO debts (id,space_id,kind,person,amount,paid_amount,due_date,remind_days_before,note,created_by,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
        x.id, x.spaceId, x.kind, x.person, x.amount, x.paidAmount, x.dueDate, x.remindDaysBefore, x.note, x.createdBy, x.createdAt);
    },
    async findById(id) {
      const r = one(db, 'SELECT * FROM debts WHERE id = ?', id);
      return r && toDebt(r);
    },
    async listBySpace(spaceId) {
      return all(db, 'SELECT * FROM debts WHERE space_id = ? ORDER BY created_at DESC, rowid DESC', spaceId).map(toDebt);
    },
    async update(x) {
      run(db, 'UPDATE debts SET person = ?, amount = ?, paid_amount = ?, due_date = ?, remind_days_before = ?, note = ? WHERE id = ?',
        x.person, x.amount, x.paidAmount, x.dueDate, x.remindDaysBefore, x.note, x.id);
    },
    async delete(id) {
      run(db, 'DELETE FROM debts WHERE id = ?', id);
    },
  };

  const toReminder = (r: Row): Reminder => ({
    id: r.id as string, spaceId: r.space_id as string, kind: r.kind as Reminder['kind'], title: r.title as string,
    amount: (r.amount as number | null) ?? null, dueDate: r.due_date as string, repeat: r.repeat as Reminder['repeat'],
    remindDaysBefore: r.remind_days_before as number, doneAt: (r.done_at as string | null) ?? null,
    createdBy: r.created_by as string, createdAt: r.created_at as string,
  });
  const reminders: ReminderRepository = {
    async create(x) {
      run(db, 'INSERT INTO reminders (id,space_id,kind,title,amount,due_date,repeat,remind_days_before,done_at,created_by,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
        x.id, x.spaceId, x.kind, x.title, x.amount, x.dueDate, x.repeat, x.remindDaysBefore, x.doneAt, x.createdBy, x.createdAt);
    },
    async findById(id) {
      const r = one(db, 'SELECT * FROM reminders WHERE id = ?', id);
      return r && toReminder(r);
    },
    async listOpen(spaceId) {
      return all(db, 'SELECT * FROM reminders WHERE space_id = ? AND done_at IS NULL ORDER BY due_date, rowid', spaceId).map(toReminder);
    },
    async update(x) {
      run(db, 'UPDATE reminders SET due_date = ?, done_at = ? WHERE id = ?', x.dueDate, x.doneAt, x.id);
    },
    async delete(id) {
      run(db, 'DELETE FROM reminders WHERE id = ?', id);
    },
  };

  const toLink = (r: Row): TelegramLink => ({ chatId: r.chat_id as string, userId: r.user_id as string, spaceId: r.space_id as string, linkedAt: r.linked_at as string });
  const telegramLinks: TelegramLinkRepository = {
    async saveCode(code, userId, spaceId, expiresAt) {
      run(db, 'DELETE FROM telegram_codes WHERE user_id = ? OR expires_at < ?', userId, new Date().toISOString());
      run(db, 'INSERT INTO telegram_codes (code,user_id,space_id,expires_at) VALUES (?,?,?,?)', code, userId, spaceId, expiresAt);
    },
    async takeCode(code, now) {
      const r = one(db, 'SELECT * FROM telegram_codes WHERE code = ?', code);
      if (!r) return null;
      run(db, 'DELETE FROM telegram_codes WHERE code = ?', code);
      return (r.expires_at as string) > now ? { userId: r.user_id as string, spaceId: r.space_id as string } : null;
    },
    async link(l) {
      run(db, 'DELETE FROM telegram_links WHERE user_id = ? OR chat_id = ?', l.userId, l.chatId);
      run(db, 'INSERT INTO telegram_links (chat_id,user_id,space_id,linked_at) VALUES (?,?,?,?)', l.chatId, l.userId, l.spaceId, l.linkedAt);
    },
    async findByChat(chatId) {
      const r = one(db, 'SELECT * FROM telegram_links WHERE chat_id = ?', chatId);
      return r && toLink(r);
    },
    async findByUser(userId) {
      const r = one(db, 'SELECT * FROM telegram_links WHERE user_id = ?', userId);
      return r && toLink(r);
    },
    async unlink(userId) {
      run(db, 'DELETE FROM telegram_links WHERE user_id = ?', userId);
    },
  };

  const captures: CaptureRepository = {
    async insertIfNew(c) {
      const r = db.prepare(
        `INSERT OR IGNORE INTO captures (id,space_id,user_id,source,external_id,type,amount,merchant,note,category_id,occurred_at,reference,status,duplicate_of,transaction_id,created_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      ).run(c.id, c.spaceId, c.userId, c.source, c.externalId, c.type, c.amount, c.merchant, c.note, c.categoryId,
        c.occurredAt, c.reference, c.status, c.duplicateOf, c.transactionId, c.createdAt);
      return Number(r.changes) > 0;
    },
    async findById(id) {
      const r = one(db, 'SELECT * FROM captures WHERE id = ?', id);
      return r && toCapture(r);
    },
    async listBySpace(spaceId, status, limit) {
      return all(db, 'SELECT * FROM captures WHERE space_id = ? AND status = ? ORDER BY occurred_at DESC LIMIT ?', spaceId, status, limit).map(toCapture);
    },
    async listSince(spaceId, sinceIso) {
      return all(db, "SELECT * FROM captures WHERE space_id = ? AND status != 'dismissed' AND occurred_at >= ?", spaceId, sinceIso).map(toCapture);
    },
    async countByStatus(spaceId, status) {
      return (one(db, 'SELECT COUNT(*) AS n FROM captures WHERE space_id = ? AND status = ?', spaceId, status)!.n as number);
    },
    async update(c) {
      run(db, 'UPDATE captures SET status = ?, duplicate_of = ?, transaction_id = ?, category_id = ? WHERE id = ?',
        c.status, c.duplicateOf, c.transactionId, c.categoryId, c.id);
    },
  };

  const gmailConnections: GmailConnectionRepository = {
    async upsert(c) {
      run(db, `INSERT INTO gmail_connections (user_id,space_id,email,refresh_token_enc,connected_at,last_sync_at) VALUES (?,?,?,?,?,?)
        ON CONFLICT(user_id) DO UPDATE SET space_id=excluded.space_id, email=excluded.email, refresh_token_enc=excluded.refresh_token_enc,
        connected_at=excluded.connected_at, last_sync_at=excluded.last_sync_at`,
      c.userId, c.spaceId, c.email, c.refreshTokenEnc, c.connectedAt, c.lastSyncAt);
    },
    async findByUser(userId) {
      const r = one(db, 'SELECT * FROM gmail_connections WHERE user_id = ?', userId);
      return r && toGmail(r);
    },
    async listAll() {
      return all(db, 'SELECT * FROM gmail_connections').map(toGmail);
    },
    async delete(userId) {
      run(db, 'DELETE FROM gmail_connections WHERE user_id = ?', userId);
    },
  };

  return { users, spaces, wallets, categories, transactions, budgets, goals, holdings, debts, reminders, telegramLinks, captures, gmailConnections };
}
