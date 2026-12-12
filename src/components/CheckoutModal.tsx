import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Lock,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  CartItem,
  Coupon,
  CurrencyCode,
  Game,
  Order,
  PaymentProvider,
} from '../types/store';
import { formatCurrency, getDiscountedNgn } from '../utils/currency';

interface CheckoutModalProps {
  open: boolean;
  cart: CartItem[];
  games: Game[];
  currency: CurrencyCode;
  appliedCoupon: Coupon | null;
  authToken: string | null;
  paymentConfig: {
    paystackConfigured: boolean;
    flutterwaveConfigured: boolean;
    emailConfigured: boolean;
  };
  onClose: () => void;
  onRequireAuth: () => void;
  onOrderCompleted: (order: Order, accountBundle?: unknown) => void;
}

const PROVIDERS: {
  id: Exclude<PaymentProvider, 'free_claim'>;
  name: string;
  subtitle: string;
  gatewayKey: 'paystack' | 'flutterwave';
}[] = [
  {
    id: 'paystack',
    name: 'Paystack Checkout',
    subtitle: 'Bank Transfer, USSD, Visa, Mastercard, Verve (Naira & USD)',
    gatewayKey: 'paystack',
  },
  {
    id: 'flutterwave',
    name: 'Flutterwave Payments',
    subtitle: 'Multi-currency cards, Naira bank transfer, mobile money',
    gatewayKey: 'flutterwave',
  },
  {
    id: 'card_paystack',
    name: 'Debit / Credit Card (Paystack)',
    subtitle: '3D-Secure card verification via Paystack',
    gatewayKey: 'paystack',
  },
  {
    id: 'card_flutterwave',
    name: 'Debit / Credit Card (Flutterwave)',
    subtitle: 'International Visa, Mastercard & Verve card gateway',
    gatewayKey: 'flutterwave',
  },
];

