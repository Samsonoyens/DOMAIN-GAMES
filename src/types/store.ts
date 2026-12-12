export type CurrencyCode = 'NGN' | 'USD' | 'GBP' | 'EUR';

export type Platform = 'PC' | 'PlayStation' | 'Xbox' | 'Nintendo Switch';

export type CollectionTag =
  | 'featured'
  | 'newRelease'
  | 'bestSeller'
  | 'discounted'
  | 'trending'
  | 'recommended';

export type PaymentProvider =
  | 'paystack'
  | 'flutterwave'
  | 'card_paystack'
  | 'card_flutterwave'
  | 'free_claim';

export interface SystemSpec {
  os: string;
  processor: string;
  memory: string;
  graphics: string;
  storage: string;
}

export interface Game {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  description: string;
  genre: string;
  platforms: Platform[];
  priceNgn: number;
  discountPercent: number;
  stockCount: number;
  isAvailable: boolean;
  coverImage: string;
  screenshots: string[];
  trailerUrl: string;
  developer: string;
  publisher: string;
  releaseDate: string;
  systemRequirements: {
    minimum: SystemSpec;
    recommended: SystemSpec;
  };
  collections: CollectionTag[];
  downloadInfo: {
    method: 'direct_archive' | 'authorized_link' | 'license_key';
    authorizedUrl: string;
    fileSize: string;
    version: string;
    licenseNotes: string;
  };
  ratingAvg: number;
  reviewCount: number;
  salesCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
}

export interface PromoBanner {
  id: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  targetGameId: string;
  imageUrl: string;
  active: boolean;
}

export interface Coupon {
  code: string;
  discountPercent: number;
  description: string;
  active: boolean;
  minOrderNgn: number;
}

export interface UserPublic {
  id: string;
  name: string;
  email: string;
  role: 'customer' | 'admin';
  preferredCurrency: CurrencyCode;
  avatarColor: string;
  bio: string;
  createdAt: string;
}

export interface CartItem {
  gameId: string;
  platform: Platform;
  quantity: number;
}

export interface OrderItem {
  gameId: string;
  title: string;
  platform: Platform;
  unitPriceNgn: number;
  discountPercent: number;
  finalPriceNgn: number;
  quantity: number;
  licenseKey?: string;
}

export interface Order {
  id: string;
  reference: string;
  userId: string;
  userEmail: string;
  userName: string;
  items: OrderItem[];
  subtotalNgn: number;
  couponCode: string | null;
  couponDiscountNgn: number;
  totalNgn: number;
  currency: CurrencyCode;
  convertedTotal: number;
  provider: PaymentProvider;
  paymentStatus: 'pending' | 'paid' | 'failed';
  orderStatus: 'awaiting_payment' | 'completed' | 'cancelled';
  gatewayTransactionId: string | null;
  gatewayMessage: string;
  emailNotificationStatus: 'not_sent' | 'sent' | 'provider_unconfigured' | 'failed';
  createdAt: string;
  paidAt: string | null;
}

export interface PaymentRecord {
  id: string;
  orderId: string;
  reference: string;
  userId: string;
  provider: PaymentProvider;
  amountNgn: number;
  currency: CurrencyCode;
  convertedAmount: number;
  status: 'pending' | 'verified' | 'failed';
  gatewayResponseSummary: string;
  createdAt: string;
  verifiedAt: string | null;
}

export interface Review {
  id: string;
  gameId: string;
  userId: string;
  userName: string;
  rating: number;
  title: string;
  comment: string;
  verifiedOwner: boolean;
  createdAt: string;
}

export interface CommunityPost {
  id: string;
  userId: string;
  userName: string;
  gameId: string | null;
  gameTitle: string | null;
  title: string;
  body: string;
  createdAt: string;
}

export interface SupportTicket {
  id: string;
  name: string;
  email: string;
  subject: string;
  orderReference: string;
  message: string;
  status: 'open' | 'resolved';
  createdAt: string;
}

export interface StoreBootstrapPayload {
  games: Game[];
  categories: Category[];
  banners: PromoBanner[];
  coupons: Pick<Coupon, 'code' | 'discountPercent' | 'description' | 'minOrderNgn'>[];
  paymentConfig: {
    paystackConfigured: boolean;
    flutterwaveConfigured: boolean;
    emailConfigured: boolean;
  };
  adminSetupStatus: {
    hasAdmin: boolean;
    usesEnvPasscode: boolean;
  };
}
