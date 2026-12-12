import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import type {
  CartItem,
  CurrencyCode,
  Game,
  Order,
  OrderItem,
  PaymentProvider,
  Platform,
} from './src/types/store.ts';
import {
  computeFinalPriceNgn,
  convertFromNgn,
  generateLicenseKey,
  hashSecret,
  loadDb,
  recalculateGameMetrics,
  sanitizePublicUser,
  saveDb,
  signAuthToken,
  UPLOADS_DIR,
  verifyAuthToken,
  verifySecret,
  type StoredUser,
  type StoreDatabase,
} from './server/storeDb.ts';

const PORT = 3000;
const SUPPORTED_CURRENCIES: CurrencyCode[] = ['NGN', 'USD', 'GBP', 'EUR'];
const SUPPORTED_PLATFORMS: Platform[] = ['PC', 'PlayStation', 'Xbox', 'Nintendo Switch'];

interface AuthedRequest extends Request {
  authUser?: StoredUser;
}

function getAppUrl(req: Request): string {
  if (process.env.APP_URL && process.env.APP_URL.startsWith('http')) {
    return process.env.APP_URL.replace(/\/$/, '');
  }
  const proto = req.headers['x-forwarded-proto'] || req.protocol || 'http';
  const host = req.headers['x-forwarded-host'] || req.headers.host || `localhost:${PORT}`;
  return `${proto}://${host}`;
}

function isSafeHttpUrl(url: string): boolean {
  if (!url) return true;
  if (url.startsWith('/')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

async function sendPurchaseReceiptEmail(order: Order): Promise<'sent' | 'provider_unconfigured' | 'failed'> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    return 'provider_unconfigured';
  }
  const fromEmail = process.env.EMAIL_FROM || 'DOMAIN GAMES <onboarding@resend.dev>';
  const itemsHtml = order.items
    .map(
      (item) =>
        `<li><strong>${item.title}</strong> (${item.platform}) — Key: <code>${item.licenseKey || 'Digital Access'}</code></li>`
    )
    .join('');

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [order.userEmail],
        subject: `DOMAIN GAMES Order Confirmed (${order.reference})`,
        html: `
          <h2>Order Confirmed — ${order.reference}</h2>
          <p>Hi ${order.userName}, your payment has been verified and your games are now available in your Digital Library.</p>
          <ul>${itemsHtml}</ul>
          <p><strong>Total Paid:</strong> ${order.currency} ${order.convertedTotal.toLocaleString()}</p>
        `,
      }),
    });
    return response.ok ? 'sent' : 'failed';
  } catch {
    return 'failed';
  }
}

async function finalizePaidOrder(
  db: StoreDatabase,
  order: Order,
  gatewayTransactionId: string,
  gatewaySummary: string
): Promise<Order> {
  if (order.paymentStatus === 'paid') {
    return order;
  }

  const user = db.users.find((u) => u.id === order.userId);
  const now = new Date().toISOString();

  for (const item of order.items) {
    const game = db.games.find((g) => g.id === item.gameId);
    const licenseKey = generateLicenseKey(game?.slug || item.gameId);
    item.licenseKey = licenseKey;

    if (game) {
      game.stockCount = Math.max(0, game.stockCount - item.quantity);
      if (game.stockCount === 0) {
        game.isAvailable = false;
      }
      game.updatedAt = now;
    }

    if (user) {
      const alreadyOwned = user.library.some(
        (lib) => lib.gameId === item.gameId && lib.platform === item.platform
      );
      if (!alreadyOwned) {
        user.library.push({
          gameId: item.gameId,
          platform: item.platform,
          licenseKey,
          purchasedAt: now,
          orderId: order.id,
        });
      }
    }
  }

  if (user) {
    const purchasedIds = new Set(order.items.map((i) => `${i.gameId}:${i.platform}`));
    user.cart = user.cart.filter((c) => !purchasedIds.has(`${c.gameId}:${c.platform}`));
  }

  order.paymentStatus = 'paid';
  order.orderStatus = 'completed';
  order.gatewayTransactionId = gatewayTransactionId;
  order.gatewayMessage = gatewaySummary;
  order.paidAt = now;
  order.emailNotificationStatus = await sendPurchaseReceiptEmail(order);

  const paymentRec = db.payments.find((p) => p.orderId === order.id);
  if (paymentRec) {
    paymentRec.status = 'verified';
    paymentRec.gatewayResponseSummary = gatewaySummary;
    paymentRec.verifiedAt = now;
  }

  for (const item of order.items) {
    recalculateGameMetrics(db, item.gameId);
  }

  saveDb(db);
  return order;
}

