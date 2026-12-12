import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  CartItem,
  Category,
  CommunityPost,
  Coupon,
  CurrencyCode,
  Game,
  Order,
  PaymentRecord,
  PromoBanner,
  Review,
  SupportTicket,
  UserPublic,
} from '../src/types/store.ts';
import {
  SEED_BANNERS,
  SEED_CATEGORIES,
  SEED_COUPONS,
  SEED_GAMES,
} from './seedData.ts';

export interface StoredUser extends UserPublic {
  passwordHash: string;
  passwordSalt: string;
  wishlist: string[];
  cart: CartItem[];
  library: {
    gameId: string;
    platform: string;
    licenseKey: string;
    purchasedAt: string;
    orderId: string;
  }[];
}

export interface StoreDatabase {
  games: Game[];
  categories: Category[];
  banners: PromoBanner[];
  coupons: Coupon[];
  users: StoredUser[];
  orders: Order[];
  payments: PaymentRecord[];
  reviews: Review[];
  communityPosts: CommunityPost[];
  supportTickets: SupportTicket[];
  adminBootstrapHash: string | null;
  adminBootstrapSalt: string | null;
  seedVersion?: number;
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const DB_FILE = path.resolve(DATA_DIR, 'gamevault-db.json');
export const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');

// Runtime fallback secret for HMAC session signing when SESSION_SECRET is unset
const EPHEMERAL_SESSION_SECRET = crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
  return process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : EPHEMERAL_SESSION_SECRET;
}

export const CURRENCY_RATES_FROM_NGN: Record<CurrencyCode, number> = {
  NGN: 1,
  USD: 1 / 1600,
  GBP: 1 / 2020,
  EUR: 1 / 1720,
};

export function convertFromNgn(amountNgn: number, currency: CurrencyCode): number {
  const rate = CURRENCY_RATES_FROM_NGN[currency] ?? 1;
  const converted = amountNgn * rate;
  if (currency === 'NGN') {
    return Math.round(converted);
  }
  return Math.round(converted * 100) / 100;
}

export function hashSecret(secret: string, existingSalt?: string): { hash: string; salt: string } {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(secret, salt, 64).toString('hex');
  return { hash, salt };
}

export function verifySecret(secret: string, storedHash: string, storedSalt: string): boolean {
  const derived = crypto.scryptSync(secret, storedSalt, 64);
  const target = Buffer.from(storedHash, 'hex');
  if (derived.length !== target.length) return false;
  return crypto.timingSafeEqual(derived, target);
}

export function signAuthToken(userId: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      uid: userId,
      exp: Date.now() + 1000 * 60 * 60 * 24 * 7,
    }),
    'utf8'
  ).toString('base64url');
  const signature = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payload)
    .digest('base64url');
  return `${payload}.${signature}`;
}

export function verifyAuthToken(token: string): string | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, signature] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payload)
    .digest('base64url');
  const sigBuf = Buffer.from(signature);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!parsed || typeof parsed.uid !== 'string' || typeof parsed.exp !== 'number') {
      return null;
    }
    if (Date.now() > parsed.exp) return null;
    return parsed.uid;
  } catch {
    return null;
  }
}

export function sanitizePublicUser(user: StoredUser): UserPublic {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    preferredCurrency: user.preferredCurrency,
    avatarColor: user.avatarColor,
    bio: user.bio,
    createdAt: user.createdAt,
  };
}

function createInitialDb(): StoreDatabase {
  return {
    games: structuredClone(SEED_GAMES),
    categories: structuredClone(SEED_CATEGORIES),
    banners: structuredClone(SEED_BANNERS),
    coupons: structuredClone(SEED_COUPONS),
    users: [],
    orders: [],
    payments: [],
    reviews: [],
    communityPosts: [],
    supportTickets: [],
    adminBootstrapHash: null,
    adminBootstrapSalt: null,
    seedVersion: 2,
  };
}

function ensureDirectories(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
}

