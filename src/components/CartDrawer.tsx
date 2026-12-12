import { useState } from 'react';
import { ShoppingBag, Tag, Trash2, X } from 'lucide-react';
import type { CartItem, Coupon, CurrencyCode, Game, Platform } from '../types/store';
import { formatCurrency, getDiscountedNgn } from '../utils/currency';
import { GameArtwork } from './GameArtwork';

interface CartDrawerProps {
  open: boolean;
  cart: CartItem[];
  games: Game[];
  currency: CurrencyCode;
  appliedCoupon: Coupon | null;
  onClose: () => void;
  onRemoveItem: (gameId: string, platform: Platform) => void;
  onCurrencyChange: (c: CurrencyCode) => void;
  onApplyCoupon: (coupon: Coupon | null) => void;
  onProceedToCheckout: () => void;
}

export function CartDrawer({
  open,
  cart,
  games,
  currency,
  appliedCoupon,
  onClose,
  onRemoveItem,
  onCurrencyChange,
  onApplyCoupon,
  onProceedToCheckout,
}: CartDrawerProps) {
  const [couponInput, setCouponInput] = useState(appliedCoupon?.code || '');
  const [couponError, setCouponError] = useState('');
  const [validatingCoupon, setValidatingCoupon] = useState(false);

  if (!open) return null;

  const resolvedItems = cart
    .map((item) => {
      const game = games.find((g) => g.id === item.gameId);
      if (!game) return null;
      const finalNgn = getDiscountedNgn(game.priceNgn, game.discountPercent);
      return { item, game, finalNgn };
    })
    .filter((entry): entry is { item: CartItem; game: Game; finalNgn: number } => entry !== null);

  const subtotalNgn = resolvedItems.reduce((sum, entry) => sum + entry.finalNgn, 0);
  const couponDiscountNgn =
    appliedCoupon && subtotalNgn >= appliedCoupon.minOrderNgn
      ? Math.round((subtotalNgn * appliedCoupon.discountPercent) / 100)
      : 0;
  const totalNgn = Math.max(0, subtotalNgn - couponDiscountNgn);

  const handleValidateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    setCouponError('');
    if (!couponInput.trim()) {
      onApplyCoupon(null);
      return;
    }
    setValidatingCoupon(true);
    try {
      const resp = await fetch('/api/orders/validate-coupon', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: couponInput.trim(), subtotalNgn }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setCouponError(data.error || 'Invalid coupon.');
        onApplyCoupon(null);
      } else {
        onApplyCoupon(data.coupon);
      }
    } catch {
      setCouponError('Could not validate coupon.');
    } finally {
      setValidatingCoupon(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Shopping cart"
        className="w-full max-w-md bg-[#090d1b] border-l border-white/10 h-full flex flex-col justify-between"
      >
        <div className="px-6 py-4 border-b border-white/[0.08] flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-violet-400" aria-hidden="true" />
            <h2 className="font-display text-lg font-bold text-white">
              Shopping Cart ({resolvedItems.length})
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close shopping cart"
            className="p-2 text-slate-400 hover:text-white rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {resolvedItems.length === 0 ? (
            <div className="py-16 text-center space-y-2">
              <p className="text-sm font-medium text-slate-200">Your cart is empty</p>
              <p className="text-xs text-slate-400">
                Add games from the storefront or catalog to proceed to checkout.
              </p>
            </div>
          ) : (
            resolvedItems.map(({ item, game, finalNgn }) => (
              <div
                key={`${item.gameId}-${item.platform}`}
                className="flex items-center gap-4 bg-[#0e1326] border border-white/[0.07] rounded-xl p-3"
              >
                <div className="w-20 aspect-[4/3] rounded-lg overflow-hidden shrink-0">
                  <GameArtwork src={game.coverImage} title={game.title} genre={game.genre} />
                </div>

                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-white truncate">{game.title}</p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {item.platform} · {game.genre}
                  </p>
                  <p className="text-sm font-semibold text-violet-300 mt-1 tabular-nums">
                    {formatCurrency(finalNgn, currency)}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onRemoveItem(item.gameId, item.platform)}
                  aria-label={`Remove ${game.title} from cart`}
                  className="p-2 text-slate-400 hover:text-rose-400 rounded-lg cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))
          )}
        </div>

        {resolvedItems.length > 0 && (
          <div className="p-6 border-t border-white/[0.08] bg-[#070a15] space-y-4">
            {/* Currency selector inside cart */}
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="cart-currency" className="text-slate-400">
                Checkout Currency
              </label>
              <select
                id="cart-currency"
                value={currency}
                onChange={(e) => onCurrencyChange(e.target.value as CurrencyCode)}
                className="bg-[#0e1326] border border-white/10 rounded-lg px-2.5 py-1.5 text-slate-200 cursor-pointer"
              >
                <option value="NGN">NGN (₦)</option>
                <option value="USD">USD ($)</option>
                <option value="GBP">GBP (£)</option>
                <option value="EUR">EUR (€)</option>
              </select>
            </div>

            {/* Coupon Code */}
            <form onSubmit={handleValidateCoupon} className="space-y-2">
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Tag
                    className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value)}
                    placeholder="Coupon code (e.g. VAULT10)"
                    aria-label="Discount coupon code"
                    className="w-full bg-[#0e1326] border border-white/10 rounded-lg pl-9 pr-3 py-2 text-xs text-white placeholder:text-slate-500 uppercase focus:outline-none focus:border-violet-500"
                  />
                </div>
                <button
                  type="submit"
                  disabled={validatingCoupon}
                  className="px-3.5 py-2 text-xs font-medium text-white bg-white/[0.08] hover:bg-white/[0.14] rounded-lg cursor-pointer"
                >
                  {validatingCoupon ? 'Checking...' : 'Apply'}
                </button>
              </div>
              {couponError && <p className="text-xs text-rose-400">{couponError}</p>}
              {appliedCoupon && couponDiscountNgn > 0 && (
                <div className="flex items-center justify-between text-xs text-emerald-400">
                  <span>
                    Coupon {appliedCoupon.code} ({appliedCoupon.discountPercent}% off)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onApplyCoupon(null);
                      setCouponInput('');
                    }}
                    className="text-slate-400 hover:text-white underline cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              )}
            </form>

            {/* Totals */}
            <div className="space-y-1.5 text-sm pt-2 border-t border-white/[0.06]">
              <div className="flex justify-between text-slate-400">
                <span>Subtotal</span>
                <span className="tabular-nums">{formatCurrency(subtotalNgn, currency)}</span>
              </div>
              {couponDiscountNgn > 0 && (
                <div className="flex justify-between text-emerald-400">
                  <span>Coupon Discount</span>
                  <span className="tabular-nums">
                    -{formatCurrency(couponDiscountNgn, currency)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-base font-bold text-white pt-1">
                <span>Total</span>
                <span className="tabular-nums">{formatCurrency(totalNgn, currency)}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={onProceedToCheckout}
              className="w-full px-5 py-3 text-sm font-semibold text-white bg-violet-600 hover:bg-violet-500 rounded-lg transition-colors cursor-pointer"
            >
              Proceed to Checkout
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
