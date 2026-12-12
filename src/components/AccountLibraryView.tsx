import { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Download,
  Heart,
  LogOut,
  Package,
  RefreshCw,
  User as UserIcon,
} from 'lucide-react';
import type { CurrencyCode, Game, Order, UserPublic } from '../types/store';
import { formatCurrency } from '../utils/currency';
import { GameArtwork } from './GameArtwork';

export interface LibraryEntry {
  gameId: string;
  platform: string;
  licenseKey: string;
  purchasedAt: string;
  orderId: string;
}

interface AccountLibraryViewProps {
  user: UserPublic | null;
  authToken: string | null;
  games: Game[];
  library: LibraryEntry[];
  orders: Order[];
  wishlist: string[];
  currency: CurrencyCode;
  onOpenAuth: () => void;
  onSignOut: () => void;
  onSelectGame: (gameId: string) => void;
  onDownloadGame: (game: Game) => void;
  onToggleWishlist: (gameId: string) => void;
  onProfileUpdated: (bundle: unknown) => void;
  onVerifyPendingOrder: (order: Order) => Promise<void>;
}

export function AccountLibraryView({
  user,
  authToken,
  games,
  library,
  orders,
  wishlist,
  currency,
  onOpenAuth,
  onSignOut,
  onSelectGame,
  onDownloadGame,
  onToggleWishlist,
  onProfileUpdated,
  onVerifyPendingOrder,
}: AccountLibraryViewProps) {
  const [tab, setTab] = useState<'library' | 'orders' | 'wishlist' | 'profile'>('library');
  const [nameInput, setNameInput] = useState(user?.name || '');
  const [bioInput, setBioInput] = useState(user?.bio || '');
  const [prefCurrency, setPrefCurrency] = useState<CurrencyCode>(user?.preferredCurrency || currency);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState('');
  const [verifyingRef, setVerifyingRef] = useState<string | null>(null);

  if (!user || !authToken) {
    return (
      <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-16">
        <div className="max-w-lg mx-auto bg-[#0b0f1e] border border-white/[0.08] rounded-2xl p-8 text-center space-y-4">
          <h1 className="font-display text-2xl font-bold text-white">
            Your Digital Game Library
          </h1>
          <p className="text-sm text-slate-400">
            Sign in or create an account to access purchased games, legitimate downloads, order
            history, wishlist, and profile settings.
          </p>
          <button
            type="button"
            onClick={onOpenAuth}
            className="px-6 py-3 text-sm font-semibold text-white bg-violet-600 hover:bg-violet-500 rounded-lg cursor-pointer"
          >
            Sign In / Create Account
          </button>
        </div>
      </div>
    );
  }

  const wishlistedGames = games.filter((g) => wishlist.includes(g.id));

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileNotice('');
    try {
      const resp = await fetch('/api/auth/profile', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          name: nameInput,
          bio: bioInput,
          preferredCurrency: prefCurrency,
        }),
      });
      const data = await resp.json();
      if (resp.ok) {
        onProfileUpdated(data);
        setProfileNotice('Profile saved.');
      } else {
        setProfileNotice(data.error || 'Could not update profile.');
      }
    } catch {
      setProfileNotice('Network error saving profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-white/[0.08]">
        <div className="flex items-center gap-4">
          <div
            className="w-12 h-12 rounded-xl flex items-center justify-center text-white font-display font-bold text-lg shrink-0"
            style={{ backgroundColor: user.avatarColor || '#6366F1' }}
          >
            {user.name.slice(0, 1).toUpperCase()}
          </div>
          <div>
            <h1 className="font-display text-2xl font-bold text-white">{user.name}</h1>
            <p className="text-xs text-slate-400">
              {user.email} · {user.role === 'admin' ? 'Administrator' : 'Customer'} ·{' '}
              {library.length} {library.length === 1 ? 'game' : 'games'} owned
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onSignOut}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-300 bg-[#0b0f1e] border border-white/10 hover:text-white rounded-lg cursor-pointer self-start sm:self-auto"
        >
          <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Sign Out</span>
        </button>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1 p-1 bg-[#0b0f1e] border border-white/[0.08] rounded-xl w-fit">
        {(
          [
            { id: 'library', label: `Library (${library.length})` },
            { id: 'orders', label: `Orders (${orders.length})` },
            { id: 'wishlist', label: `Wishlist (${wishlistedGames.length})` },
            { id: 'profile', label: 'Profile' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`px-4 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === item.id
                ? 'bg-violet-600 text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Library Tab */}
      {tab === 'library' && (
        <section className="space-y-4">
          {library.length === 0 ? (
            <div className="bg-[#0b0f1e] border border-white/[0.08] rounded-xl p-10 text-center space-y-2">
              <p className="text-sm font-medium text-white">No purchased games in your library yet</p>
              <p className="text-xs text-slate-400">
                Complete a verified checkout or claim a free open-source release to unlock instant downloads.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {library.map((entry) => {
                const game = games.find((g) => g.id === entry.gameId);
                if (!game) return null;
                return (
                  <article
                    key={`${entry.gameId}-${entry.platform}`}
                    className="bg-[#0b0f1e] border border-white/[0.08] rounded-xl overflow-hidden flex flex-col"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectGame(game.id)}
                      className="aspect-[4/3] w-full overflow-hidden cursor-pointer"
                    >
                      <GameArtwork src={game.coverImage} title={game.title} genre={game.genre} />
                    </button>
                    <div className="p-5 space-y-3 flex-1 flex flex-col justify-between">
                      <div>
                        <p className="text-xs text-slate-400">
                          {entry.platform} · {game.downloadInfo.version}
                        </p>
                        <h3 className="text-base font-semibold text-white mt-0.5">{game.title}</h3>
                        <p className="text-xs text-slate-400 mt-1">
                          License Key:{' '}
                          <code className="font-mono text-violet-300">{entry.licenseKey}</code>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDownloadGame(game)}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg cursor-pointer"
                      >
                        <Download className="w-4 h-4" aria-hidden="true" />
                        <span>Download Authorized Build</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Orders Tab */}
      {tab === 'orders' && (
        <section className="space-y-4">
          {orders.length === 0 ? (
            <div className="bg-[#0b0f1e] border border-white/[0.08] rounded-xl p-10 text-center">
              <p className="text-sm text-slate-300">No orders placed yet.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {orders.map((order) => (
                <div
                  key={order.id}
                  className="bg-[#0b0f1e] border border-white/[0.08] rounded-xl p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <Package className="w-4 h-4 text-violet-400" aria-hidden="true" />
                      <span className="font-mono text-sm font-semibold text-white">
                        {order.reference}
                      </span>
                      <span className="text-xs text-slate-400 tabular-nums">
                        {order.createdAt.slice(0, 10)}
                      </span>
                    </div>

                    <div className="flex items-center gap-3">
                      {order.paymentStatus === 'paid' ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400">
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Paid & Verified</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-300">
                          <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{order.paymentStatus === 'pending' ? 'Pending Verification' : 'Failed / Cancelled'}</span>
                        </span>
                      )}
                      <span className="text-sm font-semibold text-white tabular-nums">
                        {formatCurrency(order.totalNgn, currency)}
                      </span>
                    </div>
                  </div>

                  <p className="text-xs text-slate-400">
                    Provider: {order.provider} · {order.gatewayMessage} · Email receipt:{' '}
                    {order.emailNotificationStatus}
                  </p>

                  <div className="text-xs text-slate-300 space-y-1 pt-2 border-t border-white/[0.06]">
                    {order.items.map((item) => (
                      <div
                        key={`${item.gameId}-${item.platform}`}
                        className="flex justify-between gap-4"
                      >
                        <span>
                          {item.title} ({item.platform})
                        </span>
                        <span className="font-mono text-slate-400">
                          {item.licenseKey || 'Unlocks after verification'}
                        </span>
                      </div>
                    ))}
                  </div>

                  {order.paymentStatus === 'pending' && (
                    <div className="pt-2">
                      <button
                        type="button"
                        disabled={verifyingRef === order.reference}
                        onClick={async () => {
                          setVerifyingRef(order.reference);
                          await onVerifyPendingOrder(order);
                          setVerifyingRef(null);
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-violet-600 hover:bg-violet-500 rounded-lg cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {verifyingRef === order.reference
                            ? 'Verifying with Gateway...'
                            : 'Verify Payment Now'}
                        </span>
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Wishlist Tab */}
      {tab === 'wishlist' && (
        <section className="space-y-4">
          {wishlistedGames.length === 0 ? (
            <div className="bg-[#0b0f1e] border border-white/[0.08] rounded-xl p-10 text-center">
              <p className="text-sm text-slate-300">Your wishlist is empty.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {wishlistedGames.map((game) => (
                <div
                  key={game.id}
                  className="bg-[#0b0f1e] border border-white/[0.08] rounded-xl p-4 flex items-center justify-between gap-4"
                >
                  <button
                    type="button"
                    onClick={() => onSelectGame(game.id)}
                    className="text-left min-w-0 flex-1 cursor-pointer"
                  >
                    <p className="text-sm font-semibold text-white truncate">{game.title}</p>
                    <p className="text-xs text-slate-400">
                      {game.genre} · {formatCurrency(game.priceNgn, currency)}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleWishlist(game.id)}
                    aria-label={`Remove ${game.title} from wishlist`}
                    className="p-2 text-rose-400 hover:bg-white/[0.05] rounded-lg cursor-pointer"
                  >
                    <Heart className="w-4 h-4 fill-current" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Profile Tab */}
      {tab === 'profile' && (
        <form
          onSubmit={handleSaveProfile}
          className="max-w-lg bg-[#0b0f1e] border border-white/[0.08] rounded-xl p-6 space-y-4"
        >
          <div className="flex items-center gap-2 text-white font-semibold">
            <UserIcon className="w-4 h-4 text-violet-400" aria-hidden="true" />
            <h2>Profile Preferences</h2>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="prof-name" className="text-xs font-medium text-slate-300">
              Display Name
            </label>
            <input
              id="prof-name"
              type="text"
              required
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              className="w-full bg-[#06070d] border border-white/10 rounded-lg px-3.5 py-2 text-sm text-white"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="prof-currency" className="text-xs font-medium text-slate-300">
              Preferred Store Currency
            </label>
            <select
              id="prof-currency"
              value={prefCurrency}
              onChange={(e) => setPrefCurrency(e.target.value as CurrencyCode)}
              className="w-full bg-[#06070d] border border-white/10 rounded-lg px-3.5 py-2 text-sm text-white cursor-pointer"
            >
              <option value="NGN">Nigerian Naira (₦)</option>
              <option value="USD">US Dollar ($)</option>
              <option value="GBP">British Pound (£)</option>
              <option value="EUR">Euro (€)</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="prof-bio" className="text-xs font-medium text-slate-300">
              Player Bio
            </label>
            <textarea
              id="prof-bio"
              rows={3}
              value={bioInput}
              onChange={(e) => setBioInput(e.target.value)}
              placeholder="Favorite genres, platforms, or co-op availability..."
              className="w-full bg-[#06070d] border border-white/10 rounded-lg px-3.5 py-2 text-sm text-white"
            />
          </div>

          {profileNotice && <p className="text-xs text-emerald-400">{profileNotice}</p>}

          <button
            type="submit"
            disabled={savingProfile}
            className="px-5 py-2.5 text-xs font-semibold text-white bg-violet-600 hover:bg-violet-500 rounded-lg cursor-pointer"
          >
            {savingProfile ? 'Saving...' : 'Save Profile'}
          </button>
        </form>
      )}
    </div>
  );
}
