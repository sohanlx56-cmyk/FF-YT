export type GameCategory = 
  | 'all'
  | 'non_root'
  | 'root'
  | 'pc'
  | 'ios'
  | 'services'
  | (string & {});

export interface CategoryConfig {
  id: string;
  label: string;
  labelBn: string;
  icon: 'sparkles' | 'shield' | 'flame' | 'laptop' | 'apple' | 'zap' | 'gamepad' | 'star' | 'cpu';
  visible: boolean;
  order: number;
}

export type PanelStatusType = 'safe' | 'testing' | 'maintenance';

export interface TopUpPackage {
  id: string;
  name: string;
  duration?: string; // e.g. "1 Hour", "2 Hours", "3 Hours", "1 Day", etc.
  basePrice?: number;
  discountPercent?: number;
  originalPrice: number;
  price: number;
  costPrice?: number;
  resellerPrice?: number;
  diamondsOrUnits?: number | string;
  inStock: boolean;
  isHot?: boolean;
  badge?: string;
  description?: string;
  sortOrder?: number;
  availableKeysCount?: number;
  downloadUrl?: string;
  setupGuide?: string;
  fulfillmentMode?: 'local_stock' | 'supplier_api';
  supplierApiId?: string;
  supplierProductCode?: string;
  supplierDurationCode?: string;
}

export interface GameField {
  id: string;
  label: string;
  labelBn?: string;
  placeholder: string;
  type: 'text' | 'number' | 'select';
  required: boolean;
  options?: { label: string; value: string }[];
  helperText?: string;
}

export interface Game {
  id: string;
  slug: string;
  name: string;
  banglaName?: string;
  category: GameCategory;
  categoryLabel: string;
  categoryLabelBn?: string;
  image: string;
  bannerImage: string;
  logoImage?: string;
  description: string;
  descriptionBn?: string;
  isPopular?: boolean;
  isHot?: boolean;
  isFeatured?: boolean;
  isNew?: boolean;
  badge?: string;
  verified?: boolean;
  soldCount?: number;
  deliveryTime: string;
  productType: 'id_topup' | 'voucher' | 'game_key' | 'service';
  panelStatus?: PanelStatusType;
  panelStatusNote?: string;
  panelStatusUpdatedAt?: string;
  downloadUrl?: string;
  setupGuide?: string;
  fields: GameField[];
  packages: TopUpPackage[];
  instructions?: string[];
  instructionsBn?: string[];
}

export type PaymentMethodType = 'wallet' | 'bkash' | 'nagad' | 'payhub' | 'upi' | 'rocket' | 'binance';

export interface PaymentMethodConfig {
  id: PaymentMethodType;
  name: string;
  nameBn: string;
  accountNumber: string;
  accountType: 'Personal' | 'Merchant' | 'UPI' | 'Agent';
  feePercent: number;
  logo: string;
  color: string;
  qrImage?: string;
  enabled: boolean;
  gatewayProvider?: 'payhub';
  inrToBdtRate?: number;
  instructions: string[];
  instructionsBn: string[];
}

export type OrderStatus = 
  | 'Pending'
  | 'Payment Verification'
  | 'Approved'
  | 'Processing'
  | 'Delivered'
  | 'Completed'
  | 'Rejected'
  | 'Cancelled';

export type PaymentStatus = 
  | 'UNPAID'
  | 'VERIFICATION_PENDING'
  | 'APPROVED'
  | 'PAID'
  | 'REJECTED'
  | 'REFUNDED';

export type DeliveryStatus =
  | 'PENDING'
  | 'DELIVERED'
  | 'REJECTED'
  | 'CANCELLED';

