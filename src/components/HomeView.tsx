import { useMemo, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight, Search, User } from 'lucide-react';
import type {
  Category,
  CollectionTag,
  CurrencyCode,
  Game,
  Platform,
  PromoBanner,
  UserPublic,
} from '../types/store';
import { formatCurrency, getDiscountedNgn } from '../utils/currency';
import { GameArtwork } from './GameArtwork';
import { GameCard } from './GameCard';
import type { AppView } from './HeaderNav';

interface HomeViewProps {
  games: Game[];
  categories: Category[];
  banners: PromoBanner[];
  currency: CurrencyCode;
  user: UserPublic | null;
  wishlist: string[];
  ownedGameIds: Set<string>;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onCurrencyChange: (c: CurrencyCode) => void;
  onSelectGame: (gameId: string) => void;
  onAddToCart: (game: Game, platform: Platform) => void;
  onToggleWishlist: (gameId: string) => void;
  onNavigate: (view: AppView, categoryFilter?: string) => void;
  onOpenAuth: () => void;
}

const COLLECTION_TABS: { id: CollectionTag; label: string }[] = [
  { id: 'featured', label: 'Featured' },
  { id: 'newRelease', label: 'New Releases' },
  { id: 'bestSeller', label: 'Best Sellers' },
  { id: 'discounted', label: 'Discounted' },
  { id: 'trending', label: 'Trending' },
  { id: 'recommended', label: 'Recommended' },
];