function buildUserAccountBundle(db: StoreDatabase, user: StoredUser) {
  const orders = db.orders
    .filter((o) => o.userId === user.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return {
    user: sanitizePublicUser(user),
    cart: user.cart,
    wishlist: user.wishlist,
    library: user.library,
    orders,
  };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '6mb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
  app.use('/uploads', express.static(UPLOADS_DIR));

  function attachOptionalAuth(req: AuthedRequest, _res: Response, next: NextFunction) {
    const header = req.headers.authorization;
    if (header && header.startsWith('Bearer ')) {
      const token = header.slice(7).trim();
      const uid = verifyAuthToken(token);
      if (uid) {
        const db = loadDb();
        req.authUser = db.users.find((u) => u.id === uid);
      }
    }
    next();
  }

  function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    const uid = verifyAuthToken(header.slice(7).trim());
    if (!uid) {
      res.status(401).json({ error: 'Invalid or expired session token' });
      return;
    }
    const db = loadDb();
    const user = db.users.find((u) => u.id === uid);
    if (!user) {
      res.status(401).json({ error: 'Account not found' });
      return;
    }
    req.authUser = user;
    next();
  }

  function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
    requireAuth(req, res, () => {
      if (req.authUser?.role !== 'admin') {
        res.status(403).json({ error: 'Administrator permission required' });
        return;
      }
      next();
    });
  }

  // --- Public Storefront API ---
  app.get('/api/store/bootstrap', (_req, res) => {
    const db = loadDb();
    const hasAdmin = db.users.some((u) => u.role === 'admin');
    res.json({
      games: db.games,
      categories: db.categories,
      banners: db.banners.filter((b) => b.active),
      coupons: db.coupons
        .filter((c) => c.active)
        .map(({ code, discountPercent, description, minOrderNgn }) => ({
          code,
          discountPercent,
          description,
          minOrderNgn,
        })),
      paymentConfig: {
        paystackConfigured: Boolean(process.env.PAYSTACK_SECRET_KEY),
        flutterwaveConfigured: Boolean(process.env.FLUTTERWAVE_SECRET_KEY),
        emailConfigured: Boolean(process.env.RESEND_API_KEY),
      },
      adminSetupStatus: {
        hasAdmin,
        usesEnvPasscode: Boolean(process.env.ADMIN_PASSCODE),
      },
    });
  });

  app.get('/api/games/:id', (req, res) => {
    const db = loadDb();
    const game = db.games.find((g) => g.id === req.params.id || g.slug === req.params.id);
    if (!game) {
      res.status(404).json({ error: 'Game not found' });
      return;
    }
    const reviews = db.reviews
      .filter((r) => r.gameId === game.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.json({ game, reviews });
  });

  app.get('/api/community', (_req, res) => {
    const db = loadDb();
    const posts = [...db.communityPosts].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.json({ posts });
  });

  app.post('/api/support', (req, res) => {
    const { name, email, subject, orderReference, message } = req.body ?? {};
    if (
      typeof name !== 'string' ||
      typeof email !== 'string' ||
      typeof subject !== 'string' ||
      typeof message !== 'string' ||
      name.trim().length < 2 ||
      !email.includes('@') ||
      subject.trim().length < 3 ||
      message.trim().length < 10
    ) {
      res.status(400).json({ error: 'Please complete all required support fields.' });
      return;
    }

    const db = loadDb();
    const ticket = {
      id: `TKT-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      name: name.trim().slice(0, 80),
      email: email.trim().toLowerCase().slice(0, 120),
      subject: subject.trim().slice(0, 140),
      orderReference: typeof orderReference === 'string' ? orderReference.trim().slice(0, 60) : '',
      message: message.trim().slice(0, 2000),
      status: 'open' as const,
      createdAt: new Date().toISOString(),
    };
    db.supportTickets.unshift(ticket);
    saveDb(db);
    res.status(201).json({ ticket });
  });

  // --- Authentication ---
  app.post('/api/auth/register', (req, res) => {
    const { name, email, password, preferredCurrency } = req.body ?? {};
    if (
      typeof name !== 'string' ||
      typeof email !== 'string' ||
      typeof password !== 'string' ||
      name.trim().length < 2 ||
      !email.includes('@') ||
      password.length < 8
    ) {
      res.status(400).json({ error: 'Valid name, email, and password (min 8 chars) are required.' });
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    const db = loadDb();
    if (db.users.some((u) => u.email === normalizedEmail)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const { hash, salt } = hashSecret(password);
    const currency: CurrencyCode = SUPPORTED_CURRENCIES.includes(preferredCurrency)
      ? preferredCurrency
      : 'NGN';
    const colors = ['#6366F1', '#7C3AED', '#2563EB', '#0EA5E9', '#8B5CF6'];
    const newUser: StoredUser = {
      id: `usr_${crypto.randomUUID()}`,
      name: name.trim().slice(0, 80),
      email: normalizedEmail,
      role: 'customer',
      preferredCurrency: currency,
      avatarColor: colors[db.users.length % colors.length],
      bio: '',
      createdAt: new Date().toISOString(),
      passwordHash: hash,
      passwordSalt: salt,
      wishlist: [],
      cart: [],
      library: [],
    };

    db.users.push(newUser);
    saveDb(db);
    const token = signAuthToken(newUser.id);
    res.status(201).json({ token, ...buildUserAccountBundle(db, newUser) });
  });

  app.post('/api/auth/login', (req, res) => {
    const { email, password } = req.body ?? {};
    if (typeof email !== 'string' || typeof password !== 'string') {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }
    const normalizedEmail = email.trim().toLowerCase();
    const db = loadDb();
    const user = db.users.find((u) => u.email === normalizedEmail);
    if (!user || !verifySecret(password, user.passwordHash, user.passwordSalt)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const token = signAuthToken(user.id);
    res.json({ token, ...buildUserAccountBundle(db, user) });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    const db = loadDb();
    const user = db.users.find((u) => u.id === req.authUser!.id)!;
    res.json(buildUserAccountBundle(db, user));
  });

  app.patch('/api/auth/profile', requireAuth, (req: AuthedRequest, res) => {
    const { name, preferredCurrency, bio } = req.body ?? {};
    const db = loadDb();
    const user = db.users.find((u) => u.id === req.authUser!.id)!;
    if (typeof name === 'string' && name.trim().length >= 2) {
      user.name = name.trim().slice(0, 80);
    }
    if (SUPPORTED_CURRENCIES.includes(preferredCurrency)) {
      user.preferredCurrency = preferredCurrency;
    }
    if (typeof bio === 'string') {
      user.bio = bio.trim().slice(0, 300);
    }
    saveDb(db);
    res.json(buildUserAccountBundle(db, user));
  });

  // --- Cart & Wishlist ---
  app.put('/api/cart', requireAuth, (req: AuthedRequest, res) => {
    const { items } = req.body ?? {};
    if (!Array.isArray(items)) {
      res.status(400).json({ error: 'Invalid cart payload' });
      return;
    }

    const db = loadDb();
    const user = db.users.find((u) => u.id === req.authUser!.id)!;
    const validItems: CartItem[] = [];

    for (const raw of items.slice(0, 25)) {
      if (!raw || typeof raw.gameId !== 'string') continue;
      const game = db.games.find((g) => g.id === raw.gameId);
      if (!game || !game.isAvailable || game.stockCount <= 0) continue;
      const platform = SUPPORTED_PLATFORMS.includes(raw.platform) ? raw.platform : game.platforms[0];
      const quantity = 1; // Digital game license per platform
      if (!validItems.some((v) => v.gameId === game.id && v.platform === platform)) {
        validItems.push({ gameId: game.id, platform, quantity });
      }
    }

    user.cart = validItems;
    saveDb(db);
    res.json({ cart: user.cart });
  });

  app.post('/api/wishlist/toggle', requireAuth, (req: AuthedRequest, res) => {
    const { gameId } = req.body ?? {};
    if (typeof gameId !== 'string') {
      res.status(400).json({ error: 'gameId is required' });
      return;
    }
    const db = loadDb();
    const gameExists = db.games.some((g) => g.id === gameId);
    if (!gameExists) {
      res.status(404).json({ error: 'Game not found' });
      return;
    }
    const user = db.users.find((u) => u.id === req.authUser!.id)!;
    if (user.wishlist.includes(gameId)) {
      user.wishlist = user.wishlist.filter((id) => id !== gameId);
    } else {
      user.wishlist.push(gameId);
    }
    saveDb(db);
    res.json({ wishlist: user.wishlist });
  });

  // --- Reviews & Community ---
  app.post('/api/games/:id/reviews', requireAuth, (req: AuthedRequest, res) => {
    const { rating, title, comment } = req.body ?? {};
    const numRating = Number(rating);
    if (
      !Number.isInteger(numRating) ||
      numRating < 1 ||
      numRating > 5 ||
      typeof title !== 'string' ||
      typeof comment !== 'string' ||
      title.trim().length < 2 ||
      comment.trim().length < 5
    ) {
      res.status(400).json({ error: 'Please provide a 1-5 rating, title, and review comment.' });
      return;
    }

    const db = loadDb();
    const game = db.games.find((g) => g.id === req.params.id);
    if (!game) {
      res.status(404).json({ error: 'Game not found' });
      return;
    }

    const user = db.users.find((u) => u.id === req.authUser!.id)!;
    const verifiedOwner = user.library.some((lib) => lib.gameId === game.id);
    const existing = db.reviews.find((r) => r.gameId === game.id && r.userId === user.id);

    if (existing) {
      existing.rating = numRating;
      existing.title = title.trim().slice(0, 100);
      existing.comment = comment.trim().slice(0, 1000);
      existing.verifiedOwner = verifiedOwner;
      existing.createdAt = new Date().toISOString();
    } else {
      db.reviews.unshift({
        id: `rev_${crypto.randomUUID()}`,
        gameId: game.id,
        userId: user.id,
        userName: user.name,
        rating: numRating,
        title: title.trim().slice(0, 100),
        comment: comment.trim().slice(0, 1000),
        verifiedOwner,
        createdAt: new Date().toISOString(),
      });
    }

    recalculateGameMetrics(db, game.id);
    saveDb(db);

    const reviews = db.reviews
      .filter((r) => r.gameId === game.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.status(201).json({ game, reviews });
  });

  app.post('/api/community', requireAuth, (req: AuthedRequest, res) => {
    const { gameId, title, body } = req.body ?? {};
    if (
      typeof title !== 'string' ||
      typeof body !== 'string' ||
      title.trim().length < 3 ||
      body.trim().length < 8
    ) {
      res.status(400).json({ error: 'Post title and message are required.' });
      return;
    }
    const db = loadDb();
    const game = typeof gameId === 'string' ? db.games.find((g) => g.id === gameId) : undefined;
    const post = {
      id: `post_${crypto.randomUUID()}`,
      userId: req.authUser!.id,
      userName: req.authUser!.name,
      gameId: game?.id ?? null,
      gameTitle: game?.title ?? null,
      title: title.trim().slice(0, 120),
      body: body.trim().slice(0, 1500),
      createdAt: new Date().toISOString(),
    };
    db.communityPosts.unshift(post);
    saveDb(db);
    res.status(201).json({ post });
  });

  // --- Coupons, Checkout & Server-Side Payment Verification ---
  app.post('/api/orders/validate-coupon', (req, res) => {
    const { code, subtotalNgn } = req.body ?? {};
    if (typeof code !== 'string') {
      res.status(400).json({ error: 'Coupon code is required.' });
      return;
    }
    const db = loadDb();
    const normalized = code.trim().toUpperCase();
    const coupon = db.coupons.find((c) => c.code === normalized && c.active);
    if (!coupon) {
      res.status(404).json({ error: 'Coupon code is invalid or inactive.' });
      return;
    }
    const sub = Number(subtotalNgn) || 0;
    if (sub < coupon.minOrderNgn) {
      res.status(400).json({
        error: `Minimum order of ₦${coupon.minOrderNgn.toLocaleString()} required for ${coupon.code}.`,
      });
      return;
    }
    res.json({ coupon });
  });

  app.post('/api/orders/checkout', requireAuth, async (req: AuthedRequest, res) => {
    const { items, couponCode, currency, provider } = req.body ?? {};
    if (!Array.isArray(items) || items.length === 0) {
      res.status(400).json({ error: 'Your shopping cart is empty.' });
      return;
    }

    const selectedCurrency: CurrencyCode = SUPPORTED_CURRENCIES.includes(currency) ? currency : 'NGN';
    const validProviders: PaymentProvider[] = [
      'paystack',
      'flutterwave',
      'card_paystack',
      'card_flutterwave',
      'free_claim',
    ];
    const selectedProvider: PaymentProvider = validProviders.includes(provider) ? provider : 'paystack';

    const db = loadDb();
    const user = db.users.find((u) => u.id === req.authUser!.id)!;

    const orderItems: OrderItem[] = [];
    let subtotalNgn = 0;

    for (const reqItem of items) {
      if (!reqItem || typeof reqItem.gameId !== 'string') {
        res.status(400).json({ error: 'Invalid cart item.' });
        return;
      }
      const game = db.games.find((g) => g.id === reqItem.gameId);
      if (!game) {
        res.status(404).json({ error: 'One or more games could not be found.' });
        return;
      }
      if (!game.isAvailable || game.stockCount < 1) {
        res.status(409).json({ error: `${game.title} is currently out of stock.` });
        return;
      }
      const platform: Platform = SUPPORTED_PLATFORMS.includes(reqItem.platform)
        ? reqItem.platform
        : game.platforms[0];
      const finalUnitNgn = computeFinalPriceNgn(game);
      orderItems.push({
        gameId: game.id,
        title: game.title,
        platform,
        unitPriceNgn: game.priceNgn,
        discountPercent: game.discountPercent,
        finalPriceNgn: finalUnitNgn,
        quantity: 1,
      });
      subtotalNgn += finalUnitNgn;
    }

    let appliedCoupon: string | null = null;
    let couponDiscountNgn = 0;
    if (typeof couponCode === 'string' && couponCode.trim().length > 0) {
      const coupon = db.coupons.find(
        (c) => c.code === couponCode.trim().toUpperCase() && c.active
      );
      if (!coupon) {
        res.status(400).json({ error: 'Invalid or expired coupon code.' });
        return;
      }
      if (subtotalNgn < coupon.minOrderNgn) {
        res.status(400).json({
          error: `Coupon ${coupon.code} requires a subtotal of at least ₦${coupon.minOrderNgn.toLocaleString()}.`,
        });
        return;
      }
      appliedCoupon = coupon.code;
      couponDiscountNgn = Math.round((subtotalNgn * coupon.discountPercent) / 100);
    }

    const totalNgn = Math.max(0, subtotalNgn - couponDiscountNgn);
    const convertedTotal = convertFromNgn(totalNgn, selectedCurrency);
    const reference = `GV-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const now = new Date().toISOString();

    const order: Order = {
      id: `ord_${crypto.randomUUID()}`,
      reference,
      userId: user.id,
      userEmail: user.email,
      userName: user.name,
      items: orderItems,
      subtotalNgn,
      couponCode: appliedCoupon,
      couponDiscountNgn,
      totalNgn,
      currency: selectedCurrency,
      convertedTotal,
      provider: totalNgn === 0 ? 'free_claim' : selectedProvider,
      paymentStatus: 'pending',
      orderStatus: 'awaiting_payment',
      gatewayTransactionId: null,
      gatewayMessage: 'Awaiting payment gateway verification',
      emailNotificationStatus: 'not_sent',
      createdAt: now,
      paidAt: null,
    };

    db.orders.unshift(order);
    db.payments.unshift({
      id: `pay_${crypto.randomUUID()}`,
      orderId: order.id,
      reference: order.reference,
      userId: user.id,
      provider: order.provider,
      amountNgn: order.totalNgn,
      currency: order.currency,
      convertedAmount: order.convertedTotal,
      status: 'pending',
      gatewayResponseSummary: 'Initialized checkout session',
      createdAt: now,
      verifiedAt: null,
    });
    saveDb(db);

    // Free open-source / 100% discounted legitimate release requires no payment gateway
    if (totalNgn === 0) {
      const completed = await finalizePaidOrder(
        db,
        order,
        `FREE-${reference}`,
        'Zero-cost authorized digital release confirmed'
      );
      res.status(201).json({
        status: 'completed',
        gatewayReady: true,
        order: completed,
        account: buildUserAccountBundle(db, user),
      });
      return;
    }

    const appUrl = getAppUrl(req);

    // Real Paystack initialization
    if (selectedProvider === 'paystack' || selectedProvider === 'card_paystack') {
      const secretKey = process.env.PAYSTACK_SECRET_KEY;
      if (!secretKey) {
        res.status(503).json({
          error:
            'Paystack secret key (PAYSTACK_SECRET_KEY) is not configured on the server. Order saved as pending; configure Paystack credentials in Settings -> Secrets to complete live verification.',
          gatewayReady: false,
          order,
        });
        return;
      }

      try {
        const paystackCurrency = selectedCurrency === 'NGN' || selectedCurrency === 'USD' ? selectedCurrency : 'NGN';
        const paystackAmount =
          paystackCurrency === 'NGN'
            ? Math.round(totalNgn * 100)
            : Math.round(convertFromNgn(totalNgn, 'USD') * 100);

        const initResp = await fetch('https://api.paystack.co/transaction/initialize', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${secretKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            email: user.email,
            amount: paystackAmount,
            currency: paystackCurrency,
            reference: order.reference,
            callback_url: `${appUrl}/?verify_provider=paystack&reference=${encodeURIComponent(order.reference)}`,
            channels: selectedProvider === 'card_paystack' ? ['card'] : ['card', 'bank', 'ussd', 'bank_transfer'],
            metadata: {
              orderId: order.id,
              userId: user.id,
            },
          }),
        });
        const data = (await initResp.json()) as {
          status?: boolean;
          message?: string;
          data?: { authorization_url?: string; reference?: string };
        };
        if (!initResp.ok || !data.status || !data.data?.authorization_url) {
          res.status(502).json({
            error: data.message || 'Paystack failed to initialize transaction.',
            order,
          });
          return;
        }
        res.status(201).json({
          status: 'pending_gateway',
          gatewayReady: true,
          authorizationUrl: data.data.authorization_url,
          reference: order.reference,
          order,
        });
        return;
      } catch {
        res.status(502).json({
          error: 'Could not reach Paystack gateway. Order remains pending.',
          order,
        });
        return;
      }
    }

    // Real Flutterwave initialization
    const flwSecret = process.env.FLUTTERWAVE_SECRET_KEY;
    if (!flwSecret) {
      res.status(503).json({
        error:
          'Flutterwave secret key (FLUTTERWAVE_SECRET_KEY) is not configured on the server. Order saved as pending; configure Flutterwave credentials in Settings -> Secrets to complete live verification.',
        gatewayReady: false,
        order,
      });
      return;
    }

    try {
      const flwResp = await fetch('https://api.flutterwave.com/v3/payments', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${flwSecret}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          tx_ref: order.reference,
          amount: order.convertedTotal,
          currency: order.currency,
          redirect_url: `${appUrl}/?verify_provider=flutterwave&tx_ref=${encodeURIComponent(order.reference)}`,
          payment_options: selectedProvider === 'card_flutterwave' ? 'card' : 'card,banktransfer,ussd',
          customer: {
            email: user.email,
            name: user.name,
          },
          customizations: {
            title: 'DOMAIN GAMES',
            description: `Order ${order.reference}`,
          },
        }),
      });
      const flwData = (await flwResp.json()) as {
        status?: string;
        message?: string;
        data?: { link?: string };
      };
      if (!flwResp.ok || flwData.status !== 'success' || !flwData.data?.link) {
        res.status(502).json({
          error: flwData.message || 'Flutterwave failed to initialize payment.',
          order,
        });
        return;
      }
      res.status(201).json({
        status: 'pending_gateway',
        gatewayReady: true,
        authorizationUrl: flwData.data.link,
        reference: order.reference,
        order,
      });
    } catch {
      res.status(502).json({
        error: 'Could not reach Flutterwave gateway. Order remains pending.',
        order,
      });
    }
  });

  app.post('/api/payments/verify', requireAuth, async (req: AuthedRequest, res) => {
    const { reference, provider, transactionId } = req.body ?? {};
    if (typeof reference !== 'string' || !reference.trim()) {
      res.status(400).json({ error: 'Transaction reference is required.' });
      return;
    }

    const db = loadDb();
    const order = db.orders.find((o) => o.reference === reference.trim());
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (order.userId !== req.authUser!.id && req.authUser!.role !== 'admin') {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }

    const user = db.users.find((u) => u.id === order.userId)!;
    if (order.paymentStatus === 'paid') {
      res.json({ verified: true, order, account: buildUserAccountBundle(db, user) });
      return;
    }

    const effectiveProvider = provider || order.provider;

    if (effectiveProvider === 'paystack' || effectiveProvider === 'card_paystack') {
      const secretKey = process.env.PAYSTACK_SECRET_KEY;
      if (!secretKey) {
        res.status(503).json({
          verified: false,
          error: 'PAYSTACK_SECRET_KEY is not configured on the server; cannot verify payment.',
        });
        return;
      }
      try {
        const resp = await fetch(
          `https://api.paystack.co/transaction/verify/${encodeURIComponent(order.reference)}`,
          {
            headers: { Authorization: `Bearer ${secretKey}` },
          }
        );
        const body = (await resp.json()) as {
          status?: boolean;
          message?: string;
          data?: {
            id?: number;
            status?: string;
            amount?: number;
            currency?: string;
            reference?: string;
          };
        };

        if (!resp.ok || !body.status || !body.data || body.data.status !== 'success') {
          res.status(402).json({
            verified: false,
            error: body.data?.status
              ? `Paystack status is "${body.data.status}". Payment not confirmed.`
              : body.message || 'Paystack could not confirm payment.',
          });
          return;
        }

        const expectedSubunit =
          body.data.currency === 'USD'
            ? Math.round(convertFromNgn(order.totalNgn, 'USD') * 100)
            : Math.round(order.totalNgn * 100);

        if ((body.data.amount ?? 0) < expectedSubunit || body.data.reference !== order.reference) {
          res.status(400).json({
            verified: false,
            error: 'Verified Paystack amount or reference mismatch.',
          });
          return;
        }

        const completed = await finalizePaidOrder(
          db,
          order,
          String(body.data.id ?? order.reference),
          `Paystack verified (${body.data.currency} ${((body.data.amount ?? 0) / 100).toLocaleString()})`
        );
        res.json({ verified: true, order: completed, account: buildUserAccountBundle(db, user) });
        return;
      } catch {
        res.status(502).json({ verified: false, error: 'Paystack verification request failed.' });
        return;
      }
    }

    // Flutterwave verification
    const flwSecret = process.env.FLUTTERWAVE_SECRET_KEY;
    if (!flwSecret) {
      res.status(503).json({
        verified: false,
        error: 'FLUTTERWAVE_SECRET_KEY is not configured on the server; cannot verify payment.',
      });
      return;
    }

    try {
      const verifyUrl =
        typeof transactionId === 'string' && /^[0-9]+$/.test(transactionId.trim())
          ? `https://api.flutterwave.com/v3/transactions/${encodeURIComponent(transactionId.trim())}/verify`
          : `https://api.flutterwave.com/v3/transactions/verify_by_reference?tx_ref=${encodeURIComponent(order.reference)}`;

      const resp = await fetch(verifyUrl, {
        headers: { Authorization: `Bearer ${flwSecret}` },
      });
      const body = (await resp.json()) as {
        status?: string;
        message?: string;
        data?: {
          id?: number;
          status?: string;
          amount?: number;
          currency?: string;
          tx_ref?: string;
        };
      };

      if (!resp.ok || body.status !== 'success' || !body.data || body.data.status !== 'successful') {
        res.status(402).json({
          verified: false,
          error: body.data?.status
            ? `Flutterwave status is "${body.data.status}". Payment not confirmed.`
            : body.message || 'Flutterwave could not confirm payment.',
        });
        return;
      }

      if (
        body.data.tx_ref !== order.reference ||
        body.data.currency !== order.currency ||
        (body.data.amount ?? 0) < order.convertedTotal
      ) {
        res.status(400).json({
          verified: false,
          error: 'Verified Flutterwave amount, currency, or reference mismatch.',
        });
        return;
      }

      const completed = await finalizePaidOrder(
        db,
        order,
        String(body.data.id ?? order.reference),
        `Flutterwave verified (${body.data.currency} ${body.data.amount})`
      );
      res.json({ verified: true, order: completed, account: buildUserAccountBundle(db, user) });
    } catch {
      res.status(502).json({ verified: false, error: 'Flutterwave verification request failed.' });
    }
  });

  // Webhooks for asynchronous gateway confirmation
  app.post('/api/webhooks/paystack', async (req, res) => {
    const secretKey = process.env.PAYSTACK_SECRET_KEY;
    if (!secretKey) {
      res.status(503).send('Not configured');
      return;
    }
    const sig = req.headers['x-paystack-signature'];
    const hash = crypto
      .createHmac('sha512', secretKey)
      .update(JSON.stringify(req.body))
      .digest('hex');
    if (typeof sig !== 'string' || sig !== hash) {
      res.status(401).send('Invalid signature');
      return;
    }
    if (req.body?.event === 'charge.success' && req.body?.data?.reference) {
      const db = loadDb();
      const order = db.orders.find((o) => o.reference === req.body.data.reference);
      if (order && order.paymentStatus !== 'paid') {
        await finalizePaidOrder(
          db,
          order,
          String(req.body.data.id || order.reference),
          'Paystack webhook verified charge.success'
        );
      }
    }
    res.sendStatus(200);
  });

  app.post('/api/webhooks/flutterwave', async (req, res) => {
    const hash = process.env.FLUTTERWAVE_WEBHOOK_HASH;
    if (!hash || req.headers['verif-hash'] !== hash) {
      res.status(401).send('Invalid signature');
      return;
    }
    if (req.body?.event === 'charge.completed' && req.body?.data?.tx_ref && req.body?.data?.status === 'successful') {
      const db = loadDb();
      const order = db.orders.find((o) => o.reference === req.body.data.tx_ref);
      if (order && order.paymentStatus !== 'paid') {
        await finalizePaidOrder(
          db,
          order,
          String(req.body.data.id || order.reference),
          'Flutterwave webhook verified charge.completed'
        );
      }
    }
    res.sendStatus(200);
  });

  // --- Digital Library Authorized Download Manifest ---
  app.get('/api/library/download/:gameId', attachOptionalAuth, (req: AuthedRequest, res) => {
    const db = loadDb();
    const game = db.games.find((g) => g.id === req.params.gameId);
    if (!game) {
      res.status(404).json({ error: 'Game not found' });
      return;
    }

    const isFreeOpenRelease = game.priceNgn === 0 && game.downloadInfo.method === 'authorized_link';
    if (!isFreeOpenRelease) {
      if (!req.authUser) {
        res.status(401).json({ error: 'Sign in required to download purchased titles.' });
        return;
      }
      const owned = req.authUser.library.find((item) => item.gameId === game.id);
      if (!owned) {
        res.status(403).json({ error: 'Purchase verification required before downloading this title.' });
        return;
      }
      const manifest = {
        store: 'DOMAIN GAMES',
        title: game.title,
        subtitle: game.subtitle,
        version: game.downloadInfo.version,
        platform: owned.platform,
        licenseKey: owned.licenseKey,
        purchasedAt: owned.purchasedAt,
        orderId: owned.orderId,
        ownerEmail: req.authUser.email,
        authorizedBuildNotes: game.downloadInfo.licenseNotes,
        fileSize: game.downloadInfo.fileSize,
      };
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${game.slug}-gamevault-license.json"`
      );
      res.send(JSON.stringify(manifest, null, 2));
      return;
    }

    res.json({
      authorizedUrl: game.downloadInfo.authorizedUrl,
      title: game.title,
      version: game.downloadInfo.version,
    });
  });

  // --- Admin Claim / Bootstrap & Management Routes ---
  app.post('/api/admin/bootstrap', requireAuth, (req: AuthedRequest, res) => {
    const { passcode } = req.body ?? {};
    if (typeof passcode !== 'string' || passcode.length < 6) {
      res.status(400).json({ error: 'Admin passcode must be at least 6 characters.' });
      return;
    }

    const db = loadDb();
    const user = db.users.find((u) => u.id === req.authUser!.id)!;
    const envPasscode = process.env.ADMIN_PASSCODE;

    if (envPasscode && envPasscode.length > 0) {
      const a = Buffer.from(passcode);
      const b = Buffer.from(envPasscode);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        res.status(403).json({ error: 'Invalid administrator passcode.' });
        return;
      }
      user.role = 'admin';
      saveDb(db);
      res.json(buildUserAccountBundle(db, user));
      return;
    }

    const hasAdmin = db.users.some((u) => u.role === 'admin');
    if (hasAdmin && db.adminBootstrapHash && db.adminBootstrapSalt) {
      if (!verifySecret(passcode, db.adminBootstrapHash, db.adminBootstrapSalt)) {
        res.status(403).json({ error: 'Admin setup is already claimed. Invalid passcode.' });
        return;
      }
      user.role = 'admin';
      saveDb(db);
      res.json(buildUserAccountBundle(db, user));
      return;
    }

    // First-run admin claim locks bootstrap with scrypt hash
    const { hash, salt } = hashSecret(passcode);
    db.adminBootstrapHash = hash;
    db.adminBootstrapSalt = salt;
    user.role = 'admin';
    saveDb(db);
    res.json(buildUserAccountBundle(db, user));
  });

  app.get('/api/admin/overview', requireAdmin, (_req, res) => {
    const db = loadDb();
    const paidOrders = db.orders.filter((o) => o.paymentStatus === 'paid');
    const totalRevenueNgn = paidOrders.reduce((acc, o) => acc + o.totalNgn, 0);
    const totalUnitsSold = paidOrders.reduce(
      (acc, o) => acc + o.items.reduce((sum, i) => sum + i.quantity, 0),
      0
    );

    const revenueByGenre: Record<string, number> = {};
    for (const order of paidOrders) {
      for (const item of order.items) {
        const g = db.games.find((game) => game.id === item.gameId);
        const genre = g?.genre || 'Other';
        revenueByGenre[genre] = (revenueByGenre[genre] || 0) + item.finalPriceNgn * item.quantity;
      }
    }

    res.json({
      stats: {
        totalRevenueNgn,
        totalOrders: db.orders.length,
        paidOrdersCount: paidOrders.length,
        pendingOrdersCount: db.orders.filter((o) => o.paymentStatus === 'pending').length,
        totalUnitsSold,
        totalCustomers: db.users.filter((u) => u.role === 'customer').length,
        totalGames: db.games.length,
        outOfStockCount: db.games.filter((g) => !g.isAvailable || g.stockCount <= 0).length,
        revenueByGenre,
      },
      customers: db.users.map((u) => ({
        ...sanitizePublicUser(u),
        ordersCount: db.orders.filter((o) => o.userId === u.id).length,
        libraryCount: u.library.length,
      })),
      orders: db.orders,
      payments: db.payments,
      banners: db.banners,
      coupons: db.coupons,
      supportTickets: db.supportTickets,
    });
  });

  app.post('/api/admin/upload', requireAdmin, (req, res) => {
    const { dataUrl } = req.body ?? {};
    if (typeof dataUrl !== 'string') {
      res.status(400).json({ error: 'Image dataUrl is required.' });
      return;
    }
    const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
    if (!match) {
      res.status(400).json({ error: 'Only JPEG, PNG, or WebP images are supported.' });
      return;
    }

    const mime = match[1];
    const buffer = Buffer.from(match[2], 'base64');
    if (buffer.length > 4 * 1024 * 1024) {
      res.status(413).json({ error: 'Image must be 4 MB or smaller.' });
      return;
    }

    // Verify magic bytes
    const isJpeg = mime === 'image/jpeg' && buffer[0] === 0xff && buffer[1] === 0xd8;
    const isPng =
      mime === 'image/png' &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47;
    const isWebp =
      mime === 'image/webp' &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP';

    if (!isJpeg && !isPng && !isWebp) {
      res.status(400).json({ error: 'Uploaded file failed image signature validation.' });
      return;
    }

    const ext = mime === 'image/jpeg' ? 'jpg' : mime === 'image/png' ? 'png' : 'webp';
    const filename = `${crypto.randomUUID()}.${ext}`;
    const targetPath = path.resolve(UPLOADS_DIR, filename);
    if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
      res.status(400).json({ error: 'Invalid upload path.' });
      return;
    }

    fs.writeFileSync(targetPath, buffer);
    res.status(201).json({ url: `/uploads/${filename}` });
  });

  app.post('/api/admin/games', requireAdmin, (req, res) => {
    const body = req.body ?? {};
    if (typeof body.title !== 'string' || body.title.trim().length < 2) {
      res.status(400).json({ error: 'Game title is required.' });
      return;
    }
    const coverImage = typeof body.coverImage === 'string' && isSafeHttpUrl(body.coverImage) ? body.coverImage : 'svg:action';
    const screenshots = Array.isArray(body.screenshots)
      ? body.screenshots.filter((s: unknown): s is string => typeof s === 'string' && isSafeHttpUrl(s)).slice(0, 8)
      : [];
    const trailerUrl = typeof body.trailerUrl === 'string' && isSafeHttpUrl(body.trailerUrl) ? body.trailerUrl : '';

    const db = loadDb();
    const id = `game-${crypto.randomBytes(4).toString('hex')}`;
    const slug = `${body.title
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')}-${id.slice(-4)}`;
    const stockCount = Math.max(0, Math.floor(Number(body.stockCount) || 0));
    const now = new Date().toISOString();

    const newGame: Game = {
      id,
      slug,
      title: body.title.trim().slice(0, 120),
      subtitle: typeof body.subtitle === 'string' ? body.subtitle.trim().slice(0, 120) : 'Standard Edition',
      description: typeof body.description === 'string' ? body.description.trim().slice(0, 3000) : '',
      genre: typeof body.genre === 'string' && body.genre.trim() ? body.genre.trim() : 'Action',
      platforms: Array.isArray(body.platforms) && body.platforms.length > 0
        ? body.platforms.filter((p: Platform) => SUPPORTED_PLATFORMS.includes(p))
        : ['PC'],
      priceNgn: Math.max(0, Math.round(Number(body.priceNgn) || 0)),
      discountPercent: Math.max(0, Math.min(95, Math.round(Number(body.discountPercent) || 0))),
      stockCount,
      isAvailable: stockCount > 0 && body.isAvailable !== false,
      coverImage,
      screenshots,
      trailerUrl,
      developer: typeof body.developer === 'string' && body.developer.trim() ? body.developer.trim() : 'Independent Studio',
      publisher: typeof body.publisher === 'string' && body.publisher.trim() ? body.publisher.trim() : 'GameVault Publishing',
      releaseDate: typeof body.releaseDate === 'string' && body.releaseDate ? body.releaseDate : now.slice(0, 10),
      systemRequirements: body.systemRequirements ?? {
        minimum: {
          os: 'Windows 10 64-bit',
          processor: 'Quad-Core CPU',
          memory: '8 GB RAM',
          graphics: 'GTX 1060 / RX 580',
          storage: '20 GB SSD',
        },
        recommended: {
          os: 'Windows 11 64-bit',
          processor: 'Hexa-Core CPU',
          memory: '16 GB RAM',
          graphics: 'RTX 3060 / RX 6600 XT',
          storage: '20 GB SSD',
        },
      },
      collections: Array.isArray(body.collections) ? body.collections : ['newRelease'],
      downloadInfo: {
        method: body.downloadMethod === 'authorized_link' ? 'authorized_link' : 'direct_archive',
        authorizedUrl:
          body.downloadMethod === 'authorized_link' && typeof body.authorizedUrl === 'string' && isSafeHttpUrl(body.authorizedUrl)
            ? body.authorizedUrl
            : `/api/library/download/${id}`,
        fileSize: typeof body.fileSize === 'string' && body.fileSize ? body.fileSize : '18.0 GB',
        version: typeof body.version === 'string' && body.version ? body.version : 'v1.0.0',
        licenseNotes:
          typeof body.licenseNotes === 'string' && body.licenseNotes
            ? body.licenseNotes
            : 'Authorized GameVault digital distribution package.',
      },
      ratingAvg: 0,
      reviewCount: 0,
      salesCount: 0,
      createdAt: now,
      updatedAt: now,
    };

    db.games.unshift(newGame);
    saveDb(db);
    res.status(201).json({ game: newGame, games: db.games });
  });

  app.patch('/api/admin/games/:id', requireAdmin, (req, res) => {
    const db = loadDb();
    const game = db.games.find((g) => g.id === req.params.id);
    if (!game) {
      res.status(404).json({ error: 'Game not found' });
      return;
    }

    const body = req.body ?? {};
    if (typeof body.title === 'string' && body.title.trim()) game.title = body.title.trim().slice(0, 120);
    if (typeof body.subtitle === 'string') game.subtitle = body.subtitle.trim().slice(0, 120);
    if (typeof body.description === 'string') game.description = body.description.trim().slice(0, 3000);
    if (typeof body.genre === 'string' && body.genre.trim()) game.genre = body.genre.trim();
    if (typeof body.priceNgn === 'number' && body.priceNgn >= 0) game.priceNgn = Math.round(body.priceNgn);
    if (typeof body.discountPercent === 'number') {
      game.discountPercent = Math.max(0, Math.min(95, Math.round(body.discountPercent)));
    }
    if (typeof body.stockCount === 'number') {
      game.stockCount = Math.max(0, Math.floor(body.stockCount));
      game.isAvailable = game.stockCount > 0 && body.isAvailable !== false;
    } else if (typeof body.isAvailable === 'boolean') {
      game.isAvailable = body.isAvailable && game.stockCount > 0;
    }
    if (typeof body.coverImage === 'string' && isSafeHttpUrl(body.coverImage)) {
      game.coverImage = body.coverImage;
    }
    if (Array.isArray(body.screenshots)) {
      game.screenshots = body.screenshots
        .filter((s: unknown): s is string => typeof s === 'string' && isSafeHttpUrl(s))
        .slice(0, 8);
    }
    if (Array.isArray(body.platforms) && body.platforms.length > 0) {
      game.platforms = body.platforms.filter((p: Platform) => SUPPORTED_PLATFORMS.includes(p));
    }
    if (Array.isArray(body.collections)) {
      game.collections = body.collections;
    }
    game.updatedAt = new Date().toISOString();

    saveDb(db);
    res.json({ game, games: db.games });
  });

  app.delete('/api/admin/games/:id', requireAdmin, (req, res) => {
    const db = loadDb();
    db.games = db.games.filter((g) => g.id !== req.params.id);
    saveDb(db);
    res.json({ games: db.games });
  });

  app.post('/api/admin/categories', requireAdmin, (req, res) => {
    const { name, description } = req.body ?? {};
    if (typeof name !== 'string' || name.trim().length < 2) {
      res.status(400).json({ error: 'Category name is required.' });
      return;
    }
    const db = loadDb();
    const slug = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');
    if (db.categories.some((c) => c.slug === slug)) {
      res.status(409).json({ error: 'Category already exists.' });
      return;
    }
    const cat = {
      id: `cat-${crypto.randomBytes(3).toString('hex')}`,
      name: name.trim().slice(0, 60),
      slug,
      description: typeof description === 'string' ? description.trim().slice(0, 240) : '',
    };
    db.categories.push(cat);
    saveDb(db);
    res.status(201).json({ categories: db.categories });
  });

  app.delete('/api/admin/categories/:id', requireAdmin, (req, res) => {
    const db = loadDb();
    db.categories = db.categories.filter((c) => c.id !== req.params.id);
    saveDb(db);
    res.json({ categories: db.categories });
  });

  app.post('/api/admin/banners', requireAdmin, (req, res) => {
    const { title, subtitle, ctaLabel, targetGameId, imageUrl, active } = req.body ?? {};
    if (typeof title !== 'string' || title.trim().length < 3) {
      res.status(400).json({ error: 'Banner title is required.' });
      return;
    }
    const db = loadDb();
    const banner = {
      id: `banner-${crypto.randomBytes(3).toString('hex')}`,
      title: title.trim().slice(0, 120),
      subtitle: typeof subtitle === 'string' ? subtitle.trim().slice(0, 240) : '',
      ctaLabel: typeof ctaLabel === 'string' && ctaLabel.trim() ? ctaLabel.trim().slice(0, 40) : 'Explore Release',
      targetGameId: typeof targetGameId === 'string' ? targetGameId : db.games[0]?.id || '',
      imageUrl:
        typeof imageUrl === 'string' && isSafeHttpUrl(imageUrl)
          ? imageUrl
          : '/src/assets/images/hero_eclipse_vanguard_1797071758237.jpg',
      active: active !== false,
    };
    db.banners.unshift(banner);
    saveDb(db);
    res.status(201).json({ banners: db.banners });
  });

  app.patch('/api/admin/banners/:id', requireAdmin, (req, res) => {
    const db = loadDb();
    const banner = db.banners.find((b) => b.id === req.params.id);
    if (!banner) {
      res.status(404).json({ error: 'Banner not found' });
      return;
    }
    const { title, subtitle, ctaLabel, active, targetGameId, imageUrl } = req.body ?? {};
    if (typeof title === 'string' && title.trim()) banner.title = title.trim();
    if (typeof subtitle === 'string') banner.subtitle = subtitle.trim();
    if (typeof ctaLabel === 'string' && ctaLabel.trim()) banner.ctaLabel = ctaLabel.trim();
    if (typeof active === 'boolean') banner.active = active;
    if (typeof targetGameId === 'string') banner.targetGameId = targetGameId;
    if (typeof imageUrl === 'string' && isSafeHttpUrl(imageUrl)) banner.imageUrl = imageUrl;
    saveDb(db);
    res.json({ banners: db.banners });
  });

  app.delete('/api/admin/banners/:id', requireAdmin, (req, res) => {
    const db = loadDb();
    db.banners = db.banners.filter((b) => b.id !== req.params.id);
    saveDb(db);
    res.json({ banners: db.banners });
  });

  app.post('/api/admin/coupons', requireAdmin, (req, res) => {
    const { code, discountPercent, description, minOrderNgn } = req.body ?? {};
    if (typeof code !== 'string' || code.trim().length < 3) {
      res.status(400).json({ error: 'Coupon code (min 3 chars) required.' });
      return;
    }
    const db = loadDb();
    const normalized = code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    const coupon = {
      code: normalized,
      discountPercent: Math.max(1, Math.min(95, Math.round(Number(discountPercent) || 10))),
      description: typeof description === 'string' ? description.trim().slice(0, 140) : `${discountPercent}% off`,
      active: true,
      minOrderNgn: Math.max(0, Math.round(Number(minOrderNgn) || 0)),
    };
    db.coupons = db.coupons.filter((c) => c.code !== normalized);
    db.coupons.unshift(coupon);
    saveDb(db);
    res.status(201).json({ coupons: db.coupons });
  });

  app.delete('/api/admin/coupons/:code', requireAdmin, (req, res) => {
    const db = loadDb();
    db.coupons = db.coupons.filter((c) => c.code !== req.params.code.toUpperCase());
    saveDb(db);
    res.json({ coupons: db.coupons });
  });

  app.patch('/api/admin/customers/:id', requireAdmin, (req: AuthedRequest, res) => {
    const { role } = req.body ?? {};
    if (role !== 'customer' && role !== 'admin') {
      res.status(400).json({ error: 'Invalid role.' });
      return;
    }
    const db = loadDb();
    const target = db.users.find((u) => u.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Customer not found' });
      return;
    }
    if (target.id === req.authUser!.id && role !== 'admin') {
      res.status(400).json({ error: 'Cannot remove your own admin role.' });
      return;
    }
    target.role = role;
    saveDb(db);
    res.json({ ok: true });
  });

  app.patch('/api/admin/orders/:id', requireAdmin, (req, res) => {
    const { orderStatus } = req.body ?? {};
    if (orderStatus !== 'cancelled' && orderStatus !== 'awaiting_payment') {
      res.status(400).json({ error: 'Only cancellation or awaiting_payment status updates are allowed manually.' });
      return;
    }
    const db = loadDb();
    const order = db.orders.find((o) => o.id === req.params.id);
    if (!order) {
      res.status(404).json({ error: 'Order not found' });
      return;
    }
    if (order.paymentStatus === 'paid') {
      res.status(400).json({ error: 'Paid orders cannot be reverted to unpaid.' });
      return;
    }
    order.orderStatus = orderStatus;
    if (orderStatus === 'cancelled') {
      order.paymentStatus = 'failed';
      order.gatewayMessage = 'Order cancelled by administrator';
    }
    saveDb(db);
    res.json({ order });
  });

  app.patch('/api/admin/support/:id', requireAdmin, (req, res) => {
    const { status } = req.body ?? {};
    if (status !== 'open' && status !== 'resolved') {
      res.status(400).json({ error: 'Invalid ticket status.' });
      return;
    }
    const db = loadDb();
    const ticket = db.supportTickets.find((t) => t.id === req.params.id);
    if (!ticket) {
      res.status(404).json({ error: 'Ticket not found' });
      return;
    }
    ticket.status = status;
    saveDb(db);
    res.json({ ticket });
  });

  // --- Vite Dev Middleware / Production Static Serving ---
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`DOMAIN GAMES running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
