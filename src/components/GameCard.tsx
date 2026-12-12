import { Heart, ShoppingCart, Star } from 'lucide-react';
import type { CurrencyCode, Game, Platform } from '../types/store';
import { formatCurrency, getDiscountedNgn } from '../utils/currency';
import { GameArtwork } from './GameArtwork';

interface GameCardProps {
  game: Game;
  currency: CurrencyCode;
  isWishlisted: boolean;
  isOwned: boolean;
  onSelectGame: (gameId: string) => void;
  onAddToCart: (game: Game, platform: Platform) => void;
  onToggleWishlist: (gameId: string) => void;
}

export function GameCard({
  game,
  currency,
  isWishlisted,
  isOwned,
  onSelectGame,
  onAddToCart,
  onToggleWishlist,
}: GameCardProps) {
  const finalNgn = getDiscountedNgn(game.priceNgn, game.discountPercent);
  const outOfStock = !game.isAvailable || game.stockCount <= 0;
  const primaryPlatform = game.platforms[0] || 'PC';
  const releaseYear = game.releaseDate?.slice(0, 4) || '2026';

  return (
    <article className="group bg-[#0b0f1e] border border-white/[0.08] rounded-xl overflow-hidden flex flex-col transition-transform duration-150 hover:-translate-y-0.5 hover:border-violet-500/40">
      <button
        type="button"
        onClick={() => onSelectGame(game.id)}
        className="relative aspect-[4/3] w-full overflow-hidden bg-[#080b16] text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet-500"
      >
        <GameArtwork
          src={game.coverImage}
          title={game.title}
          genre={game.genre}
          className="transition-transform duration-300 group-hover:scale-[1.03]"
        />
        <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#0b0f1e] to-transparent pointer-events-none" />
      </button>

      <div className="p-5 flex-1 flex flex-col justify-between gap-4">
        <div className="space-y-2">
          {/* Unboxed metadata with typographic separators */}
          <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
            <span className="truncate">
              {game.genre}
              <span aria-hidden="true"> · </span>
              {game.platforms.join(', ')}
            </span>
            <span className="shrink-0 tabular-nums">{releaseYear}</span>
          </div>

          <button
            type="button"
            onClick={() => onSelectGame(game.id)}
            className="block text-left w-full cursor-pointer focus-visible:outline-none"
          >
            <h3 className="text-base font-semibold text-white group-hover:text-violet-300 transition-colors truncate">
              {game.title}
            </h3>
            <p className="text-xs text-slate-400 truncate mt-0.5">{game.subtitle}</p>
          </button>

          {/* Honest rating display (never fabricated) */}
          <div className="flex items-center gap-1.5 text-xs text-slate-400 pt-0.5">
            <Star
              className={`w-3.5 h-3.5 ${
                game.reviewCount > 0 ? 'text-amber-400 fill-amber-400' : 'text-slate-600'
              }`}
              aria-hidden="true"
            />
            {game.reviewCount > 0 ? (
              <span className="tabular-nums text-slate-200">
                {game.ratingAvg.toFixed(1)} ({game.reviewCount})
              </span>
            ) : (
              <span>No reviews yet</span>
            )}
            {game.discountPercent > 0 && !outOfStock && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-violet-400 font-medium tabular-nums">
                  Save {game.discountPercent}%
                </span>
              </>
            )}
          </div>
        </div>

        <div className="pt-3 border-t border-white/[0.06] flex items-center justify-between gap-3">
          <div className="min-w-0">
            {outOfStock ? (
              <span className="text-xs font-medium text-rose-400">Out of stock</span>
            ) : (
              <div className="flex items-baseline gap-2">
                <span className="text-[15px] font-semibold text-white tabular-nums">
                  {formatCurrency(finalNgn, currency)}
                </span>
                {game.discountPercent > 0 && game.priceNgn > 0 && (
                  <span className="text-xs text-slate-500 line-through tabular-nums">
                    {formatCurrency(game.priceNgn, currency)}
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onToggleWishlist(game.id)}
              aria-label={isWishlisted ? `Remove ${game.title} from wishlist` : `Save ${game.title} to wishlist`}
              className={`p-2 rounded-lg border transition-colors cursor-pointer ${
                isWishlisted
                  ? 'border-violet-500/60 bg-violet-500/15 text-violet-300'
                  : 'border-white/10 text-slate-400 hover:text-white hover:border-white/25'
              }`}
            >
              <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-current' : ''}`} />
            </button>

            {isOwned ? (
              <button
                type="button"
                onClick={() => onSelectGame(game.id)}
                className="px-3.5 py-2 text-xs font-medium text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-lg hover:bg-emerald-500/20 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                In Library
              </button>
            ) : (
              <button
                type="button"
                disabled={outOfStock}
                onClick={() => onAddToCart(game, primaryPlatform)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-violet-600 hover:bg-violet-500 disabled:bg-slate-800 disabled:text-slate-500 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ShoppingCart className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{outOfStock ? 'Unavailable' : 'Add'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
