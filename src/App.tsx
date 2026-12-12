import { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, ExternalLink, X } from 'lucide-react';
import { AccountLibraryView, type LibraryEntry } from './components/AccountLibraryView';
import { AdminDashboardView } from './components/AdminDashboardView';
import { AuthModal } from './components/AuthModal';
import { CartDrawer } from './components/CartDrawer';
import { CatalogView } from './components/CatalogView';
import { CheckoutModal } from './components/CheckoutModal';
import { CommunityView } from './components/CommunityView';
import { GameDetailsView } from './components/GameDetailsView';
import { HeaderNav, type AppView } from './components/HeaderNav';
import { HomeView } from './components/HomeView';
import { InfoPagesView, StoreFooter } from './components/InfoPagesView';
import type {
  CartItem,
  Category,
  Coupon,
  CurrencyCode,
  Game,
  Order,
  Platform,
  PromoBanner,
  StoreBootstrapPayload,
  UserPublic,
} from './types/store';

export default function App() {
  const [view, setView] = useState<AppView>('home');
  const [selectedGameId, setSelectedGameId] = useState<string>('');
  const [catalogInitialGenre, setCatalogInitialGenre] = useState<string | undefined>(undefined);
  const [searchQuery, setSearchQuery] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>('NGN');

  const [storeData, setStoreData] = useState<StoreBootstrapPayload>({
    games: [],
    categories: [],
    banners: [],
    coupons: [],
    paymentConfig: {
      paystackConfigured: false,
      flutterwaveConfigured: false,
      emailConfigured: false,
    },
    adminSetupStatus: {
      hasAdmin: false,
      usesEnvPasscode: false,
    },
  });
  const [loadingStore, setLoadingStore] = useState(true);

  // Auth state held strictly in memory
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserPublic | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [wishlist, setWishlist] = useState<string[]>([]);
  const [library, setLibrary] = useState<LibraryEntry[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [appliedCoupon, setAppliedCoupon] = useState<Coupon | null>(null);

  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [externalDownloadPrompt, setExternalDownloadPrompt] = useState<{
    title: string;
    version: string;
    url: string;
  } | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((current) => (current === msg ? null : current));
    }, 3600);
  }, []);

  const loadBootstrap = useCallback(async () => {
    try {
      const resp = await fetch('/api/store/bootstrap');
      if (resp.ok) {
        const data = (await resp.json()) as StoreBootstrapPayload;
        setStoreData(data);
      }
    } finally {
      setLoadingStore(false);
    }
  }, []);

  useEffect(() => {
    loadBootstrap();
  }, [loadBootstrap]);

  const applyAccountBundle = useCallback((bundle: unknown) => {
    if (!bundle || typeof bundle !== 'object') return;
    const b = bundle as {
      token?: string;
      user?: UserPublic;
      cart?: CartItem[];
      wishlist?: string[];
      library?: LibraryEntry[];
      orders?: Order[];
    };
    if (b.token) setAuthToken(b.token);
    if (b.user) {
      setUser(b.user);
      setCurrency(b.user.preferredCurrency || 'NGN');
    }
    if (Array.isArray(b.cart)) setCart(b.cart);
    if (Array.isArray(b.wishlist)) setWishlist(b.wishlist);
    if (Array.isArray(b.library)) setLibrary(b.library);
    if (Array.isArray(b.orders)) setOrders(b.orders);
  }, []);

  const handleAuthenticated = useCallback(
    async (payload: {
      token: string;
      user: unknown;
      cart: unknown[];
      wishlist: string[];
      library: unknown[];
      orders: unknown[];
    }) => {
      const guestCart = [...cart];
      applyAccountBundle(payload);
      if (guestCart.length > 0 && payload.token) {
        const serverCart = Array.isArray(payload.cart) ? (payload.cart as CartItem[]) : [];
        const merged = [...serverCart];
        for (const item of guestCart) {
          if (!merged.some((m) => m.gameId === item.gameId && m.platform === item.platform)) {
            merged.push(item);
          }
        }
        setCart(merged);
        await fetch('/api/cart', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${payload.token}`,
          },
          body: JSON.stringify({ items: merged }),
        });
      }
      await loadBootstrap();
      showToast('Signed in to DOMAIN GAMES.');
    },
    [applyAccountBundle, cart, loadBootstrap, showToast]
  );

  const syncCartToServer = useCallback(
    async (nextCart: CartItem[]) => {
      if (!authToken) return;
      await fetch('/api/cart', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ items: nextCart }),
      });
    },
    [authToken]
  );

  const handleAddToCart = useCallback(
    (game: Game, platform: Platform) => {
      if (!game.isAvailable || game.stockCount <= 0) {
        showToast(`${game.title} is currently out of stock.`);
        return;
      }
      setCart((prev) => {
        if (prev.some((i) => i.gameId === game.id && i.platform === platform)) {
          showToast(`${game.title} (${platform}) is already in your cart.`);
          return prev;
        }
        const next = [...prev, { gameId: game.id, platform, quantity: 1 }];
        syncCartToServer(next);
        showToast(`Added ${game.title} (${platform}) to cart.`);
        return next;
      });
    },
    [showToast, syncCartToServer]
  );

  const handleBuyNow = useCallback(
    (game: Game, platform: Platform) => {
      if (!game.isAvailable || game.stockCount <= 0) return;
      setCart((prev) => {
        const exists = prev.some((i) => i.gameId === game.id && i.platform === platform);
        const next = exists ? prev : [...prev, { gameId: game.id, platform, quantity: 1 }];
        syncCartToServer(next);
        return next;
      });
      setCheckoutOpen(true);
    },
    [syncCartToServer]
  );

  const handleRemoveFromCart = useCallback(
    (gameId: string, platform: Platform) => {
      setCart((prev) => {
        const next = prev.filter((i) => !(i.gameId === gameId && i.platform === platform));
        syncCartToServer(next);
        return next;
      });
    },
    [syncCartToServer]
  );

  const handleToggleWishlist = useCallback(
    async (gameId: string) => {
      if (!authToken) {
        setAuthOpen(true);
        return;
      }
      const resp = await fetch('/api/wishlist/toggle', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ gameId }),
      });
      if (resp.ok) {
        const data = await resp.json();
        setWishlist(data.wishlist || []);
      }
    },
    [authToken]
  );

  const handleDownloadGame = useCallback(
    async (game: Game) => {
      if (game.priceNgn === 0 && game.downloadInfo.method === 'authorized_link') {
        setExternalDownloadPrompt({
          title: game.title,
          version: game.downloadInfo.version,
          url: game.downloadInfo.authorizedUrl,
        });
        return;
      }
      if (!authToken) {
        setAuthOpen(true);
        return;
      }
      const resp = await fetch(`/api/library/download/${encodeURIComponent(game.id)}`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (!resp.ok) {
        const err = await resp.json().catch(() => ({}));
        showToast(err.error || 'Could not authorize download.');
        return;
      }
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${game.slug}-gamevault-license.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast(`Downloaded authorized license package for ${game.title}.`);
    },
    [authToken, showToast]
  );

  const handleVerifyPendingOrder = useCallback(
    async (order: Order) => {
      if (!authToken) return;
      const resp = await fetch('/api/payments/verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          reference: order.reference,
          provider: order.provider,
        }),
      });
      const data = await resp.json();
      if (!resp.ok || !data.verified) {
        showToast(data.error || 'Payment not confirmed yet.');
        return;
      }
      if (data.account) applyAccountBundle(data.account);
      await loadBootstrap();
      showToast(`Order ${order.reference} verified and added to your Library.`);
    },
    [applyAccountBundle, authToken, loadBootstrap, showToast]
  );

  const handleNavigate = (nextView: AppView, categoryFilter?: string) => {
    setCatalogInitialGenre(categoryFilter);
    setView(nextView);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectGame = (gameId: string) => {
    setSelectedGameId(gameId);
    setView('details');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const ownedGameIds = useMemo(() => new Set(library.map((l) => l.gameId)), [library]);
  const selectedGame = useMemo(
    () => storeData.games.find((g) => g.id === selectedGameId) || storeData.games[0],
    [storeData.games, selectedGameId]
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#06070d] text-[#f1f5f9]">
      <HeaderNav
        activeView={view}
        cartCount={cart.length}
        onNavigate={(v) => handleNavigate(v)}
        onOpenCart={() => setCartOpen(true)}
      />

      <main className="flex-1">
        {loadingStore ? (
          <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-20 text-center text-sm text-slate-400">
            Loading DOMAIN GAMES...
          </div>
        ) : view === 'home' ? (
          <HomeView
            games={storeData.games}
            categories={storeData.categories}
            banners={storeData.banners}
            currency={currency}
            user={user}
            wishlist={wishlist}
            ownedGameIds={ownedGameIds}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            onCurrencyChange={setCurrency}
            onSelectGame={handleSelectGame}
            onAddToCart={handleAddToCart}
            onToggleWishlist={handleToggleWishlist}
            onNavigate={handleNavigate}
            onOpenAuth={() => setAuthOpen(true)}
          />
        ) : view === 'catalog' ? (
          <CatalogView
            games={storeData.games}
            categories={storeData.categories}
            currency={currency}
            wishlist={wishlist}
            ownedGameIds={ownedGameIds}
            searchQuery={searchQuery}
            initialGenre={catalogInitialGenre}
            onSearchChange={setSearchQuery}
            onCurrencyChange={setCurrency}
            onSelectGame={handleSelectGame}
            onAddToCart={handleAddToCart}
            onToggleWishlist={handleToggleWishlist}
          />
        ) : view === 'details' && selectedGame ? (
          <GameDetailsView
            game={selectedGame}
            currency={currency}
            user={user}
            authToken={authToken}
            isWishlisted={wishlist.includes(selectedGame.id)}
            isOwned={ownedGameIds.has(selectedGame.id)}
            onBack={() => handleNavigate('home')}
            onAddToCart={handleAddToCart}
            onBuyNow={handleBuyNow}
            onToggleWishlist={handleToggleWishlist}
            onOpenAuth={() => setAuthOpen(true)}
            onDownloadGame={handleDownloadGame}
            onReviewsUpdated={(updated) => {
              setStoreData((prev) => ({
                ...prev,
                games: prev.games.map((g) => (g.id === updated.id ? updated : g)),
              }));
            }}
          />
        ) : view === 'library' ? (
          <AccountLibraryView
            user={user}
            authToken={authToken}
            games={storeData.games}
            library={library}
            orders={orders}
            wishlist={wishlist}
            currency={currency}
            onOpenAuth={() => setAuthOpen(true)}
            onSignOut={() => {
              setAuthToken(null);
              setUser(null);
              setCart([]);
              setWishlist([]);
              setLibrary([]);
              setOrders([]);
              showToast('Signed out.');
            }}
            onSelectGame={handleSelectGame}
            onDownloadGame={handleDownloadGame}
            onToggleWishlist={handleToggleWishlist}
            onProfileUpdated={(bundle) => applyAccountBundle(bundle)}
            onVerifyPendingOrder={handleVerifyPendingOrder}
          />
        ) : view === 'community' ? (
          <CommunityView
            games={storeData.games}
            user={user}
            authToken={authToken}
            onOpenAuth={() => setAuthOpen(true)}
            onSelectGame={handleSelectGame}
          />
        ) : view === 'admin' ? (
          <AdminDashboardView
            user={user}
            authToken={authToken}
            games={storeData.games}
            categories={storeData.categories}
            currency={currency}
            adminSetupStatus={storeData.adminSetupStatus}
            onOpenAuth={() => setAuthOpen(true)}
            onAdminPromoted={async (bundle) => {
              applyAccountBundle(bundle);
              await loadBootstrap();
              showToast('Administrator access enabled.');
            }}
            onStoreDataChanged={loadBootstrap}
          />
        ) : (
          <InfoPagesView
            view={
              view === 'support' ||
              view === 'about' ||
              view === 'privacy' ||
              view === 'terms' ||
              view === 'refund'
                ? view
                : 'about'
            }
          />
        )}
      </main>

      <StoreFooter onNavigate={(v) => handleNavigate(v)} />

      <CartDrawer
        open={cartOpen}
        cart={cart}
        games={storeData.games}
        currency={currency}
        appliedCoupon={appliedCoupon}
        onClose={() => setCartOpen(false)}
        onRemoveItem={handleRemoveFromCart}
        onCurrencyChange={setCurrency}
        onApplyCoupon={setAppliedCoupon}
        onProceedToCheckout={() => {
          setCartOpen(false);
          setCheckoutOpen(true);
        }}
      />

      <CheckoutModal
        open={checkoutOpen}
        cart={cart}
        games={storeData.games}
        currency={currency}
        appliedCoupon={appliedCoupon}
        authToken={authToken}
        paymentConfig={storeData.paymentConfig}
        onClose={() => setCheckoutOpen(false)}
        onRequireAuth={() => setAuthOpen(true)}
        onOrderCompleted={async (_order, accountBundle) => {
          if (accountBundle) applyAccountBundle(accountBundle);
          setAppliedCoupon(null);
          await loadBootstrap();
        }}
      />

      <AuthModal
        open={authOpen}
        defaultCurrency={currency}
        onClose={() => setAuthOpen(false)}
        onAuthenticated={handleAuthenticated}
      />

      {/* Authorized External Open-Source Release Dialog */}
      {externalDownloadPrompt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="w-full max-w-md bg-[#090d1b] border border-white/10 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-white">
                Official Open-Source Release
              </h3>
              <button
                type="button"
                onClick={() => setExternalDownloadPrompt(null)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-slate-300">
              {externalDownloadPrompt.title} ({externalDownloadPrompt.version}) is distributed
              directly from the official open-source project portal.
            </p>
            <div className="flex items-center gap-3 pt-2">
              <a
                href={externalDownloadPrompt.url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setExternalDownloadPrompt(null)}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-violet-600 hover:bg-violet-500 rounded-lg"
              >
                <span>Open Official Download Page</span>
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
              <button
                type="button"
                onClick={() => setExternalDownloadPrompt(null)}
                className="px-4 py-2.5 text-xs font-medium text-slate-300 hover:text-white cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Non-blocking Toast */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 flex items-center gap-2.5 bg-[#0e1326] border border-violet-500/40 text-white px-4 py-3 rounded-xl shadow-lg text-xs font-medium"
        >
          <CheckCircle2 className="w-4 h-4 text-violet-400 shrink-0" aria-hidden="true" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