export function loadDb(): StoreDatabase {
  ensureDirectories();
  if (!fs.existsSync(DB_FILE)) {
    const initial = createInitialDb();
    saveDb(initial);
    return initial;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoreDatabase>;
    const initial = createInitialDb();
    const loadedBanners =
      Array.isArray(parsed.banners) && parsed.banners.length > 0 ? parsed.banners : initial.banners;
    const migratedBanners = loadedBanners.map((b) =>
      b.id === 'banner-eclipse' &&
      b.imageUrl === '/src/assets/images/hero_eclipse_vanguard_1797071758237.jpg'
        ? initial.banners[0]
        : b
    );
    let loadedGames =
      Array.isArray(parsed.games) && parsed.games.length > 0 ? parsed.games : initial.games;
    const currentSeedVersion = typeof parsed.seedVersion === 'number' ? parsed.seedVersion : 1;
    let needsSave = false;

    if (currentSeedVersion < 2) {
      const additions = initial.games.filter(
        (seedGame) =>
          (seedGame.id === 'game-onimusha-way-of-the-sword' ||
            seedGame.id === 'game-beast-of-reincarnation') &&
          !loadedGames.some((g) => g.id === seedGame.id)
      );
      if (additions.length > 0) {
        loadedGames = [...additions, ...loadedGames];
      }
      needsSave = true;
    }

    const migratedDb: StoreDatabase = {
      games: loadedGames,
      categories: Array.isArray(parsed.categories) && parsed.categories.length > 0 ? parsed.categories : initial.categories,
      banners: migratedBanners,
      coupons: Array.isArray(parsed.coupons) && parsed.coupons.length > 0 ? parsed.coupons : initial.coupons,
      users: Array.isArray(parsed.users) ? parsed.users : [],
      orders: Array.isArray(parsed.orders) ? parsed.orders : [],
      payments: Array.isArray(parsed.payments) ? parsed.payments : [],
      reviews: Array.isArray(parsed.reviews) ? parsed.reviews : [],
      communityPosts: Array.isArray(parsed.communityPosts) ? parsed.communityPosts : [],
      supportTickets: Array.isArray(parsed.supportTickets) ? parsed.supportTickets : [],
      adminBootstrapHash: typeof parsed.adminBootstrapHash === 'string' ? parsed.adminBootstrapHash : null,
      adminBootstrapSalt: typeof parsed.adminBootstrapSalt === 'string' ? parsed.adminBootstrapSalt : null,
      seedVersion: 2,
    };
    if (needsSave) {
      saveDb(migratedDb);
    }
    return migratedDb;
  } catch {
    const initial = createInitialDb();
    saveDb(initial);
    return initial;
  }
}

export function saveDb(db: StoreDatabase): void {
  ensureDirectories();
  const tempFile = path.resolve(DATA_DIR, `gamevault-db.${crypto.randomUUID()}.tmp`);
  if (!tempFile.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid database path');
  }
  fs.writeFileSync(tempFile, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tempFile, DB_FILE);
}

export function recalculateGameMetrics(db: StoreDatabase, gameId: string): void {
  const game = db.games.find((g) => g.id === gameId);
  if (!game) return;
  const gameReviews = db.reviews.filter((r) => r.gameId === gameId);
  game.reviewCount = gameReviews.length;
  game.ratingAvg =
    gameReviews.length > 0
      ? Math.round((gameReviews.reduce((acc, r) => acc + r.rating, 0) / gameReviews.length) * 10) / 10
      : 0;

  let sales = 0;
  for (const order of db.orders) {
    if (order.paymentStatus === 'paid') {
      for (const item of order.items) {
        if (item.gameId === gameId) {
          sales += item.quantity;
        }
      }
    }
  }
  game.salesCount = sales;
}

export function computeFinalPriceNgn(game: Game): number {
  const pct = Math.max(0, Math.min(95, game.discountPercent || 0));
  return Math.max(0, Math.round(game.priceNgn * (1 - pct / 100)));
}

export function generateLicenseKey(gameSlug: string): string {
  const prefix = gameSlug
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(0, 4)
    .toUpperCase()
    .padEnd(4, 'X');
  const seg1 = crypto.randomBytes(2).toString('hex').toUpperCase();
  const seg2 = crypto.randomBytes(2).toString('hex').toUpperCase();
  const seg3 = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `GV-${prefix}-${seg1}-${seg2}-${seg3}`;
}