export function CheckoutModal({
  open,
  cart,
  games,
  currency,
  appliedCoupon,
  authToken,
  paymentConfig,
  onClose,
  onRequireAuth,
  onOrderCompleted,
}: CheckoutModalProps) {
  const [provider, setProvider] = useState<Exclude<PaymentProvider, 'free_claim'>>('paystack');
  const [submitting, setSubmitting] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState('');
  const [pendingOrder, setPendingOrder] = useState<Order | null>(null);
  const [authorizationUrl, setAuthorizationUrl] = useState<string | null>(null);
  const [completedOrder, setCompletedOrder] = useState<Order | null>(null);

  if (!open) return null;

  const items = cart
    .map((c) => {
      const game = games.find((g) => g.id === c.gameId);
      if (!game) return null;
      return { c, game, finalNgn: getDiscountedNgn(game.priceNgn, game.discountPercent) };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const subtotalNgn = items.reduce((sum, x) => sum + x.finalNgn, 0);
  const couponDiscountNgn =
    appliedCoupon && subtotalNgn >= appliedCoupon.minOrderNgn
      ? Math.round((subtotalNgn * appliedCoupon.discountPercent) / 100)
      : 0;
  const totalNgn = Math.max(0, subtotalNgn - couponDiscountNgn);

  const handlePlaceOrder = async () => {
    if (!authToken) {
      onRequireAuth();
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const resp = await fetch('/api/orders/checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          items: cart,
          couponCode: appliedCoupon?.code || null,
          currency,
          provider: totalNgn === 0 ? 'free_claim' : provider,
        }),
      });
      const data = await resp.json();

      if (data.status === 'completed' && data.order) {
        setCompletedOrder(data.order);
        onOrderCompleted(data.order, data.account);
      } else if (data.authorizationUrl && data.order) {
        setPendingOrder(data.order);
        setAuthorizationUrl(data.authorizationUrl);
      } else {
        if (data.order) setPendingOrder(data.order);
        setError(data.error || 'Could not initialize payment gateway.');
      }
    } catch {
      setError('Network error communicating with checkout server.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyPayment = async () => {
    if (!pendingOrder || !authToken) return;
    setError('');
    setVerifying(true);
    try {
      const resp = await fetch('/api/payments/verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          reference: pendingOrder.reference,
          provider: pendingOrder.provider,
        }),
      });
      const data = await resp.json();
      if (!resp.ok || !data.verified) {
        setError(data.error || 'Payment has not been confirmed by the gateway yet.');
      } else {
        setCompletedOrder(data.order);
        setPendingOrder(null);
        setAuthorizationUrl(null);
        onOrderCompleted(data.order, data.account);
      }
    } catch {
      setError('Failed to verify payment status.');
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Secure Checkout"
        className="w-full max-w-xl bg-[#090d1b] border border-white/10 rounded-2xl overflow-hidden max-h-[90vh] flex flex-col"
      >
        <div className="px-6 py-4 border-b border-white/[0.08] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-violet-400" aria-hidden="true" />
            <h2 className="font-display text-lg font-bold text-white">
              {completedOrder ? 'Order Confirmed' : 'Secure Checkout'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close checkout"
            className="p-1.5 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-6">
          {completedOrder ? (
            <div className="space-y-5">
              <div className="flex items-start gap-3 p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30">
                <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                <div className="space-y-1 text-sm">
                  <p className="font-semibold text-white">
                    Payment Verified — Reference {completedOrder.reference}
                  </p>
                  <p className="text-xs text-slate-300">{completedOrder.gatewayMessage}</p>
                  <p className="text-xs text-slate-400">
                    Games and license keys have been added to your Digital Library.
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-medium text-slate-400">Unlocked Licenses</p>
                <div className="divide-y divide-white/[0.06] bg-[#0e1326] border border-white/[0.08] rounded-xl px-4">
                  {completedOrder.items.map((item) => (
                    <div
                      key={`${item.gameId}-${item.platform}`}
                      className="py-3 flex items-center justify-between gap-4"
                    >
                      <div>
                        <p className="text-sm font-medium text-white">{item.title}</p>
                        <p className="text-xs text-slate-400">{item.platform}</p>
                      </div>
                      <code className="font-mono text-xs text-violet-300 bg-[#06070d] px-2.5 py-1 rounded">
                        {item.licenseKey}
                      </code>
                    </div>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="w-full px-5 py-3 text-sm font-semibold text-white bg-violet-600 hover:bg-violet-500 rounded-lg cursor-pointer"
              >
                Done
              </button>
            </div>
          ) : (
            <>
              {/* Order Summary */}
              <div className="bg-[#0e1326] border border-white/[0.08] rounded-xl p-4 space-y-2.5">
                <p className="text-xs font-medium text-slate-400">Order Summary</p>
                {items.map(({ c, game, finalNgn }) => (
                  <div
                    key={`${c.gameId}-${c.platform}`}
                    className="flex items-center justify-between text-sm"
                  >
                    <span className="text-slate-200 truncate pr-4">
                      {game.title} ({c.platform})
                    </span>
                    <span className="text-white font-medium tabular-nums shrink-0">
                      {formatCurrency(finalNgn, currency)}
                    </span>
                  </div>
                ))}
                {couponDiscountNgn > 0 && (
                  <div className="flex items-center justify-between text-xs text-emerald-400 pt-1">
                    <span>Coupon ({appliedCoupon?.code})</span>
                    <span className="tabular-nums">
                      -{formatCurrency(couponDiscountNgn, currency)}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between text-base font-bold text-white pt-2 border-t border-white/[0.08]">
                  <span>Total Due</span>
                  <span className="tabular-nums">{formatCurrency(totalNgn, currency)}</span>
                </div>
              </div>

              {/* Payment Method Selection */}
              {totalNgn > 0 && !pendingOrder && (
                <div className="space-y-3">
                  <p className="text-xs font-medium text-slate-300">Select Payment Gateway</p>
                  <div className="space-y-2">
                    {PROVIDERS.map((p) => {
                      const configured =
                        p.gatewayKey === 'paystack'
                          ? paymentConfig.paystackConfigured
                          : paymentConfig.flutterwaveConfigured;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setProvider(p.id)}
                          className={`w-full text-left p-3.5 rounded-xl border transition-colors flex items-start justify-between gap-3 cursor-pointer ${
                            provider === p.id
                              ? 'bg-violet-600/15 border-violet-500'
                              : 'bg-[#0e1326] border-white/[0.08] hover:border-white/20'
                          }`}
                        >
                          <div className="flex items-start gap-3">
                            <CreditCard
                              className="w-4 h-4 text-violet-400 mt-0.5 shrink-0"
                              aria-hidden="true"
                            />
                            <div>
                              <p className="text-sm font-medium text-white">{p.name}</p>
                              <p className="text-xs text-slate-400 mt-0.5">{p.subtitle}</p>
                            </div>
                          </div>
                          <span
                            className={`text-[11px] font-medium shrink-0 ${
                              configured ? 'text-emerald-400' : 'text-amber-300'
                            }`}
                          >
                            {configured ? 'Gateway Active' : 'Secret Key Required'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Pending Gateway Action */}
              {pendingOrder && (
                <div className="bg-[#0e1326] border border-violet-500/40 rounded-xl p-4 space-y-3">
                  <div className="flex items-start gap-2.5">
                    <ShieldCheck className="w-5 h-5 text-violet-400 shrink-0 mt-0.5" />
                    <div className="space-y-1 text-xs">
                      <p className="text-sm font-semibold text-white">
                        Order Created: {pendingOrder.reference}
                      </p>
                      <p className="text-slate-300">
                        Status remains <strong className="text-amber-300">Pending Payment</strong>{' '}
                        until verified server-side by the payment provider.
                      </p>
                    </div>
                  </div>

                  {authorizationUrl && (
                    <div className="flex flex-wrap gap-3 pt-1">
                      <a
                        href={authorizationUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-violet-600 hover:bg-violet-500 rounded-lg"
                      >
                        <span>Complete Payment on Gateway</span>
                        <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                      </a>
                      <button
                        type="button"
                        disabled={verifying}
                        onClick={handleVerifyPayment}
                        className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 rounded-lg cursor-pointer"
                      >
                        {verifying ? 'Verifying...' : 'Verify Payment Status'}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {error && (
                <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {!pendingOrder && (
                <button
                  type="button"
                  disabled={submitting || items.length === 0}
                  onClick={handlePlaceOrder}
                  className="w-full px-5 py-3 text-sm font-semibold text-white bg-violet-600 hover:bg-violet-500 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                >
                  {!authToken
                    ? 'Sign In to Checkout'
                    : submitting
                      ? 'Initializing Secure Checkout...'
                      : totalNgn === 0
                        ? 'Claim Free Digital Release'
                        : `Pay ${formatCurrency(totalNgn, currency)}`}
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
