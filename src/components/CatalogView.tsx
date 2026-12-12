import { useMemo, useState } from 'react';
import { Search, SlidersHorizontal } from 'lucide-react';
import type { Category, CurrencyCode, Game, Platform } from '../types/store';
import { getDiscountedNgn } from '../utils/currency';
import { GameCard } from './GameCard';

interface CatalogViewProps {
  games: Game[];
  categories: Category[];
  currency: CurrencyCode;
  wishlist: string[];
  ownedGameIds: Set<string>;
  searchQuery: string;
  initialGenre?: string;
  onSearchChange: (q: string) => void;
  onCurrencyChange: (c: CurrencyCode) => void;
  onSelectGame: (gameId: string) => void;
  onAddToCart: (game: Game, platform: Platform) => void;
  onToggleWishlist: (gameId: string) => void;
}

const PLATFORMS: ('All' | Platform)[] = ['All', 'PC', 'PlayStation', 'Xbox', 'Nintendo Switch'];

export function CatalogView({
  games,
  categories,
  currency,
  wishlist,
  ownedGameIds,
  searchQuery,
  initialGenre,
  onSearchChange,
  onCurrencyChange,
  onSelectGame,
  onAddToCart,
  onToggleWishlist,
}: CatalogViewProps) {
  const [genre, setGenre] = useState<string>(initialGenre || 'All');
  const [platform, setPlatform] = useState<'All' | Platform>('All');
  const [priceBand, setPriceBand] = useState<'all' | 'free' | 'under20' | '20to35' | 'over35'>('all');
  const [onlyDiscounted, setOnlyDiscounted] = useState(false);
  const [sortBy, setSortBy] = useState<'popular' | 'newest' | 'priceAsc' | 'priceDesc'>('popular');

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = games.filter((g) => {
      if (q) {
        const matches =
          g.title.toLowerCase().includes(q) ||
          g.subtitle.toLowerCase().includes(q) ||
          g.developer.toLowerCase().includes(q) ||
          g.genre.toLowerCase().includes(q);
        if (!matches) return false;
      }
      if (genre !== 'All' && g.genre !== genre) return false;
      if (platform !== 'All' && !g.platforms.includes(platform)) return false;
      if (onlyDiscounted && g.discountPercent <= 0) return false;

      const finalNgn = getDiscountedNgn(g.priceNgn, g.discountPercent);
      if (priceBand === 'free' && finalNgn !== 0) return false;
      if (priceBand === 'under20' && (finalNgn === 0 || finalNgn >= 20000)) return false;
      if (priceBand === '20to35' && (finalNgn < 20000 || finalNgn > 35000)) return false;
      if (priceBand === 'over35' && finalNgn <= 35000) return false;

      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'newest') return b.releaseDate.localeCompare(a.releaseDate);
      if (sortBy === 'priceAsc') {
        return (
          getDiscountedNgn(a.priceNgn, a.discountPercent) -
          getDiscountedNgn(b.priceNgn, b.discountPercent)
        );
      }
      if (sortBy === 'priceDesc') {
        return (
          getDiscountedNgn(b.priceNgn, b.discountPercent) -
          getDiscountedNgn(a.priceNgn, a.discountPercent)
        );
      }
      // Popularity: real verified sales + real rating + featured order
      const scoreA = a.salesCount * 10 + a.ratingAvg * a.reviewCount;
      const scoreB = b.salesCount * 10 + b.ratingAvg * b.reviewCount;
      return scoreB - scoreA;
    });
  }, [games, searchQuery, genre, platform, priceBand, onlyDiscounted, sortBy]);

  const resetAll = () => {
    setGenre('All');
    setPlatform('All');
    setPriceBand('all');
    setOnlyDiscounted(false);
    setSortBy('popular');
    onSearchChange('');
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-10 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-white">Game Catalog</h1>
          <p className="text-sm text-slate-400 mt-1">
            Filter by genre, platform, price tier, and popularity across all authorized releases.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <select
            aria-label="Display currency"
            value={currency}
            onChange={(e) => onCurrencyChange(e.target.value as CurrencyCode)}
            className="bg-[#0b0f1e] border border-white/10 rounded-lg px-3 py-2 text-xs font-medium text-slate-200 cursor-pointer"
          >
            <option value="NGN">NGN (₦)</option>
            <option value="USD">USD ($)</option>
            <option value="GBP">GBP (£)</option>
            <option value="EUR">EUR (€)</option>
          </select>

          <select
            aria-label="Sort games"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="bg-[#0b0f1e] border border-white/10 rounded-lg px-3 py-2 text-xs font-medium text-slate-200 cursor-pointer"
          >
            <option value="popular">Sort: Popularity</option>
            <option value="newest">Sort: Release Date</option>
            <option value="priceAsc">Price: Low to High</option>
            <option value="priceDesc">Price: High to Low</option>
          </select>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-[#0b0f1e] border border-white/[0.08] rounded-xl p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="relative">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search title or studio..."
              aria-label="Search catalog by title"
              className="w-full bg-[#06070d] border border-white/10 rounded-lg pl-10 pr-4 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-violet-500"
            />
          </div>

          <select
            aria-label="Filter by genre"
            value={genre}
            onChange={(e) => setGenre(e.target.value)}
            className="bg-[#06070d] border border-white/10 rounded-lg px-3.5 py-2 text-sm text-slate-200 focus:outline-none focus:border-violet-500 cursor-pointer"
          >
            <option value="All">All Genres ({categories.length})</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.name}>
                {cat.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by platform"
            value={platform}
            onChange={(e) => setPlatform(e.target.value as 'All' | Platform)}
            className="bg-[#06070d] border border-white/10 rounded-lg px-3.5 py-2 text-sm text-slate-200 focus:outline-none focus:border-violet-500 cursor-pointer"
          >
            {PLATFORMS.map((p) => (
              <option key={p} value={p}>
                {p === 'All' ? 'All Platforms' : p}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by price range"
            value={priceBand}
            onChange={(e) => setPriceBand(e.target.value as typeof priceBand)}
            className="bg-[#06070d] border border-white/10 rounded-lg px-3.5 py-2 text-sm text-slate-200 focus:outline-none focus:border-violet-500 cursor-pointer"
          >
            <option value="all">All Prices</option>
            <option value="free">Free Open-Source</option>
            <option value="under20">Under ₦20,000</option>
            <option value="20to35">₦20,000 – ₦35,000</option>
            <option value="over35">Over ₦35,000</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/[0.06]">
          <div className="flex items-center gap-4">
            <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={onlyDiscounted}
                onChange={(e) => setOnlyDiscounted(e.target.checked)}
                className="rounded border-white/20 bg-[#06070d] text-violet-600 focus:ring-violet-500"
              />
              <span>Discounted deals only</span>
            </label>
            <span className="text-xs text-slate-400 tabular-nums">
              Showing {filtered.length} of {games.length} titles
            </span>
          </div>

          <button
            type="button"
            onClick={resetAll}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reset filters</span>
          </button>
        </div>
      </div>

      {/* Results */}
      {filtered.length === 0 ? (
        <div className="bg-[#0b0f1e] border border-white/[0.08] rounded-xl p-12 text-center space-y-3">
          <p className="text-base font-medium text-white">No games matched those filters</p>
          <p className="text-sm text-slate-400">
            Try clearing your search query or switching to All Platforms.
          </p>
          <button
            type="button"
            onClick={resetAll}
            className="px-4 py-2 text-xs font-semibold text-white bg-violet-600 hover:bg-violet-500 rounded-lg cursor-pointer"
          >
            Clear All Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((game) => (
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
    </div>
  );
}
