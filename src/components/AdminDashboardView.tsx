import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Plus,
  RefreshCw,
  Shield,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  Category,
  Coupon,
  CurrencyCode,
  Game,
  Order,
  PaymentRecord,
  Platform,
  PromoBanner,
  SupportTicket,
  UserPublic,
} from '../types/store';
import { formatCurrency } from '../utils/currency';
import { GameArtwork } from './GameArtwork';

interface AdminOverviewData {
  stats: {
    totalRevenueNgn: number;
    totalOrders: number;
    paidOrdersCount: number;
    pendingOrdersCount: number;
    totalUnitsSold: number;
    totalCustomers: number;
    totalGames: number;
    outOfStockCount: number;
    revenueByGenre: Record<string, number>;
  };
  customers: (UserPublic & { ordersCount: number; libraryCount: number })[];
  orders: Order[];
  payments: PaymentRecord[];
  banners: PromoBanner[];
  coupons: Coupon[];
  supportTickets: SupportTicket[];
}

interface AdminDashboardViewProps {
  user: UserPublic | null;
  authToken: string | null;
  games: Game[];
  categories: Category[];
  currency: CurrencyCode;
  adminSetupStatus: { hasAdmin: boolean; usesEnvPasscode: boolean };
  onOpenAuth: () => void;
  onAdminPromoted: (bundle: unknown) => void;
  onStoreDataChanged: () => Promise<void>;
}

const ALL_PLATFORMS: Platform[] = ['PC', 'PlayStation', 'Xbox', 'Nintendo Switch'];