export interface Order {
  id: string;
  orderId: string; // e.g. #2XE-9843 or #6832
  clientRequestId?: string;
  userId?: string;
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  gameId: string;
  gameName: string;
  packageId: string;
  packageName: string;
  duration?: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  amountInr?: number;
  currency?: 'BDT' | 'INR';
  payhubOrderId?: string;
  payhubTxnStatus?: string;
  playerId?: string;
  serverId?: string;
  additionalInfo?: Record<string, string>;
  paymentMethod: PaymentMethodType;
  senderPhone?: string;
  transactionReference?: string;
  paymentScreenshot?: string; // Base64 data URL or uploaded image URL
  screenshotName?: string;
  paymentStatus: PaymentStatus;
  deliveryStatus?: DeliveryStatus;
  orderStatus: OrderStatus;
  digitalCode?: string;
  digitalCodes?: string[];
  createdAt: string;
  updatedAt: string;
  approvedAt?: string;
  approvedBy?: string;
  rejectionReason?: string;
  notes?: string;
  couponCode?: string;
  discountAmount?: number;
  fulfillmentMode?: 'local_stock' | 'supplier_api';
  supplierApiId?: string;
  supplierProductCode?: string;
  supplierDurationCode?: string;
  supplierStatus?: 'PENDING' | 'SUCCESS' | 'FAILED';
  supplierError?: string;
}

export interface Deposit {
  id: string;
  depositRef: string;
  userId: string;
  amount: number;
  amountInr?: number;
  currency?: 'BDT' | 'INR';
  payhubOrderId?: string;
  payhubTxnStatus?: string;
  paymentMethod: PaymentMethodType;
  method?: PaymentMethodType;
  senderPhone?: string;
  transactionReference?: string;
  depositScreenshot?: string;
  screenshotUrl?: string;
  status: 'UNPAID' | 'VERIFICATION_PENDING' | 'APPROVED' | 'COMPLETED' | 'REJECTED';
  approved?: boolean;
  credited?: boolean;
  creditedAmount?: number;
  createdAt: string;
  updatedAt?: string;
  verifiedAt?: string;
  verifiedBy?: string;
  rejectionReason?: string;
  bonusAmount?: number;
}

export interface UserProfile {
  id?: string;
  uid: string;
  name: string;
  displayName?: string;
  firstName?: string;
  lastName?: string;
  username?: string;
  email: string;
  phone?: string;
  whatsapp?: string;
  balance: number;
  walletBalance?: number;
  totalOrders: number;
  totalSpent: number;
  rewardPoints?: number;
  referralCode?: string;
  role: 'customer' | 'admin' | 'reseller' | 'user';
  resellerTier?: 'silver' | 'gold' | 'vip';
  resellerDiscountPercent?: number;
  createdAt: string;
  avatar?: string;
  isBanned?: boolean;
  banReason?: string;
  crmTags?: string[];
  crmNotes?: string;
}

export interface KeyStockItem {
  id: string;
  gameId: string;
  packageId: string;
  duration: string;
  keyCode: string;
  status: 'AVAILABLE' | 'DELIVERED';
  orderId?: string;
  customerEmail?: string;
  customerUid?: string;
  hwid?: string;
  hwidLocked?: boolean;
  hwidStatus?: 'UNBOUND' | 'BOUND' | 'BLOCKED';
  boundAt?: string;
  activatedAt?: string;
  expiresAt?: string;
  deliveredAt?: string;
  createdAt: string;
}

export interface KeySlotItem {
  id: string;
  gameId: string;
  packageId: string;
  duration: string;
  status: 'AVAILABLE' | 'DELIVERED';
  claimedByUid?: string;
  orderId?: string;
  deliveredAt?: string;
  createdAt: string;
}

export interface DigitalCodeItem {
  id: string;
  userId?: string;
  gameId?: string;
  packageId?: string;
  orderRef: string;
  gameName: string;
  packageName: string;
  duration?: string;
  price: number;
  date: string;
  code: string;
  status: 'COMPLETED' | 'PENDING';
  telegramGroupUrl?: string;
  hwid?: string;
  hwidLocked?: boolean;
  hwidStatus?: 'UNBOUND' | 'BOUND' | 'BLOCKED';
  boundAt?: string;
  activatedAt?: string;
  expiresAt?: string;
  downloadUrl?: string;
  setupGuide?: string;
}

export interface ReviewItem {
  id: string;
  author: string;
  avatarLetter: string;
  game: string;
  rating: number;
  date: string;
  comment: string;
  verifiedPurchase: boolean;
  status?: 'APPROVED' | 'PENDING' | 'REJECTED';
  proofImageUrl?: string;
  userId?: string;
}

export interface ProofItem {
  id: string;
  title: string;
  productName: string;
  amountLabel?: string;
  paymentMethod?: string;
  imageUrl: string;
  customerName?: string;
  createdAt: string;
}