export function HomeView({
  games,
  categories,
  banners,
  currency,
  user,
  wishlist,
  ownedGameIds,
  searchQuery,
  onSearchChange,
  onCurrencyChange,
  onSelectGame,
  onAddToCart,
  onToggleWishlist,
  onNavigate,
  onOpenAuth,
}: HomeViewProps) {
  const [bannerIndex, setBannerIndex] = useState(0);
  const [activeCollection, setActiveCollection] = useState<CollectionTag>('featured');
  const [selectedGenre, setSelectedGenre] = useState<string>('All');

  const safeBannerIndex = banners.length > 0 ? bannerIndex % banners.length : 0;
  const activeBanner = banners[safeBannerIndex];
  const heroGame = useMemo(
    () => games.find((g) => g.id === activeBanner?.targetGameId) || games[0],
    [games, activeBanner]
  );

  const filteredGames = useMemo(() => {
    let list = games.filter((g) => {
      if (selectedGenre !== 'All' && g.genre !== selectedGenre) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          g.title.toLowerCase().includes(q) ||
          g.genre.toLowerCase().includes(q) ||
          g.developer.toLowerCase().includes(q)
        );
      }
      return g.collections.includes(activeCollection);
    });

    if (list.length === 0 && selectedGenre === 'All' && !searchQuery.trim()) {
      list = games.slice(0, 6);
    }
    return list;
  }, [games, selectedGenre, searchQuery, activeCollection]);

  const dailyDeals = useMemo(
    () => games.filter((g) => g.discountPercent > 0 && g.isAvailable && g.stockCount > 0).slice(0, 3),
    [games]
  );

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      onNavigate('catalog');
    }
  };

  return (
    <div className="space-y-12 pb-16">
      {/* Storefront Utility Bar: Search, Currency, Account */}
      <section aria-label="Store controls" className="border-b border-white/[0.06] bg-[#080b16]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-3 flex flex-wrap items-center justify-between gap-4">
          <form onSubmit={handleSearchSubmit} className="relative flex-1 min-w-[220px] max-w-md">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search games by title, genre, or studio..."
              aria-label="Search games"
              className="w-full bg-[#0d1224] border border-white/10 rounded-lg pl-10 pr-4 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-violet-500"
            />
          </form>

          <div className="flex items-center gap-3">
            <label htmlFor="store-currency" className="sr-only">
              Currency
            </label>
            <select
              id="store-currency"
              value={currency}
              onChange={(e) => onCurrencyChange(e.target.value as CurrencyCode)}
              className="bg-[#0d1224] border border-white/10 rounded-lg px-3 py-2 text-xs font-medium text-slate-200 focus:outline-none focus:border-violet-500 cursor-pointer"
            >
              <option value="NGN">NGN (₦)</option>
              <option value="USD">USD ($)</option>
              <option value="GBP">GBP (£)</option>
              <option value="EUR">EUR (€)</option>
            </select>

            {user ? (
              <button
                type="button"
                onClick={() => onNavigate('library')}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-200 bg-[#0d1224] border border-white/10 hover:border-violet-500/50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <User className="w-3.5 h-3.5 text-violet-400" aria-hidden="true" />
                <span>{user.name}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-200 bg-[#0d1224] border border-white/10 hover:border-violet-500/50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <User className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                <span>Sign In</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Section 1: Promotional Hero Banner */}
      {activeBanner && (
        <section className="max-w-[1440px] mx-auto px-4 sm:px-8">
          <div className="relative rounded-2xl overflow-hidden border border-white/10 bg-[#0b0f1e] min-h-[380px] lg:min-h-[480px] flex items-end">
            <div className="absolute inset-0">
              <GameArtwork
                src={activeBanner.imageUrl}
                title={activeBanner.title}
                genre={heroGame?.genre || 'Featured'}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#06070d] via-[#06070d]/65 to-transparent" />
              <div className="absolute inset-0 bg-gradient-to-r from-[#06070d]/95 via-[#06070d]/55 to-transparent" />
            </div>

            <div className="relative z-10 w-full p-6 sm:p-10 lg:p-12 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
              <div className="max-w-2xl space-y-4">
                <p className="text-xs font-medium text-violet-300">
                  Featured Showcase
                  {heroGame ? ` · ${heroGame.genre} · ${heroGame.platforms.join(' / ')}` : ''}
                </p>
                <h1 className="font-display text-3xl sm:text-5xl font-bold text-white leading-[1.1] text-balance">
                  {activeBanner.title}
                </h1>
                <p className="text-sm sm:text-base text-slate-300 max-w-xl leading-relaxed">
                  {activeBanner.subtitle}
                </p>

                <div className="flex flex-wrap items-center gap-4 pt-2">
                  <button
                    type="button"
                    onClick={() => onSelectGame(activeBanner.targetGameId || heroGame?.id || '')}
                    className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-violet-600 hover:bg-violet-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>{activeBanner.ctaLabel}</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>

                  {heroGame && (
                    <div className="flex items-baseline gap-2.5 text-sm">
                      <span className="font-semibold text-white tabular-nums">
                        {formatCurrency(
                          getDiscountedNgn(heroGame.priceNgn, heroGame.discountPercent),
                          currency
                        )}
                      </span>
                      {heroGame.discountPercent > 0 && (
                        <span className="text-xs text-slate-400 line-through tabular-nums">
                          {formatCurrency(heroGame.priceNgn, currency)}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {banners.length > 1 && (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    aria-label="Previous promotional banner"
                    onClick={() =>
                      setBannerIndex((i) => (i - 1 + banners.length) % banners.length)
                    }
                    className="p-2.5 rounded-lg bg-[#0b0f1e]/85 border border-white/15 text-slate-200 hover:text-white cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next promotional banner"
                    onClick={() => setBannerIndex((i) => (i + 1) % banners.length)}
                    className="p-2.5 rounded-lg bg-[#0b0f1e]/85 border border-white/15 text-slate-200 hover:text-white cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Section 2: Curated Collections & 10-Category Browser */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-8 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-white">Storefront Collections</h2>
            <p className="text-sm text-slate-400 mt-1">
              Authorized PC, PlayStation, Xbox, and Nintendo Switch digital releases.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Game collections"
            className="flex flex-wrap items-center gap-1 p-1 bg-[#0b0f1e] border border-white/[0.08] rounded-xl"
          >
            {COLLECTION_TABS.map((tab) => {
              const active = activeCollection === tab.id && selectedGenre === 'All';
              return (
                <button
                  key={tab.id}
                  role="tab"
                  aria-selected={active}
                  type="button"
                  onClick={() => {
                    setSelectedGenre('All');
                    setActiveCollection(tab.id);
                  }}
                  className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-violet-600 text-white'
                      : 'text-slate-400 hover:text-white hover:bg-white/[0.04]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Category Filter Strip */}
        <div className="flex items-center gap-2 overflow-x-auto pb-2">
          <button
            type="button"
            onClick={() => setSelectedGenre('All')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              selectedGenre === 'All'
                ? 'bg-white/10 border-violet-500/60 text-white'
                : 'bg-[#0b0f1e] border-white/[0.08] text-slate-400 hover:text-white'
            }`}
          >
            All Categories
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedGenre(cat.name)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedGenre === cat.name
                  ? 'bg-white/10 border-violet-500/60 text-white'
                  : 'bg-[#0b0f1e] border-white/[0.08] text-slate-400 hover:text-white'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>

        {/* 3-Column Product Grid */}
        {filteredGames.length === 0 ? (
          <div className="bg-[#0b0f1e] border border-white/[0.08] rounded-xl p-10 text-center space-y-3">
            <p className="text-sm text-slate-300">No games match your current filter.</p>
            <button
              type="button"
              onClick={() => {
                setSelectedGenre('All');
                onSearchChange('');
              }}
              className="px-4 py-2 text-xs font-medium text-white bg-violet-600 hover:bg-violet-500 rounded-lg cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredGames.map((game) => (
              <GameCard
                key={game.id}
                game={game}
                currency={currency}
                isWishlisted={wishlist.includes(game.id)}
                isOwned={ownedGameIds.has(game.id)}
                onSelectGame={onSelectGame}
                onAddToCart={onAddToCart}
                onToggleWishlist={onToggleWishlist}
              />
            ))}
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => onNavigate('catalog', selectedGenre !== 'All' ? selectedGenre : undefined)}
            className="inline-flex items-center gap-2 text-sm font-medium text-violet-300 hover:text-white transition-colors cursor-pointer"
          >
            <span>Browse complete catalog ({games.length} titles)</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </section>

      {/* Section 3: Daily Deals & Digital Ecosystem */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
          <div className="bg-[#0b0f1e] border border-white/[0.08] rounded-2xl p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div className="space-y-2">
              <p className="text-xs font-medium text-violet-400">Daily Deals</p>
              <h2 className="font-display text-2xl font-bold text-white">
                Current Verified Price Drops
              </h2>
              <p className="text-sm text-slate-400">
                Save automatically on select PC and console releases. Apply coupon{' '}
                <span className="font-mono text-slate-200">VAULT10</span> at checkout for an extra
                10% off eligible carts over ₦10,000.
              </p>
            </div>

            <div className="divide-y divide-white/[0.06]">
              {dailyDeals.map((deal) => {
                const discounted = getDiscountedNgn(deal.priceNgn, deal.discountPercent);
                return (
                  <button
                    key={deal.id}
                    type="button"
                    onClick={() => onSelectGame(deal.id)}
                    className="w-full py-3.5 flex items-center justify-between gap-4 text-left hover:bg-white/[0.02] transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white truncate">{deal.title}</p>
                      <p className="text-xs text-slate-400 truncate">
                        {deal.genre} · {deal.platforms.join(', ')}
                      </p>
                    </div>
                    <div className="flex items-baseline gap-2.5 shrink-0">
                      <span className="text-xs text-violet-400 font-medium tabular-nums">
                        -{deal.discountPercent}%
                      </span>
                      <span className="text-sm font-semibold text-white tabular-nums">
                        {formatCurrency(discounted, currency)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="bg-[#0b0f1e] border border-white/[0.08] rounded-2xl p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div className="space-y-2">
              <p className="text-xs font-medium text-indigo-400">Library & Community</p>
              <h2 className="font-display text-2xl font-bold text-white">
                Digital Game Library & Player Hub
              </h2>
              <p className="text-sm text-slate-400 leading-relaxed">
                Every verified purchase unlocks instant access to your Digital Library with
                downloadable license manifests, official distributor packages, and order receipts.
                Join fellow players in the community hub to share verified reviews and
                recommendations.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => onNavigate('library')}
                className="px-5 py-2.5 text-sm font-semibold text-white bg-violet-600 hover:bg-violet-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Open Digital Library
              </button>
              <button
                type="button"
                onClick={() => onNavigate('community')}
                className="px-5 py-2.5 text-sm font-medium text-slate-200 bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Visit Gaming Community
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