export function AdminDashboardView({
  user,
  authToken,
  games,
  categories,
  currency,
  adminSetupStatus,
  onOpenAuth,
  onAdminPromoted,
  onStoreDataChanged,
}: AdminDashboardViewProps) {
  const [tab, setTab] = useState<
    'overview' | 'games' | 'orders' | 'customers' | 'marketing' | 'support'
  >('overview');
  const [passcode, setPasscode] = useState('');
  const [claimError, setClaimError] = useState('');
  const [claiming, setClaiming] = useState(false);

  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(false);

  // Game form state
  const [editingGameId, setEditingGameId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [genre, setGenre] = useState(categories[0]?.name || 'Action');
  const [priceNgn, setPriceNgn] = useState('15000');
  const [discountPercent, setDiscountPercent] = useState('0');
  const [stockCount, setStockCount] = useState('50');
  const [developer, setDeveloper] = useState('');
  const [publisher, setPublisher] = useState('GameVault Publishing');
  const [description, setDescription] = useState('');
  const [coverImage, setCoverImage] = useState('');
  const [screenshots, setScreenshots] = useState<string[]>([]);
  const [platforms, setPlatforms] = useState<Platform[]>(['PC']);
  const [savingGame, setSavingGame] = useState(false);
  const [gameMsg, setGameMsg] = useState('');

  // Category, Banner, Coupon form states
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryDesc, setNewCategoryDesc] = useState('');
  const [bannerTitle, setBannerTitle] = useState('');
  const [bannerSubtitle, setBannerSubtitle] = useState('');
  const [bannerGameId, setBannerGameId] = useState(games[0]?.id || '');
  const [bannerImage, setBannerImage] = useState('');
  const [couponCode, setCouponCode] = useState('');
  const [couponPercent, setCouponPercent] = useState('10');
  const [couponMinNgn, setCouponMinNgn] = useState('10000');

  const fetchOverview = useCallback(async () => {
    if (!authToken || user?.role !== 'admin') return;
    setLoadingOverview(true);
    try {
      const resp = await fetch('/api/admin/overview', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (resp.ok) {
        const data = await resp.json();
        setOverview(data);
      }
    } finally {
      setLoadingOverview(false);
    }
  }, [authToken, user?.role]);

  useEffect(() => {
    fetchOverview();
  }, [fetchOverview]);

  const handleClaimAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken) {
      onOpenAuth();
      return;
    }
    setClaimError('');
    setClaiming(true);
    try {
      const resp = await fetch('/api/admin/bootstrap', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ passcode }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setClaimError(data.error || 'Could not verify administrator access.');
      } else {
        onAdminPromoted(data);
        setPasscode('');
      }
    } catch {
      setClaimError('Network error verifying administrator access.');
    } finally {
      setClaiming(false);
    }
  };

  const handleUploadImage = async (file: File, target: 'cover' | 'screenshot' | 'banner') => {
    if (!authToken) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = reader.result;
      if (typeof dataUrl !== 'string') return;
      const resp = await fetch('/api/admin/upload', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ dataUrl }),
      });
      const data = await resp.json();
      if (resp.ok && data.url) {
        if (target === 'cover') setCoverImage(data.url);
        if (target === 'screenshot') setScreenshots((prev) => [...prev, data.url]);
        if (target === 'banner') setBannerImage(data.url);
      } else {
        setGameMsg(data.error || 'Image upload failed.');
      }
    };
    reader.readAsDataURL(file);
  };

  const resetGameForm = () => {
    setEditingGameId(null);
    setTitle('');
    setSubtitle('');
    setGenre(categories[0]?.name || 'Action');
    setPriceNgn('15000');
    setDiscountPercent('0');
    setStockCount('50');
    setDeveloper('');
    setPublisher('GameVault Publishing');
    setDescription('');
    setCoverImage('');
    setScreenshots([]);
    setPlatforms(['PC']);
  };

  const startEditGame = (game: Game) => {
    setEditingGameId(game.id);
    setTitle(game.title);
    setSubtitle(game.subtitle);
    setGenre(game.genre);
    setPriceNgn(String(game.priceNgn));
    setDiscountPercent(String(game.discountPercent));
    setStockCount(String(game.stockCount));
    setDeveloper(game.developer);
    setPublisher(game.publisher);
    setDescription(game.description);
    setCoverImage(game.coverImage);
    setScreenshots(game.screenshots);
    setPlatforms(game.platforms);
    setGameMsg('');
  };

  const handleSaveGame = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken) return;
    setSavingGame(true);
    setGameMsg('');
    try {
      const payload = {
        title,
        subtitle,
        genre,
        priceNgn: Number(priceNgn),
        discountPercent: Number(discountPercent),
        stockCount: Number(stockCount),
        developer,
        publisher,
        description,
        coverImage: coverImage || 'svg:action',
        screenshots,
        platforms,
      };
      const url = editingGameId
        ? `/api/admin/games/${encodeURIComponent(editingGameId)}`
        : '/api/admin/games';
      const method = editingGameId ? 'PATCH' : 'POST';

      const resp = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(payload),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setGameMsg(data.error || 'Could not save game.');
      } else {
        setGameMsg(editingGameId ? 'Game updated.' : 'New game published to catalog.');
        resetGameForm();
        await onStoreDataChanged();
        await fetchOverview();
      }
    } finally {
      setSavingGame(false);
    }
  };

  const handleDeleteGame = async (gameId: string) => {
    if (!authToken) return;
    await fetch(`/api/admin/games/${encodeURIComponent(gameId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    await onStoreDataChanged();
    await fetchOverview();
  };

  if (!user || !authToken) {
    return (
      <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-16">
        <div className="max-w-md mx-auto bg-[#0b0f1e] border border-white/[0.08] rounded-2xl p-8 text-center space-y-4">
          <Shield className="w-8 h-8 text-violet-400 mx-auto" aria-hidden="true" />
          <h1 className="font-display text-2xl font-bold text-white">Administrator Portal</h1>
          <p className="text-sm text-slate-400">
            Sign in with your account first to access or claim store administrator controls.
          </p>
          <button
            type="button"
            onClick={onOpenAuth}
            className="px-6 py-3 text-sm font-semibold text-white bg-violet-600 hover:bg-violet-500 rounded-lg cursor-pointer"
          >
            Sign In
          </button>
        </div>
      </div>
    );
  }

  if (user.role !== 'admin') {
    return (
      <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-16">
        <form
          onSubmit={handleClaimAdmin}
          className="max-w-md mx-auto bg-[#0b0f1e] border border-white/[0.08] rounded-2xl p-8 space-y-4"
        >
          <Shield className="w-8 h-8 text-violet-400" aria-hidden="true" />
          <h1 className="font-display text-2xl font-bold text-white">
            {adminSetupStatus.hasAdmin ? 'Administrator Verification' : 'First-Run Admin Setup'}
          </h1>
          <p className="text-xs text-slate-400 leading-relaxed">
            {adminSetupStatus.usesEnvPasscode
              ? 'Enter the configured server ADMIN_PASSCODE to unlock the Administrator Dashboard.'
              : adminSetupStatus.hasAdmin
                ? 'An administrator has already claimed this store. Enter the admin passcode to elevate this account.'
                : 'No administrator is registered yet. Choose an administrator passcode (min 6 characters) to claim ownership of this store.'}
          </p>

          <div className="space-y-1.5">
            <label htmlFor="admin-passcode" className="text-xs font-medium text-slate-300">
              {adminSetupStatus.hasAdmin || adminSetupStatus.usesEnvPasscode
                ? 'Administrator Passcode'
                : 'Set Administrator Passcode'}
            </label>
            <input
              id="admin-passcode"
              type="password"
              required
              minLength={6}
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              placeholder="Minimum 6 characters"
              className="w-full bg-[#06070d] border border-white/10 rounded-lg px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-violet-500"
            />
          </div>

          {claimError && <p className="text-xs text-rose-400">{claimError}</p>}

          <button
            type="submit"
            disabled={claiming}
            className="w-full px-5 py-3 text-sm font-semibold text-white bg-violet-600 hover:bg-violet-500 rounded-lg cursor-pointer"
          >
            {claiming
              ? 'Verifying...'
              : adminSetupStatus.hasAdmin
                ? 'Unlock Admin Dashboard'
                : 'Claim Admin Ownership'}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-white">Administrator Dashboard</h1>
          <p className="text-sm text-slate-400 mt-1">
            Manage catalog inventory, pricing, verified orders, banners, categories, and support.
          </p>
        </div>

        <button
          type="button"
          onClick={fetchOverview}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-200 bg-[#0b0f1e] border border-white/10 hover:border-violet-500/50 rounded-lg cursor-pointer self-start"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loadingOverview ? 'animate-spin' : ''}`} />
          <span>Refresh Metrics</span>
        </button>
      </div>

      {/* Admin Tabs */}
      <div className="flex flex-wrap gap-1 p-1 bg-[#0b0f1e] border border-white/[0.08] rounded-xl w-fit">
        {(
          [
            { id: 'overview', label: 'Sales & Reports' },
            { id: 'games', label: `Games (${games.length})` },
            { id: 'orders', label: `Orders (${overview?.orders.length ?? 0})` },
            { id: 'customers', label: `Customers (${overview?.customers.length ?? 0})` },
            { id: 'marketing', label: 'Banners, Categories & Coupons' },
            { id: 'support', label: `Support (${overview?.supportTickets.length ?? 0})` },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === item.id ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Overview & Real Revenue Stats */}
      {tab === 'overview' && overview && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-[#0b0f1e] border border-white/[0.08] rounded-xl p-5 space-y-1">
              <p className="text-xs text-slate-400">Verified Revenue</p>
              <p className="font-display text-2xl font-bold text-white tabular-nums">
                {overview.stats.totalRevenueNgn === 0
                  ? '₦0'
                  : formatCurrency(overview.stats.totalRevenueNgn, currency)}
              </p>
              <p className="text-xs text-slate-500">From {overview.stats.paidOrdersCount} paid orders</p>
            </div>

            <div className="bg-[#0b0f1e] border border-white/[0.08] rounded-xl p-5 space-y-1">
              <p className="text-xs text-slate-400">Units Sold</p>
              <p className="font-display text-2xl font-bold text-white tabular-nums">
                {overview.stats.totalUnitsSold}
              </p>
              <p className="text-xs text-slate-500">
                {overview.stats.pendingOrdersCount} pending verification
              </p>
            </div>

            <div className="bg-[#0b0f1e] border border-white/[0.08] rounded-xl p-5 space-y-1">
              <p className="text-xs text-slate-400">Registered Customers</p>
              <p className="font-display text-2xl font-bold text-white tabular-nums">
                {overview.stats.totalCustomers}
              </p>
              <p className="text-xs text-slate-500">Verified accounts</p>
            </div>

            <div className="bg-[#0b0f1e] border border-white/[0.08] rounded-xl p-5 space-y-1">
              <p className="text-xs text-slate-400">Catalog Health</p>
              <p className="font-display text-2xl font-bold text-white tabular-nums">
                {overview.stats.totalGames} Titles
              </p>
              <p className="text-xs text-slate-500">
                {overview.stats.outOfStockCount} out of stock
              </p>
            </div>
          </div>

          <div className="bg-[#0b0f1e] border border-white/[0.08] rounded-xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-white">Verified Revenue by Category</h2>
            {Object.keys(overview.stats.revenueByGenre).length === 0 ? (
              <p className="text-sm text-slate-400">
                No verified paid transactions recorded yet. Sales figures appear automatically as
                gateway-verified orders complete.
              </p>
            ) : (
              <div className="space-y-3">
                {Object.entries(overview.stats.revenueByGenre).map(([catName, rev]) => (
                  <div key={catName} className="flex items-center justify-between text-sm">
                    <span className="text-slate-300">{catName}</span>
                    <span className="font-semibold text-white tabular-nums">
                      {formatCurrency(rev, currency)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Games Inventory CRUD */}
      {tab === 'games' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <form
            onSubmit={handleSaveGame}
            className="lg:col-span-5 bg-[#0b0f1e] border border-white/[0.08] rounded-xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-white">
                {editingGameId ? 'Edit Game' : 'Add New Game'}
              </h2>
              {editingGameId && (
                <button
                  type="button"
                  onClick={resetGameForm}
                  className="text-xs text-slate-400 hover:text-white cursor-pointer"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs text-slate-300">Title</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full bg-[#06070d] border border-white/10 rounded-lg px-3 py-2 text-sm text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-slate-300">Edition / Subtitle</label>
                <input
                  type="text"
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  className="w-full bg-[#06070d] border border-white/10 rounded-lg px-3 py-2 text-sm text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="space-y-1 col-span-2">
                <label className="text-xs text-slate-300">Category</label>
                <select
                  value={genre}
                  onChange={(e) => setGenre(e.target.value)}
                  className="w-full bg-[#06070d] border border-white/10 rounded-lg px-3 py-2 text-sm text-white cursor-pointer"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs text-slate-300">Price (₦)</label>
                <input
                  type="number"
                  min={0}
                  value={priceNgn}
                  onChange={(e) => setPriceNgn(e.target.value)}
                  className="w-full bg-[#06070d] border border-white/10 rounded-lg px-3 py-2 text-sm text-white tabular-nums"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-slate-300">Discount %</label>
                <input
                  type="number"
                  min={0}
                  max={95}
                  value={discountPercent}
                  onChange={(e) => setDiscountPercent(e.target.value)}
                  className="w-full bg-[#06070d] border border-white/10 rounded-lg px-3 py-2 text-sm text-white tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <label className="text-xs text-slate-300">Stock Count</label>
                <input
                  type="number"
                  min={0}
                  value={stockCount}
                  onChange={(e) => setStockCount(e.target.value)}
                  className="w-full bg-[#06070d] border border-white/10 rounded-lg px-3 py-2 text-sm text-white tabular-nums"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-slate-300">Developer</label>
                <input
                  type="text"
                  value={developer}
                  onChange={(e) => setDeveloper(e.target.value)}
                  className="w-full bg-[#06070d] border border-white/10 rounded-lg px-3 py-2 text-sm text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-slate-300">Publisher</label>
                <input
                  type="text"
                  value={publisher}
                  onChange={(e) => setPublisher(e.target.value)}
                  className="w-full bg-[#06070d] border border-white/10 rounded-lg px-3 py-2 text-sm text-white"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs text-slate-300">Platforms</label>
              <div className="flex flex-wrap gap-2">
                {ALL_PLATFORMS.map((p) => {
                  const selected = platforms.includes(p);
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() =>
                        setPlatforms((prev) =>
                          prev.includes(p)
                            ? prev.length > 1
                              ? prev.filter((x) => x !== p)
                              : prev
                            : [...prev, p]
                        )
                      }
                      className={`px-3 py-1.5 text-xs rounded-lg border cursor-pointer ${
                        selected
                          ? 'bg-violet-600/20 border-violet-500 text-white'
                          : 'bg-[#06070d] border-white/10 text-slate-400'
                      }`}
                    >
                      {p}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs text-slate-300">Description</label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full bg-[#06070d] border border-white/10 rounded-lg px-3 py-2 text-sm text-white"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-200 bg-[#06070d] border border-white/10 hover:border-violet-500 rounded-lg cursor-pointer">
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Upload Cover Image</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleUploadImage(file, 'cover');
                  }}
                />
              </label>

              <label className="flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-200 bg-[#06070d] border border-white/10 hover:border-violet-500 rounded-lg cursor-pointer">
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add Screenshot ({screenshots.length})</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleUploadImage(file, 'screenshot');
                  }}
                />
              </label>
            </div>

            {gameMsg && <p className="text-xs text-emerald-400">{gameMsg}</p>}

            <button
              type="submit"
              disabled={savingGame}
              className="w-full px-5 py-2.5 text-xs font-semibold text-white bg-violet-600 hover:bg-violet-500 rounded-lg cursor-pointer"
            >
              {savingGame ? 'Saving...' : editingGameId ? 'Save Changes' : 'Publish Game'}
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            {games.map((g) => (
              <div
                key={g.id}
                className="bg-[#0b0f1e] border border-white/[0.08] rounded-xl p-4 flex items-center justify-between gap-4"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <div className="w-16 aspect-[4/3] rounded-lg overflow-hidden shrink-0">
                    <GameArtwork src={g.coverImage} title={g.title} genre={g.genre} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white truncate">{g.title}</p>
                    <p className="text-xs text-slate-400 truncate">
                      {g.genre} · {formatCurrency(g.priceNgn, 'NGN')}
                      {g.discountPercent > 0 ? ` (-${g.discountPercent}%)` : ''} · Stock:{' '}
                      <span className={g.stockCount === 0 ? 'text-rose-400' : 'text-slate-200'}>
                        {g.stockCount}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => startEditGame(g)}
                    className="px-3 py-1.5 text-xs font-medium text-slate-200 bg-white/[0.06] hover:bg-white/[0.12] rounded-lg cursor-pointer"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteGame(g.id)}
                    aria-label={`Delete ${g.title}`}
                    className="p-2 text-slate-400 hover:text-rose-400 rounded-lg cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Orders & Payment Statuses */}
      {tab === 'orders' && overview && (
        <div className="bg-[#0b0f1e] border border-white/[0.08] rounded-xl overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/[0.08] text-slate-400">
              <tr>
                <th className="py-3.5 px-4 font-medium">Reference</th>
                <th className="py-3.5 px-4 font-medium">Customer</th>
                <th className="py-3.5 px-4 font-medium">Provider</th>
                <th className="py-3.5 px-4 font-medium">Total</th>
                <th className="py-3.5 px-4 font-medium">Payment Status</th>
                <th className="py-3.5 px-4 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {overview.orders.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    No customer orders recorded yet.
                  </td>
                </tr>
              ) : (
                overview.orders.map((order) => (
                  <tr key={order.id} className="text-slate-200">
                    <td className="py-3.5 px-4 font-mono">{order.reference}</td>
                    <td className="py-3.5 px-4">
                      {order.userName}
                      <span className="block text-slate-500">{order.userEmail}</span>
                    </td>
                    <td className="py-3.5 px-4">{order.provider}</td>
                    <td className="py-3.5 px-4 tabular-nums">
                      {formatCurrency(order.totalNgn, currency)}
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={
                          order.paymentStatus === 'paid'
                            ? 'text-emerald-400 font-medium'
                            : order.paymentStatus === 'pending'
                              ? 'text-amber-300 font-medium'
                              : 'text-rose-400 font-medium'
                        }
                      >
                        {order.paymentStatus.toUpperCase()}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      {order.paymentStatus === 'pending' && (
                        <button
                          type="button"
                          onClick={async () => {
                            await fetch(`/api/admin/orders/${encodeURIComponent(order.id)}`, {
                              method: 'PATCH',
                              headers: {
                                'Content-Type': 'application/json',
                                Authorization: `Bearer ${authToken}`,
                              },
                              body: JSON.stringify({ orderStatus: 'cancelled' }),
                            });
                            await fetchOverview();
                          }}
                          className="text-rose-400 hover:text-rose-300 underline cursor-pointer"
                        >
                          Cancel Unpaid
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Customers */}
      {tab === 'customers' && overview && (
        <div className="bg-[#0b0f1e] border border-white/[0.08] rounded-xl overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/[0.08] text-slate-400">
              <tr>
                <th className="py-3.5 px-4 font-medium">Name</th>
                <th className="py-3.5 px-4 font-medium">Email</th>
                <th className="py-3.5 px-4 font-medium">Role</th>
                <th className="py-3.5 px-4 font-medium">Orders</th>
                <th className="py-3.5 px-4 font-medium">Library</th>
                <th className="py-3.5 px-4 font-medium">Joined</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {overview.customers.map((c) => (
                <tr key={c.id} className="text-slate-200">
                  <td className="py-3.5 px-4 font-medium text-white">{c.name}</td>
                  <td className="py-3.5 px-4 text-slate-400">{c.email}</td>
                  <td className="py-3.5 px-4 capitalize">{c.role}</td>
                  <td className="py-3.5 px-4 tabular-nums">{c.ordersCount}</td>
                  <td className="py-3.5 px-4 tabular-nums">{c.libraryCount}</td>
                  <td className="py-3.5 px-4 tabular-nums text-slate-400">
                    {c.createdAt.slice(0, 10)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Banners, Categories & Coupons */}
      {tab === 'marketing' && overview && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Categories */}
          <div className="bg-[#0b0f1e] border border-white/[0.08] rounded-xl p-5 space-y-4">
            <h2 className="text-base font-semibold text-white">Categories</h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await fetch('/api/admin/categories', {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${authToken}`,
                  },
                  body: JSON.stringify({ name: newCategoryName, description: newCategoryDesc }),
                });
                setNewCategoryName('');
                setNewCategoryDesc('');
                await onStoreDataChanged();
              }}
              className="space-y-2"
            >
              <input
                type="text"
                required
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                placeholder="New category name"
                className="w-full bg-[#06070d] border border-white/10 rounded-lg px-3 py-2 text-xs text-white"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-violet-600 hover:bg-violet-500 rounded-lg cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Category</span>
              </button>
            </form>
            <div className="divide-y divide-white/[0.06] text-xs">
              {categories.map((cat) => (
                <div key={cat.id} className="py-2 flex items-center justify-between">
                  <span className="text-slate-200">{cat.name}</span>
                  <button
                    type="button"
                    onClick={async () => {
                      await fetch(`/api/admin/categories/${encodeURIComponent(cat.id)}`, {
                        method: 'DELETE',
                        headers: { Authorization: `Bearer ${authToken}` },
                      });
                      await onStoreDataChanged();
                    }}
                    className="text-slate-500 hover:text-rose-400 cursor-pointer"
                  >
                    Delete
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Promotional Banners */}
          <div className="bg-[#0b0f1e] border border-white/[0.08] rounded-xl p-5 space-y-4">
            <h2 className="text-base font-semibold text-white">Promotional Banners</h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await fetch('/api/admin/banners', {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${authToken}`,
                  },
                  body: JSON.stringify({
                    title: bannerTitle,
                    subtitle: bannerSubtitle,
                    targetGameId: bannerGameId,
                    imageUrl: bannerImage || undefined,
                  }),
                });
                setBannerTitle('');
                setBannerSubtitle('');
                setBannerImage('');
                await onStoreDataChanged();
                await fetchOverview();
              }}
              className="space-y-2"
            >
              <input
                type="text"
                required
                value={bannerTitle}
                onChange={(e) => setBannerTitle(e.target.value)}
                placeholder="Banner headline"
                className="w-full bg-[#06070d] border border-white/10 rounded-lg px-3 py-2 text-xs text-white"
              />
              <input
                type="text"
                value={bannerSubtitle}
                onChange={(e) => setBannerSubtitle(e.target.value)}
                placeholder="Banner subtitle"
                className="w-full bg-[#06070d] border border-white/10 rounded-lg px-3 py-2 text-xs text-white"
              />
              <select
                value={bannerGameId}
                onChange={(e) => setBannerGameId(e.target.value)}
                className="w-full bg-[#06070d] border border-white/10 rounded-lg px-3 py-2 text-xs text-white"
              >
                {games.map((g) => (
                  <option key={g.id} value={g.id}>
                    Target: {g.title}
                  </option>
                ))}
              </select>
              <label className="flex items-center justify-center gap-2 px-3 py-2 text-xs text-slate-300 bg-[#06070d] border border-white/10 rounded-lg cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>{bannerImage ? 'Banner Image Uploaded' : 'Upload Banner Image'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleUploadImage(f, 'banner');
                  }}
                />
              </label>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-violet-600 hover:bg-violet-500 rounded-lg cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create Banner</span>
              </button>
            </form>

            <div className="divide-y divide-white/[0.06] text-xs">
              {overview.banners.map((b) => (
                <div key={b.id} className="py-2.5 flex items-center justify-between gap-2">
                  <span className="text-slate-200 truncate">{b.title}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={async () => {
                        await fetch(`/api/admin/banners/${encodeURIComponent(b.id)}`, {
                          method: 'PATCH',
                          headers: {
                            'Content-Type': 'application/json',
                            Authorization: `Bearer ${authToken}`,
                          },
                          body: JSON.stringify({ active: !b.active }),
                        });
                        await onStoreDataChanged();
                        await fetchOverview();
                      }}
                      className={`cursor-pointer ${b.active ? 'text-emerald-400' : 'text-slate-500'}`}
                    >
                      {b.active ? 'Active' : 'Paused'}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await fetch(`/api/admin/banners/${encodeURIComponent(b.id)}`, {
                          method: 'DELETE',
                          headers: { Authorization: `Bearer ${authToken}` },
                        });
                        await onStoreDataChanged();
                        await fetchOverview();
                      }}
                      className="text-slate-500 hover:text-rose-400 cursor-pointer"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Discount Coupons */}
          <div className="bg-[#0b0f1e] border border-white/[0.08] rounded-xl p-5 space-y-4">
            <h2 className="text-base font-semibold text-white">Discount Coupons</h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await fetch('/api/admin/coupons', {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${authToken}`,
                  },
                  body: JSON.stringify({
                    code: couponCode,
                    discountPercent: Number(couponPercent),
                    minOrderNgn: Number(couponMinNgn),
                  }),
                });
                setCouponCode('');
                await onStoreDataChanged();
                await fetchOverview();
              }}
              className="space-y-2"
            >
              <input
                type="text"
                required
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value)}
                placeholder="Code (e.g. WEEKEND20)"
                className="w-full bg-[#06070d] border border-white/10 rounded-lg px-3 py-2 text-xs text-white uppercase"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min={1}
                  max={95}
                  value={couponPercent}
                  onChange={(e) => setCouponPercent(e.target.value)}
                  placeholder="%"
                  className="w-full bg-[#06070d] border border-white/10 rounded-lg px-3 py-2 text-xs text-white"
                />
                <input
                  type="number"
                  min={0}
                  value={couponMinNgn}
                  onChange={(e) => setCouponMinNgn(e.target.value)}
                  placeholder="Min ₦"
                  className="w-full bg-[#06070d] border border-white/10 rounded-lg px-3 py-2 text-xs text-white"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-violet-600 hover:bg-violet-500 rounded-lg cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Coupon</span>
              </button>
            </form>

            <div className="divide-y divide-white/[0.06] text-xs">
              {overview.coupons.map((c) => (
                <div key={c.code} className="py-2.5 flex items-center justify-between">
                  <span className="font-mono text-slate-200">
                    {c.code} ({c.discountPercent}% off)
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      await fetch(`/api/admin/coupons/${encodeURIComponent(c.code)}`, {
                        method: 'DELETE',
                        headers: { Authorization: `Bearer ${authToken}` },
                      });
                      await onStoreDataChanged();
                      await fetchOverview();
                    }}
                    className="text-slate-500 hover:text-rose-400 cursor-pointer"
                  >
                    Delete
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Support Tickets */}
      {tab === 'support' && overview && (
        <div className="space-y-3">
          {overview.supportTickets.length === 0 ? (
            <div className="bg-[#0b0f1e] border border-white/[0.08] rounded-xl p-8 text-center text-sm text-slate-400">
              No customer support inquiries submitted yet.
            </div>
          ) : (
            overview.supportTickets.map((t) => (
              <div
                key={t.id}
                className="bg-[#0b0f1e] border border-white/[0.08] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <p className="text-xs text-slate-400">
                    <span className="font-mono text-violet-300">{t.id}</span> · {t.name} ({t.email})
                    {t.orderReference ? ` · Order ${t.orderReference}` : ''}
                  </p>
                  <p className="text-sm font-semibold text-white">{t.subject}</p>
                  <p className="text-xs text-slate-300">{t.message}</p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await fetch(`/api/admin/support/${encodeURIComponent(t.id)}`, {
                      method: 'PATCH',
                      headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${authToken}`,
                      },
                      body: JSON.stringify({
                        status: t.status === 'open' ? 'resolved' : 'open',
                      }),
                    });
                    await fetchOverview();
                  }}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border shrink-0 cursor-pointer ${
                    t.status === 'resolved'
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                      : 'border-amber-500/40 bg-amber-500/10 text-amber-200'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t.status === 'resolved' ? 'Resolved' : 'Mark Resolved'}</span>
                </button>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