export interface SupportTicket {
  id: string;
  userId?: string;
  name: string;
  phone: string;
  email: string;
  orderId?: string;
  subject: string;
  message: string;
  status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED';
  reply?: string;
  repliedAt?: string;
  createdAt: string;
}

export interface BannerItem {
  id: string;
  imageUrl: string;
  title: string;
  linkUrl: string;
  active: boolean;
  order: number;
}

export interface NavItemConfig {
  id: string;
  label: string;
  labelBn: string;
  url: string;
  visible: boolean;
  order: number;
}

export interface ThemeSettings {
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  successColor: string;
  bgColor: string;
  surfaceColor: string;
  cardColor: string;
  textColor: string;
  borderColor: string;
  bgMode: 'solid' | 'gradient' | 'image';
  bgGradient: string;
  bgImageUrl: string;
  bgOverlayOpacity: number;
  showGridBg: boolean;
  cardStyle: 'rounded-xl' | 'rounded-2xl' | 'rounded-3xl';
  presetId?: string;
}

export interface DashboardWidgetPrefs {
  revenue: boolean;
  analyticsChart: boolean;
  paymentSplit: boolean;
  lowStockAlerts: boolean;
  pendingQueue: boolean;
  quickLinks: boolean;
  liveFeed: boolean;
}

export interface SectionToggles {
  showNoticeBar: boolean;
  showHeroSlider: boolean;
  showQuickSupportButtons: boolean;
  showTrustPillars: boolean;
  showCategories: boolean;
  showFeaturedCatalog: boolean;
  showSpecialOffers: boolean;
  showHowToOrder: boolean;
  showWhyChooseUs: boolean;
  showReviews: boolean;
  showLiveFeed?: boolean;
  guestBrowseEnabled: boolean;
  featuredSectionTitle: string;
  featuredSectionSubtitle: string;
  specialOffersTitle: string;
  specialOffersSubtitle: string;
  liveFeedTitle?: string;
  dashboardWidgets?: DashboardWidgetPrefs;
}

export interface SiteSettings {
  websiteUrl: string;
  youtubeUrl: string;
  telegramChannelUrl: string;
  telegramContactUrl: string;
  telegramGroupUrl?: string;
  whatsappNumber: string;
  whatsappGroupUrl?: string;
  facebookUrl?: string;
  isMaintenanceMode: boolean;
  maintenanceMessage?: string;
  noticeMarquee: string;
  noticeText?: string;
  noticeTextBn?: string;
  isNoticeActive: boolean;
  seoTitle: string;
  seoDescription: string;
  // Full Branding Customization
  brandPrefix?: string;
  brandHighlight?: string;
  brandBadge?: string;
  brandTagline?: string;
  logoUrl?: string;
  welcomeBannerText?: string;
  authSubtitle?: string;
  footerDescription?: string;
  footerDescriptionBn?: string;
  copyrightText?: string;
  heroButtons?: {
    whatsappLabel: string;
    messengerLabel: string;
    messengerUrl: string;
    telegramLabel: string;
  };
  heroBanner?: {
    showHeroBanner: boolean;
    autoSlide?: boolean;
    autoSlideIntervalMs?: number;
    badgeText: string;
    headlinePrefix: string;
    headlineHighlight: string;
    subtitle: string;
    subtitleBn?: string;
    tagsLine: string;
    heroImageUrl: string;
    primaryCtaLabel: string;
    secondaryCtaLabel: string;
    callout1Title: string;
    callout1Sub: string;
    callout2Title: string;
    callout2Sub: string;
  };
  liveTicker?: {
    enabled: boolean;
    includeLiveOrders: boolean;
    customItems: Array<{
      id: string;
      gameName: string;
      duration?: string;
      badgeText: string;
    }>;
  };
  theme?: ThemeSettings;
  sections?: SectionToggles;
  categories?: CategoryConfig[];
  depositBonus?: {
    enabled: boolean;
    bonusPercent: number;
    minAmount: number;
    labelText: string;
  };
  broadcast?: {
    id: string;
    title: string;
    message: string;
    type: 'info' | 'promo' | 'warning';
    active: boolean;
    updatedAt: string;
  };
  preventDuplicateTrx?: boolean;
  lockedAdminOrigin?: string;
  telegramBot: {
    botToken: string;
    chatId: string;
    enabled: boolean;
  };
  banners: BannerItem[];
  navItems: NavItemConfig[];
}

