import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  Heart,
  Play,
  ShoppingCart,
  Star,
} from 'lucide-react';
import type { CurrencyCode, Game, Platform, Review, UserPublic } from '../types/store';
import { formatCurrency, getDiscountedNgn } from '../utils/currency';
import { GameArtwork } from './GameArtwork';

interface GameDetailsViewProps {
  game: Game;
  currency: CurrencyCode;
  user: UserPublic | null;
  authToken: string | null;
  isWishlisted: boolean;
  isOwned: boolean;
  onBack: () => void;
  onAddToCart: (game: Game, platform: Platform) => void;
  onBuyNow: (game: Game, platform: Platform) => void;
  onToggleWishlist: (gameId: string) => void;
  onOpenAuth: () => void;
  onDownloadGame: (game: Game) => void;
  onReviewsUpdated: (updatedGame: Game) => void;
}

export function GameDetailsView({
  game,
  currency,
  user,
  authToken,
  isWishlisted,
  isOwned,
  onBack,
  onAddToCart,
  onBuyNow,
  onToggleWishlist,
  onOpenAuth,
  onDownloadGame,
  onReviewsUpdated,
}: GameDetailsViewProps) {
  const [selectedPlatform, setSelectedPlatform] = useState<Platform>(game.platforms[0] || 'PC');
  const [activeMedia, setActiveMedia] = useState<'cover' | 'trailer' | number>('cover');
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loadingReviews, setLoadingReviews] = useState(true);

  const [reviewRating, setReviewRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewError, setReviewError] = useState('');

  useEffect(() => {
    setSelectedPlatform(game.platforms[0] || 'PC');
    setActiveMedia('cover');
    let cancelled = false;
    setLoadingReviews(true);
    fetch(`/api/games/${encodeURIComponent(game.id)}`)
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled && Array.isArray(data.reviews)) {
          setReviews(data.reviews);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingReviews(false);
      });
    return () => {
      cancelled = true;
    };
  }, [game.id, game.platforms]);

  const finalNgn = getDiscountedNgn(game.priceNgn, game.discountPercent);
  const outOfStock = !game.isAvailable || game.stockCount <= 0;
  const mediaGallery = [
    game.coverImage,
    ...game.screenshots.filter((s) => s && s !== game.coverImage),
  ];

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken) {
      onOpenAuth();
      return;
    }
    setReviewError('');
    setSubmittingReview(true);
    try {
      const resp = await fetch(`/api/games/${encodeURIComponent(game.id)}/reviews`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          rating: reviewRating,
          title: reviewTitle,
          comment: reviewComment,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setReviewError(data.error || 'Could not submit review.');
      } else {
        setReviews(data.reviews || []);
        if (data.game) onReviewsUpdated(data.game);
        setReviewTitle('');
        setReviewComment('');
      }
    } catch {
      setReviewError('Network error submitting review.');
    } finally {
      setSubmittingReview(false);
    }
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-8 space-y-12">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 text-sm font-medium text-slate-400 hover:text-white transition-colors cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        <span>Back to Store</span>
      </button>

      {/* Contiguous Purchase Module: Media Gallery Left + Purchase Panel Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 space-y-4">
          <div className="aspect-[16/9] w-full rounded-2xl overflow-hidden border border-white/10 bg-[#0b0f1e]">
            {activeMedia === 'trailer' && game.trailerUrl ? (
              <iframe
                src={game.trailerUrl}
                title={`${game.title} gameplay trailer`}
                className="w-full h-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            ) : (
              <GameArtwork
                src={
                  typeof activeMedia === 'number'
                    ? mediaGallery[activeMedia] || game.coverImage
                    : game.coverImage
                }
                title={game.title}
                genre={game.genre}
              />
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {mediaGallery.map((img, idx) => (
              <button
                key={`${img}-${idx}`}
                type="button"
                onClick={() => setActiveMedia(idx === 0 ? 'cover' : idx)}
                className={`w-24 aspect-[4/3] rounded-lg overflow-hidden border transition-colors cursor-pointer ${
                  (idx === 0 && activeMedia === 'cover') || activeMedia === idx
                    ? 'border-violet-500'
                    : 'border-white/10 opacity-70 hover:opacity-100'
                }`}
              >
                <GameArtwork src={img} title={`${game.title} screenshot ${idx + 1}`} genre={game.genre} />
              </button>
            ))}

            {game.trailerUrl && (
              <button
                type="button"
                onClick={() => setActiveMedia('trailer')}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                  activeMedia === 'trailer'
                    ? 'bg-violet-600/20 border-violet-500 text-white'
                    : 'bg-[#0b0f1e] border-white/10 text-slate-300 hover:text-white'
                }`}
              >
                <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                <span>Gameplay Trailer</span>
              </button>
            )}
          </div>

          {/* Description & Metadata */}
          <div className="pt-6 border-t border-white/[0.08] space-y-4">
            <h2 className="font-display text-xl font-semibold text-white">About This Release</h2>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-[70ch]">
              {game.description}
            </p>

            <dl className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-4 border-t border-white/[0.06] text-sm">
              <div>
                <dt className="text-xs text-slate-400">Developer</dt>
                <dd className="text-slate-100 font-medium mt-0.5">{game.developer}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-400">Publisher</dt>
                <dd className="text-slate-100 font-medium mt-0.5">{game.publisher}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-400">Release Date</dt>
                <dd className="text-slate-100 font-medium mt-0.5 tabular-nums">{game.releaseDate}</dd>
              </div>
            </dl>
          </div>
        </div>

        {/* Sticky Purchase Panel */}
        <aside className="lg:col-span-5 lg:sticky lg:top-24 bg-[#0b0f1e] border border-white/10 rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <span>{game.genre}</span>
              <span aria-hidden="true">·</span>
              <span>{game.downloadInfo.version}</span>
              <span aria-hidden="true">·</span>
              <span className={outOfStock ? 'text-rose-400 font-medium' : 'text-emerald-400 font-medium'}>
                {outOfStock ? 'Out of stock' : `${game.stockCount} licenses available`}
              </span>
            </div>

            <h1 className="font-display text-3xl font-bold text-white text-balance">{game.title}</h1>
            <p className="text-sm text-slate-400">{game.subtitle}</p>

            <div className="flex items-center gap-2 pt-1 text-xs text-slate-300">
              <Star
                className={`w-4 h-4 ${
                  game.reviewCount > 0 ? 'text-amber-400 fill-amber-400' : 'text-slate-600'
                }`}
                aria-hidden="true"
              />
              {game.reviewCount > 0 ? (
                <span className="tabular-nums">
                  {game.ratingAvg.toFixed(1)} average from {game.reviewCount}{' '}
                  {game.reviewCount === 1 ? 'review' : 'reviews'}
                </span>
              ) : (
                <span className="text-slate-400">No customer reviews yet</span>
              )}
            </div>
          </div>

          {/* Platform Selector */}
          <div className="space-y-2">
            <p className="text-xs font-medium text-slate-300">Select Platform</p>
            <div className="flex flex-wrap gap-2">
              {game.platforms.map((platform) => {
                const active = selectedPlatform === platform;
                return (
                  <button
                    key={platform}
                    type="button"
                    onClick={() => setSelectedPlatform(platform)}
                    className={`px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-violet-600/20 border-violet-500 text-white'
                        : 'bg-[#06070d] border-white/10 text-slate-400 hover:text-white'
                    }`}
                  >
                    {platform}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Pricing */}
          <div className="pt-4 border-t border-white/[0.08] flex items-baseline justify-between gap-4">
            <div className="flex items-baseline gap-3">
              <span className="font-display text-3xl font-bold text-white tabular-nums">
                {formatCurrency(finalNgn, currency)}
              </span>
              {game.discountPercent > 0 && game.priceNgn > 0 && (
                <span className="text-sm text-slate-500 line-through tabular-nums">
                  {formatCurrency(game.priceNgn, currency)}
                </span>
              )}
            </div>
            {game.discountPercent > 0 && (
              <span className="text-xs font-semibold text-violet-300 tabular-nums">
                -{game.discountPercent}% Discount
              </span>
            )}
          </div>

          {/* Action Buttons */}
          <div className="space-y-3">
            {isOwned ? (
              <button
                type="button"
                onClick={() => onDownloadGame(game)}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>Download Authorized Package</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={outOfStock}
                  onClick={() => onBuyNow(game, selectedPlatform)}
                  className="w-full px-5 py-3 text-sm font-semibold text-white bg-violet-600 hover:bg-violet-500 disabled:bg-slate-800 disabled:text-slate-500 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer"
                >
                  {outOfStock ? 'Currently Unavailable' : 'Buy Now'}
                </button>

                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    disabled={outOfStock}
                    onClick={() => onAddToCart(game, selectedPlatform)}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#131932] hover:bg-[#1a2242] border border-white/10 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer"
                  >
                    <ShoppingCart className="w-4 h-4" aria-hidden="true" />
                    <span>Add to Cart</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onToggleWishlist(game.id)}
                    className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold border rounded-lg transition-colors cursor-pointer ${
                      isWishlisted
                        ? 'bg-violet-600/20 border-violet-500 text-violet-200'
                        : 'bg-[#06070d] border-white/10 text-slate-300 hover:text-white'
                    }`}
                  >
                    <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-current' : ''}`} />
                    <span>{isWishlisted ? 'Wishlisted' : 'Save to Wishlist'}</span>
                  </button>
                </div>
              </>
            )}

            {game.priceNgn === 0 && !isOwned && (
              <button
                type="button"
                onClick={() => onDownloadGame(game)}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium text-indigo-300 border border-indigo-500/30 bg-indigo-500/10 hover:bg-indigo-500/20 rounded-lg transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Official Open-Source Download</span>
              </button>
            )}
          </div>

          <div className="pt-4 border-t border-white/[0.06] space-y-1.5 text-xs text-slate-400">
            <p className="text-slate-300 font-medium">Delivery & Licensing</p>
            <p>{game.downloadInfo.licenseNotes}</p>
            <p className="tabular-nums">Package size: {game.downloadInfo.fileSize}</p>
          </div>
        </aside>
      </div>

      {/* System Requirements */}
      <section className="space-y-4 pt-6 border-t border-white/[0.08]">
        <h2 className="font-display text-2xl font-bold text-white">System Requirements</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {(['minimum', 'recommended'] as const).map((tier) => {
            const specs = game.systemRequirements[tier];
            return (
              <div
                key={tier}
                className="bg-[#0b0f1e] border border-white/[0.08] rounded-xl p-6 space-y-4"
              >
                <h3 className="text-base font-semibold text-white capitalize">
                  {tier} Specifications
                </h3>
                <dl className="space-y-2.5 text-sm">
                  <div className="flex justify-between gap-4 border-b border-white/[0.05] pb-2">
                    <dt className="text-slate-400">OS</dt>
                    <dd className="text-slate-200 text-right">{specs.os}</dd>
                  </div>
                  <div className="flex justify-between gap-4 border-b border-white/[0.05] pb-2">
                    <dt className="text-slate-400">Processor</dt>
                    <dd className="text-slate-200 text-right">{specs.processor}</dd>
                  </div>
                  <div className="flex justify-between gap-4 border-b border-white/[0.05] pb-2">
                    <dt className="text-slate-400">Memory</dt>
                    <dd className="text-slate-200 text-right">{specs.memory}</dd>
                  </div>
                  <div className="flex justify-between gap-4 border-b border-white/[0.05] pb-2">
                    <dt className="text-slate-400">Graphics</dt>
                    <dd className="text-slate-200 text-right">{specs.graphics}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-slate-400">Storage</dt>
                    <dd className="text-slate-200 text-right">{specs.storage}</dd>
                  </div>
                </dl>
              </div>
            );
          })}
        </div>
      </section>

      {/* Customer Reviews & Rating Submission */}
      <section className="space-y-6 pt-6 border-t border-white/[0.08]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-2xl font-bold text-white">Customer Reviews</h2>
            <p className="text-sm text-slate-400 mt-1">
              Reviews are submitted directly by registered DOMAIN GAMES players.
            </p>
          </div>
          {game.reviewCount > 0 && (
            <p className="text-sm font-semibold text-white tabular-nums">
              {game.ratingAvg.toFixed(1)} / 5.0 ({game.reviewCount} verified submissions)
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Review Form */}
          <form
            onSubmit={handleSubmitReview}
            className="lg:col-span-5 bg-[#0b0f1e] border border-white/[0.08] rounded-xl p-6 space-y-4"
          >
            <h3 className="text-base font-semibold text-white">Write a Review</h3>
            {!user && (
              <p className="text-xs text-slate-400">
                Sign in to publish a rating and review for {game.title}.
              </p>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300">Rating</label>
              <div className="flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setReviewRating(star)}
                    aria-label={`Rate ${star} stars`}
                    className="p-1.5 rounded-md hover:bg-white/[0.06] cursor-pointer"
                  >
                    <Star
                      className={`w-5 h-5 ${
                        star <= reviewRating
                          ? 'text-amber-400 fill-amber-400'
                          : 'text-slate-600'
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="review-title" className="text-xs font-medium text-slate-300">
                Headline
              </label>
              <input
                id="review-title"
                type="text"
                required
                value={reviewTitle}
                onChange={(e) => setReviewTitle(e.target.value)}
                placeholder="Summarize your experience..."
                className="w-full bg-[#06070d] border border-white/10 rounded-lg px-3.5 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-violet-500"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="review-comment" className="text-xs font-medium text-slate-300">
                Review
              </label>
              <textarea
                id="review-comment"
                rows={4}
                required
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder="Share thoughts on gameplay, performance, and platform support..."
                className="w-full bg-[#06070d] border border-white/10 rounded-lg px-3.5 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-violet-500"
              />
            </div>

            {reviewError && <p className="text-xs text-rose-400">{reviewError}</p>}

            <button
              type="submit"
              disabled={submittingReview}
              className="w-full px-4 py-2.5 text-xs font-semibold text-white bg-violet-600 hover:bg-violet-500 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
            >
              {user ? (submittingReview ? 'Submitting...' : 'Submit Review') : 'Sign In to Review'}
            </button>
          </form>

          {/* Reviews List */}
          <div className="lg:col-span-7 space-y-4">
            {loadingReviews ? (
              <p className="text-sm text-slate-400">Loading reviews...</p>
            ) : reviews.length === 0 ? (
              <div className="bg-[#0b0f1e] border border-white/[0.08] rounded-xl p-8 text-center">
                <p className="text-sm text-slate-300">No reviews have been submitted yet.</p>
                <p className="text-xs text-slate-500 mt-1">
                  Be the first player to review {game.title}.
                </p>
              </div>
            ) : (
              reviews.map((rev) => (
                <article
                  key={rev.id}
                  className="bg-[#0b0f1e] border border-white/[0.08] rounded-xl p-5 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs text-slate-400">
                      <span className="font-semibold text-white">{rev.userName}</span>
                      {rev.verifiedOwner && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 text-emerald-400">
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                            Verified Owner
                          </span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{rev.createdAt.slice(0, 10)}</span>
                    </div>

                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Star
                          key={s}
                          className={`w-3.5 h-3.5 ${
                            s <= rev.rating ? 'text-amber-400 fill-amber-400' : 'text-slate-700'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                  <h4 className="text-sm font-semibold text-white">{rev.title}</h4>
                  <p className="text-sm text-slate-300 leading-relaxed">{rev.comment}</p>
                </article>
              ))
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