export interface AdminActivityLog {
  id: string;
  adminEmail: string;
  action: string;
  details: string;
  timestamp: string;
}

export interface CouponItem {
  id: string;
  code: string;
  discountPercent: number;
  maxDiscountBdt?: number;
  minOrderAmount?: number;
  usageCount: number;
  active: boolean;
  expiresAt?: string;
}

export interface LiveFeedItem {
  id: string;
  maskedCustomer: string;
  gameName: string;
  packageName: string;
  duration?: string;
  amount: number;
  paymentMethod: PaymentMethodType;
  status: string;
  createdAt: string;
}

export interface ExpenseRecord {
  id: string;
  title: string;
  category: 'stock_purchase' | 'marketing' | 'gateway_fee' | 'hosting' | 'other';
  amount: number;
  note?: string;
  date: string;
  createdBy?: string;
  createdAt: string;
}

export interface CustomPageItem {
  id: string;
  slug: string;
  title: string;
  titleBn?: string;
  content: string;
  category: 'guide' | 'rules' | 'promo' | 'info';
  published: boolean;
  showInFooter?: boolean;
  updatedAt: string;
}

export interface AutomationRule {
  id: string;
  name: string;
  description: string;
  trigger: 'key_stock_zero' | 'low_stock_threshold' | 'vip_spend_threshold' | 'new_order_telegram';
  threshold?: number;
  actionLabel: string;
  enabled: boolean;
  lastTriggeredAt?: string;
}

export interface StaffMember {
  uid: string;
  email: string;
  name: string;
  role: 'super_admin' | 'manager' | 'support';
  permissions: string[];
  active: boolean;
  addedAt: string;
}

export interface LiveChatMessage {
  id: string;
  sender: 'customer' | 'admin';
  senderName: string;
  text: string;
  createdAt: string;
}

export interface LiveChatThread {
  id: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  lastMessage: string;
  status: 'OPEN' | 'RESOLVED';
  unreadAdmin: number;
  updatedAt: string;
}

export interface BackupSnapshot {
  id: string;
  label: string;
  createdBy: string;
  createdAt: string;
  counts: {
    products: number;
    keys: number;
    coupons: number;
    customPages: number;
  };
  payloadJson: string;
}

export type SupplierApiAuthType = 'bearer' | 'header' | 'query' | 'body';

export interface SupplierApiProvider {
  id: string;
  name: string;
  baseUrl: string;
  orderEndpoint: string;
  balanceEndpoint?: string;
  httpMethod: 'POST' | 'GET';
  contentType?: 'json' | 'form'; // 'form' sends application/x-www-form-urlencoded (e.g. licencedashboard.store)
  authType: SupplierApiAuthType;
  authKeyName: string; // e.g. 'Authorization', 'X-API-Token', 'X-API-Key', or 'api_key'
  apiKey?: string; // Stored strictly in admin-only /supplierApis collection or left blank when using apiKeyEnvVar
  apiKeyEnvVar?: string; // Optional server env var name e.g. 'SUPPLIER_REZZ_API_KEY' (recommended)
  maskedKeyPreview?: string;
  requestBodyTemplate: string;
  responseKeyPath: string; // e.g. 'key', 'data.key', 'data.keys.0'
  balancePath?: string; // e.g. 'balance', 'data.balance'
  customHeadersJson?: string;
  enabled: boolean;
  notes?: string;
  lastTestStatus?: 'SUCCESS' | 'FAILED';
  lastTestMessage?: string;
  lastTestedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SupplierApiLog {
  id: string;
  providerId: string;
  providerName: string;
  action: 'TEST' | 'BUY_KEY' | 'BALANCE';
  orderId?: string;
  orderDocId?: string;
  gameId?: string;
  packageId?: string;
  status: 'SUCCESS' | 'FAILED';
  httpStatus?: number;
  latencyMs?: number;
  keysCount?: number;
  errorMessage?: string;
  createdAt: string;
}

