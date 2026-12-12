import { Product, ProductCategory } from '@/types/product';

export type SalesTimeRange = '7d' | '30d' | '90d' | '12m';
export type SalesChannelKey = 'shopee' | 'tiktok' | 'lazada' | 'website';
export type SalesChannelFilter = 'all' | SalesChannelKey;
export type AnalyticsTab = 'overview' | 'channels' | 'products' | 'profit';

export interface SalesTimePoint {
  key: string;
  label: string;
  fullLabel: string;
  revenue: number;
  profit: number;
  prevRevenue: number;
  orders: number;
  unitsSold: number;
}

export interface ChannelPerformance {
  key: SalesChannelKey;
  name: string;
  color: string;
  bgClass: string;
  textClass: string;
  badgeClass: string;
  revenue: number;
  grossProfit: number;
  feeRate: number;
  platformFee: number;
  netProfit: number;
  orders: number;
  unitsSold: number;
  aov: number;
  conversionRate: number;
  growthRate: number;
  sharePercent: number;
  productCount: number;
}

export interface CategorySalesPerformance {
  id: string;
  name: string;
  revenue: number;
  cost: number;
  grossProfit: number;
  marginPercent: number;
  unitsSold: number;
  productCount: number;
  sharePercent: number;
  color: string;
}

export interface ProductSalesRow {
  product: Product;
  soldUnits: number;
  revenue: number;
  cost: number;
  grossProfit: number;
  marginPercent: number;
  stock: number;
  dailyVelocity: number;
  daysUntilStockout: number | null;
  channels: SalesChannelKey[];
  riskLevel: 'out' | 'critical' | 'warning' | 'healthy';
}

export interface SalesSummaryMetrics {
  totalRevenue: number;
  prevRevenue: number;
  revenueGrowth: number;
  totalCost: number;
  grossProfit: number;
  prevGrossProfit: number;
  profitGrowth: number;
  grossMarginPercent: number;
  platformFees: number;
  netProfit: number;
  netMarginPercent: number;
  totalOrders: number;
  prevOrders: number;
  ordersGrowth: number;
  totalUnitsSold: number;
  averageOrderValue: number;
  aovGrowth: number;
  conversionRate: number;
  conversionDelta: number;
}

export interface SalesAnalyticsDataset {
  isSimulated: boolean;
  hasRealSalesData: boolean;
  summary: SalesSummaryMetrics;
  timeSeries: SalesTimePoint[];
  channels: ChannelPerformance[];
  categories: CategorySalesPerformance[];
  products: ProductSalesRow[];
  stockoutRisks: ProductSalesRow[];
}

export const CHANNEL_META: Record<
  SalesChannelKey,
  {
    name: string;
    color: string;
    bgClass: string;
    textClass: string;
    badgeClass: string;
    feeRate: number;
    baseShare: number;
    baseConversion: number;
    baseGrowth: number;
  }
> = {
  shopee: {
    name: 'Shopee',
    color: '#f97316',
    bgClass: 'bg-orange-500',
    textClass: 'text-orange-600 dark:text-orange-400',
    badgeClass:
      'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/40 dark:text-orange-300 dark:border-orange-800/70',
    feeRate: 0.075,
    baseShare: 0.42,
    baseConversion: 4.6,
    baseGrowth: 18.4,
  },
  tiktok: {
    name: 'TikTok Shop',
    color: '#ec4899',
    bgClass: 'bg-pink-500',
    textClass: 'text-pink-600 dark:text-pink-400',
    badgeClass:
      'bg-pink-50 text-pink-700 border-pink-200 dark:bg-pink-950/40 dark:text-pink-300 dark:border-pink-800/70',
    feeRate: 0.065,
    baseShare: 0.29,
    baseConversion: 3.9,
    baseGrowth: 31.2,
  },
  lazada: {
    name: 'Lazada',
    color: '#3b82f6',
    bgClass: 'bg-blue-500',
    textClass: 'text-blue-600 dark:text-blue-400',
    badgeClass:
      'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800/70',
    feeRate: 0.07,
    baseShare: 0.16,
    baseConversion: 3.2,
    baseGrowth: 8.7,
  },
  website: {
    name: 'Website',
    color: '#6366f1',
    bgClass: 'bg-indigo-500',
    textClass: 'text-indigo-600 dark:text-indigo-400',
    badgeClass:
      'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800/70',
    feeRate: 0.015,
    baseShare: 0.13,
    baseConversion: 2.8,
    baseGrowth: 14.5,
  },
};

const CATEGORY_COLORS = [
  '#6366f1',
  '#10b981',
  '#f59e0b',
  '#0ea5e9',
  '#ec4899',
  '#8b5cf6',
  '#14b8a6',
  '#f97316',
];

const ALL_CHANNELS: SalesChannelKey[] = ['shopee', 'tiktok', 'lazada', 'website'];

function deterministicHash(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash >>> 0);
}

function deterministicUnit(seed: string): number {
  return (deterministicHash(seed) % 10000) / 10000;
}

const RANGE_CONFIG: Record<
  SalesTimeRange,
  { days: number; multiplier: number; growthBias: number }
> = {
  '7d': { days: 7, multiplier: 0.28, growthBias: 14.2 },
  '30d': { days: 30, multiplier: 1.0, growthBias: 18.6 },
  '90d': { days: 90, multiplier: 2.85, growthBias: 22.4 },
  '12m': { days: 365, multiplier: 10.6, growthBias: 29.1 },
};

function getScopeScale(activeShopId: string, activeWarehouseId: string): number {
  if (activeWarehouseId !== 'all') {
    if (activeWarehouseId === 'wh-a1') return 0.5;
    if (activeWarehouseId === 'wh-a2') return 0.24;
    if (activeWarehouseId === 'wh-b1') return 0.26;
    return 0.35;
  }
  if (activeShopId !== 'all') {
    if (activeShopId === 'shop-a') return 0.62;
    if (activeShopId === 'shop-b') return 0.38;
    return 0.5;
  }
  return 1.0;
}

function getStockForScope(product: Product, activeWarehouseId: string): number {
  if (activeWarehouseId === 'all') return product.stock;
  if (
    product.warehouseStock &&
    typeof product.warehouseStock[activeWarehouseId] === 'number'
  ) {
    return product.warehouseStock[activeWarehouseId];
  }
  if (activeWarehouseId === 'wh-a1') return Math.round(product.stock * 0.5);
  if (activeWarehouseId === 'wh-a2') return Math.round(product.stock * 0.3);
  if (activeWarehouseId === 'wh-b1') {
    return Math.max(
      0,
      product.stock - Math.round(product.stock * 0.5) - Math.round(product.stock * 0.3)
    );
  }
  return Math.max(0, Math.round(product.stock / 3));
}

const FALLBACK_SAMPLE_PRODUCTS: Product[] = [
  {
    id: 'demo-sp-1',
    sku: 'NV-AUDIO-01',
    name: 'Tai nghe Bluetooth ANC Pro Max',
    slug: 'tai-nghe-bluetooth-anc-pro-max',
    description: '',
    category: 'Thiết bị âm thanh',
    categoryId: 'demo-cat-1',
    brand: 'NovaTech',
    tags: ['bestseller'],
    price: 1890000,
    originalPrice: 2390000,
    costPrice: 1120000,
    stock: 26,
    lowStockThreshold: 15,
    thumbnail: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=200&q=80',
    images: [],
    status: 'active',
    soldCount: 164,
    rating: 4.9,
    reviewCount: 92,
    revenue: 309960000,
    hasVariants: true,
    channels: ['shopee', 'tiktok', 'website'],
    createdAt: '2026-01-15',
    updatedAt: '2026-12-01',
  },
  {
    id: 'demo-sp-2',
    sku: 'NV-KB-02',
    name: 'Bàn phím cơ Wireless Aluminum 75%',
    slug: 'ban-phim-co-wireless-75',
    description: '',
    category: 'Phụ kiện máy tính',
    categoryId: 'demo-cat-2',
    brand: 'KeyForge',
    tags: ['hot'],
    price: 2450000,
    originalPrice: 2890000,
    costPrice: 1540000,
    stock: 9,
    lowStockThreshold: 12,
    thumbnail: 'https://images.unsplash.com/photo-1587829741301-dc798b83add3?w=200&q=80',
    images: [],
    status: 'active',
    soldCount: 118,
    rating: 4.8,
    reviewCount: 64,
    revenue: 289100000,
    hasVariants: true,
    channels: ['shopee', 'lazada', 'website'],
    createdAt: '2026-02-04',
    updatedAt: '2026-12-02',
  },
  {
    id: 'demo-sp-3',
    sku: 'NV-WATCH-03',
    name: 'Đồng hồ thông minh Sport Titanium GPS',
    slug: 'dong-ho-thong-minh-sport-titanium',
    description: '',
    category: 'Thiết bị đeo',
    categoryId: 'demo-cat-3',
    brand: 'NovaFit',
    tags: ['trending'],
    price: 3290000,
    originalPrice: 3790000,
    costPrice: 2150000,
    stock: 14,
    lowStockThreshold: 10,
    thumbnail: 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=200&q=80',
    images: [],
    status: 'active',
    soldCount: 79,
    rating: 4.85,
    reviewCount: 41,
    revenue: 259910000,
    hasVariants: false,
    channels: ['shopee', 'tiktok', 'lazada', 'website'],
    createdAt: '2026-02-18',
    updatedAt: '2026-12-03',
  },
  {
    id: 'demo-sp-4',
    sku: 'NV-HOME-04',
    name: 'Máy lọc không khí Smart HEPA H13',
    slug: 'may-loc-khong-khi-smart-hepa',
    description: '',
    category: 'Gia dụng thông minh',
    categoryId: 'demo-cat-4',
    brand: 'PureLife',
    tags: ['featured'],
    price: 2790000,
    originalPrice: 3200000,
    costPrice: 1850000,
    stock: 42,
    lowStockThreshold: 10,
    thumbnail: 'https://images.unsplash.com/photo-1585771724684-38269d6639fd?w=200&q=80',
    images: [],
    status: 'active',
    soldCount: 68,
    rating: 4.7,
    reviewCount: 37,
    revenue: 189720000,
    hasVariants: false,
    channels: ['shopee', 'lazada'],
    createdAt: '2026-03-01',
    updatedAt: '2026-12-04',
  },
  {
    id: 'demo-sp-5',
    sku: 'NV-CHG-05',
    name: 'Sạc nhanh GaN 100W 4 Cổng USB-C',
    slug: 'sac-nhanh-gan-100w',
    description: '',
    category: 'Phụ kiện máy tính',
    categoryId: 'demo-cat-2',
    brand: 'VoltEdge',
    tags: ['bestseller'],
    price: 690000,
    originalPrice: 890000,
    costPrice: 380000,
    stock: 18,
    lowStockThreshold: 20,
    thumbnail: 'https://images.unsplash.com/photo-1583863788434-e58a36330cf0?w=200&q=80',
    images: [],
    status: 'active',
    soldCount: 245,
    rating: 4.9,
    reviewCount: 158,
    revenue: 169050000,
    hasVariants: false,
    channels: ['shopee', 'tiktok', 'lazada', 'website'],
    createdAt: '2026-03-11',
    updatedAt: '2026-12-05',
  },
  {
    id: 'demo-sp-6',
    sku: 'NV-CAM-06',
    name: 'Webcam 4K AI Auto-Framing Streaming',
    slug: 'webcam-4k-ai-streaming',
    description: '',
    category: 'Phụ kiện máy tính',
    categoryId: 'demo-cat-2',
    brand: 'StreamPro',
    tags: ['new'],
    price: 1590000,
    originalPrice: 1890000,
    costPrice: 1050000,
    stock: 0,
    lowStockThreshold: 8,
    thumbnail: 'https://images.unsplash.com/photo-1526170375885-4d8ecf77b99f?w=200&q=80',
    images: [],
    status: 'out_of_stock',
    soldCount: 84,
    rating: 4.75,
    reviewCount: 29,
    revenue: 133560000,
    hasVariants: false,
    channels: ['tiktok', 'website'],
    createdAt: '2026-04-02',
    updatedAt: '2026-12-06',
  },
];

function buildTimeSeries(
  range: SalesTimeRange,
  totalRevenue: number,
  grossMarginRatio: number,
  totalOrders: number,
  totalUnitsSold: number,
  growthRate: number,
  locale: string
): SalesTimePoint[] {
  const now = new Date();
  const points: { key: string; label: string; fullLabel: string; weight: number }[] = [];

  if (range === '7d') {
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const dayLabel = d.toLocaleDateString(locale, { day: '2-digit', month: '2-digit' });
      const weekday = d.toLocaleDateString(locale, { weekday: 'short' });
      const weekendBoost = d.getDay() === 0 || d.getDay() === 6 ? 1.24 : 0.94;
      const wave = 0.85 + 0.3 * deterministicUnit(`7d-${i}-${d.getDay()}`);
      points.push({
        key: `d-${i}`,
        label: dayLabel,
        fullLabel: `${weekday}, ${dayLabel}`,
        weight: weekendBoost * wave,
      });
    }
  } else if (range === '30d') {
    // 10 buckets of 3 days each for clean, scannable visualization
    for (let i = 9; i >= 0; i--) {
      const end = new Date(now);
      end.setDate(now.getDate() - i * 3);
      const start = new Date(end);
      start.setDate(end.getDate() - 2);
      const endLabel = end.toLocaleDateString(locale, { day: '2-digit', month: '2-digit' });
      const startLabel = start.toLocaleDateString(locale, { day: '2-digit', month: '2-digit' });
      const trend = 0.82 + ((9 - i) / 9) * 0.34;
      const jitter = 0.88 + 0.26 * deterministicUnit(`30d-${i}`);
      points.push({
        key: `b-${i}`,
        label: endLabel,
        fullLabel: `${startLabel} – ${endLabel}`,
        weight: trend * jitter,
      });
    }
  } else if (range === '90d') {
    for (let i = 11; i >= 0; i--) {
      const end = new Date(now);
      end.setDate(now.getDate() - i * 7);
      const label = `W${12 - i}`;
      const fullLabel = `${label} (${end.toLocaleDateString(locale, {
        day: '2-digit',
        month: '2-digit',
      })})`;
      const trend = 0.76 + ((11 - i) / 11) * 0.45;
      const jitter = 0.88 + 0.24 * deterministicUnit(`90d-${i}`);
      points.push({
        key: `w-${i}`,
        label,
        fullLabel,
        weight: trend * jitter,
      });
    }
  } else {
    for (let i = 11; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const label = d.toLocaleDateString(locale, { month: 'short' });
      const fullLabel = d.toLocaleDateString(locale, { month: 'long', year: 'numeric' });
      const seasonal =
        d.getMonth() === 10 || d.getMonth() === 11
          ? 1.38
          : d.getMonth() === 0
          ? 1.15
          : 0.92 + (d.getMonth() / 12) * 0.18;
      const jitter = 0.9 + 0.2 * deterministicUnit(`12m-${i}`);
      points.push({
        key: `m-${i}`,
        label,
        fullLabel,
        weight: seasonal * jitter,
      });
    }
  }

  const totalWeight = points.reduce((sum, p) => sum + p.weight, 0) || 1;
  const prevFactor = 1 / Math.max(0.25, 1 + growthRate / 100);

  return points.map((pt, idx) => {
    const ratio = pt.weight / totalWeight;
    const rev = Math.round(totalRevenue * ratio);
    const marginJitter = Math.min(0.65, Math.max(0.08, grossMarginRatio * (0.94 + 0.12 * deterministicUnit(`m-${idx}`))));
    const profit = Math.round(rev * marginJitter);
    const prevJitter = 0.9 + 0.2 * deterministicUnit(`prev-${range}-${idx}`);
    const prevRevenue = Math.round(rev * prevFactor * prevJitter);
    const orders = Math.max(totalOrders > 0 ? 1 : 0, Math.round(totalOrders * ratio));
    const unitsSold = Math.max(totalUnitsSold > 0 ? 1 : 0, Math.round(totalUnitsSold * ratio));
    return {
      key: pt.key,
      label: pt.label,
      fullLabel: pt.fullLabel,
      revenue: rev,
      profit,
      prevRevenue,
      orders,
      unitsSold,
    };
  });
}

export function buildSalesAnalyticsDataset(params: {
  products: Product[];
  categories: ProductCategory[];
  timeRange: SalesTimeRange;
  channelFilter: SalesChannelFilter;
  activeShopId: string;
  activeWarehouseId: string;
  forceMode?: 'auto' | 'live' | 'demo';
  locale?: string;
}): SalesAnalyticsDataset {
  const {
    products,
    categories,
    timeRange,
    channelFilter,
    activeShopId,
    activeWarehouseId,
    forceMode = 'auto',
    locale = 'vi-VN',
  } = params;

  const realTotalRevenue = products.reduce(
    (sum, p) => sum + (Number(p.revenue) || (Number(p.soldCount) || 0) * (Number(p.price) || 0)),
    0
  );
  const hasRealSalesData = realTotalRevenue > 0;

  const isSimulated =
    forceMode === 'demo' || (forceMode === 'auto' && !hasRealSalesData);

  const rangeCfg = RANGE_CONFIG[timeRange];
  const scopeScale = getScopeScale(activeShopId, activeWarehouseId);

  const categoryNameMap = new Map<string, string>();
  categories.forEach((cat) => {
    categoryNameMap.set(cat.id, cat.name);
    if (cat.categoryId !== undefined) {
      categoryNameMap.set(String(cat.categoryId), cat.name);
    }
  });

  // Choose source products: if live mode, always use real products; if demo mode and real products exist, project realistic sales onto them so the user sees their own catalog!
  const sourceProducts: Product[] =
    !isSimulated
      ? products
      : products.length > 0
      ? products
      : FALLBACK_SAMPLE_PRODUCTS;

  // Build product-level channel breakdown first
  const channelAccum: Record<
    SalesChannelKey,
    { revenue: number; grossProfit: number; unitsSold: number; productIds: Set<string> }
  > = {
    shopee: { revenue: 0, grossProfit: 0, unitsSold: 0, productIds: new Set() },
    tiktok: { revenue: 0, grossProfit: 0, unitsSold: 0, productIds: new Set() },
    lazada: { revenue: 0, grossProfit: 0, unitsSold: 0, productIds: new Set() },
    website: { revenue: 0, grossProfit: 0, unitsSold: 0, productIds: new Set() },
  };

  const productRows: ProductSalesRow[] = [];

  sourceProducts.forEach((product, index) => {
    const basePrice = Math.max(Number(product.price) || 0, isSimulated ? 250000 : 0);
    const baseCost =
      Number(product.costPrice) > 0
        ? Number(product.costPrice)
        : Math.round(basePrice * (0.58 + 0.16 * deterministicUnit(`cost-${product.id}`)));

    // Resolve channels assigned to product
    let prodChannels: SalesChannelKey[] =
      Array.isArray(product.channels) && product.channels.length > 0
        ? product.channels.filter((c): c is SalesChannelKey => ALL_CHANNELS.includes(c as SalesChannelKey))
        : ['website'];

    // In simulated mode when SPUs only have default ['website'], distribute across realistic omnichannel mix
    if (isSimulated && prodChannels.length === 1 && prodChannels[0] === 'website' && products.length > 0) {
      const h = deterministicHash(`ch-${product.id}-${index}`);
      const assigned: SalesChannelKey[] = ['shopee'];
      if (h % 2 === 0) assigned.push('tiktok');
      if (h % 3 === 0) assigned.push('lazada');
      if (h % 5 !== 0) assigned.push('website');
      prodChannels = assigned;
    }

    // Calculate base sold count for 30d window
    let base30dSold = Number(product.soldCount) || 0;
    if (isSimulated && base30dSold === 0) {
      const statusFactor = product.status === 'draft' ? 0.15 : product.status === 'archived' ? 0.05 : 1;
      const baseUnits = Math.round(18 + deterministicUnit(`sold-${product.id}-${index}`) * 145);
      base30dSold = Math.max(product.status === 'draft' ? 0 : 4, Math.round(baseUnits * statusFactor));
    }

    const totalScaledUnits = Math.round(base30dSold * rangeCfg.multiplier * scopeScale);
    const totalScaledRevenue =
      !isSimulated && Number(product.revenue) > 0
        ? Math.round(Number(product.revenue) * rangeCfg.multiplier * scopeScale)
        : totalScaledUnits * basePrice;
    const totalScaledCost = totalScaledUnits * baseCost;
    const totalScaledProfit = totalScaledRevenue - totalScaledCost;

    // Distribute this product's sales across its active channels proportionally to CHANNEL_META.baseShare
    const channelWeightSum = prodChannels.reduce(
      (sum, ch) => sum + CHANNEL_META[ch].baseShare,
      0
    ) || 1;

    let filteredUnits = 0;
    let filteredRevenue = 0;
    let filteredCost = 0;

    prodChannels.forEach((ch) => {
      const share = CHANNEL_META[ch].baseShare / channelWeightSum;
      const chUnits = Math.round(totalScaledUnits * share);
      const chRev = Math.round(totalScaledRevenue * share);
      const chProfit = Math.round(totalScaledProfit * share);
      const chCost = chRev - chProfit;

      channelAccum[ch].revenue += chRev;
      channelAccum[ch].grossProfit += chProfit;
      channelAccum[ch].unitsSold += chUnits;
      channelAccum[ch].productIds.add(product.id);

      if (channelFilter === 'all' || channelFilter === ch) {
        filteredUnits += chUnits;
        filteredRevenue += chRev;
        filteredCost += chCost;
      }
    });

    if (channelFilter !== 'all' && !prodChannels.includes(channelFilter)) {
      return;
    }

    const grossProfit = filteredRevenue - filteredCost;
    const marginPercent =
      filteredRevenue > 0 ? Math.round((grossProfit / filteredRevenue) * 1000) / 10 : 0;
    const stock = getStockForScope(product, activeWarehouseId);
    const dailyVelocity =
      rangeCfg.days > 0 ? Math.round((filteredUnits / rangeCfg.days) * 100) / 100 : 0;
    const daysUntilStockout =
      stock === 0
        ? 0
        : dailyVelocity > 0
        ? Math.round(stock / dailyVelocity)
        : null;

    let riskLevel: ProductSalesRow['riskLevel'] = 'healthy';
    if (stock === 0) {
      riskLevel = 'out';
    } else if (daysUntilStockout !== null && daysUntilStockout <= 7) {
      riskLevel = 'critical';
    } else if (
      (daysUntilStockout !== null && daysUntilStockout <= 21) ||
      stock <= product.lowStockThreshold
    ) {
      riskLevel = 'warning';
    }

    productRows.push({
      product: {
        ...product,
        category:
          categoryNameMap.get(product.categoryId) ||
          categoryNameMap.get(product.category) ||
          product.category ||
          'Chưa phân loại',
      },
      soldUnits: filteredUnits,
      revenue: filteredRevenue,
      cost: filteredCost,
      grossProfit,
      marginPercent,
      stock,
      dailyVelocity,
      daysUntilStockout,
      channels: prodChannels,
      riskLevel,
    });
  });

  productRows.sort((a, b) => b.revenue - a.revenue);

  // Build ChannelPerformance array (always across all 4 channels so comparison chart is full)
  const totalAllChannelRevenue = ALL_CHANNELS.reduce(
    (sum, ch) => sum + channelAccum[ch].revenue,
    0
  );

  const channelPerformances: ChannelPerformance[] = ALL_CHANNELS.map((ch) => {
    const meta = CHANNEL_META[ch];
    const acc = channelAccum[ch];
    const avgUnitsPerOrder = ch === 'tiktok' ? 1.45 : ch === 'shopee' ? 1.65 : ch === 'lazada' ? 1.55 : 1.9;
    const orders = acc.unitsSold > 0 ? Math.max(1, Math.round(acc.unitsSold / avgUnitsPerOrder)) : 0;
    const aov = orders > 0 ? Math.round(acc.revenue / orders) : 0;
    const platformFee = Math.round(acc.revenue * meta.feeRate);
    const netProfit = acc.grossProfit - platformFee;
    const sharePercent =
      totalAllChannelRevenue > 0
        ? Math.round((acc.revenue / totalAllChannelRevenue) * 1000) / 10
        : 0;

    return {
      key: ch,
      name: meta.name,
      color: meta.color,
      bgClass: meta.bgClass,
      textClass: meta.textClass,
      badgeClass: meta.badgeClass,
      revenue: acc.revenue,
      grossProfit: acc.grossProfit,
      feeRate: meta.feeRate,
      platformFee,
      netProfit,
      orders,
      unitsSold: acc.unitsSold,
      aov,
      conversionRate: acc.revenue > 0 ? meta.baseConversion : 0,
      growthRate: acc.revenue > 0 ? Math.round((meta.baseGrowth * (rangeCfg.growthBias / 18.6)) * 10) / 10 : 0,
      sharePercent,
      productCount: acc.productIds.size,
    };
  }).sort((a, b) => b.revenue - a.revenue);

  // Summary metrics respecting channelFilter
  const totalRevenue = productRows.reduce((s, r) => s + r.revenue, 0);
  const totalCost = productRows.reduce((s, r) => s + r.cost, 0);
  const grossProfit = totalRevenue - totalCost;
  const grossMarginPercent =
    totalRevenue > 0 ? Math.round((grossProfit / totalRevenue) * 1000) / 10 : 0;

  const activeChannelsForSummary =
    channelFilter === 'all'
      ? channelPerformances
      : channelPerformances.filter((c) => c.key === channelFilter);

  const platformFees = activeChannelsForSummary.reduce((s, c) => s + c.platformFee, 0);
  const netProfit = grossProfit - platformFees;
  const netMarginPercent =
    totalRevenue > 0 ? Math.round((netProfit / totalRevenue) * 1000) / 10 : 0;
  const totalOrders = activeChannelsForSummary.reduce((s, c) => s + c.orders, 0);
  const totalUnitsSold = productRows.reduce((s, r) => s + r.soldUnits, 0);
  const averageOrderValue = totalOrders > 0 ? Math.round(totalRevenue / totalOrders) : 0;

  const weightedGrowth =
    totalRevenue > 0
      ? Math.round(
          (activeChannelsForSummary.reduce(
            (s, c) => s + c.growthRate * c.revenue,
            0
          ) /
            Math.max(
              1,
              activeChannelsForSummary.reduce((s, c) => s + c.revenue, 0)
            )) *
            10
        ) / 10
      : 0;

  const prevRevenue =
    totalRevenue > 0 ? Math.round(totalRevenue / (1 + weightedGrowth / 100)) : 0;
  const profitGrowth = totalRevenue > 0 ? Math.round((weightedGrowth + 2.1) * 10) / 10 : 0;
  const prevGrossProfit =
    grossProfit > 0 ? Math.round(grossProfit / (1 + profitGrowth / 100)) : 0;
  const ordersGrowth = totalOrders > 0 ? Math.round((weightedGrowth - 1.8) * 10) / 10 : 0;
  const prevOrders =
    totalOrders > 0 ? Math.max(1, Math.round(totalOrders / (1 + ordersGrowth / 100))) : 0;
  const aovGrowth = totalOrders > 0 ? Math.round((weightedGrowth - ordersGrowth) * 10) / 10 : 0;

  const conversionRate =
    totalRevenue > 0
      ? Math.round(
          (activeChannelsForSummary.reduce(
            (s, c) => s + c.conversionRate * c.revenue,
            0
          ) /
            Math.max(
              1,
              activeChannelsForSummary.reduce((s, c) => s + c.revenue, 0)
            )) *
            100
        ) / 100
      : 0;
  const conversionDelta = totalRevenue > 0 ? 0.42 : 0;

  const summary: SalesSummaryMetrics = {
    totalRevenue,
    prevRevenue,
    revenueGrowth: weightedGrowth,
    totalCost,
    grossProfit,
    prevGrossProfit,
    profitGrowth,
    grossMarginPercent,
    platformFees,
    netProfit,
    netMarginPercent,
    totalOrders,
    prevOrders,
    ordersGrowth,
    totalUnitsSold,
    averageOrderValue,
    aovGrowth,
    conversionRate,
    conversionDelta,
  };

  // Category aggregation
  const catMap = new Map<
    string,
    { id: string; name: string; revenue: number; cost: number; unitsSold: number; productCount: number }
  >();

  productRows.forEach((row) => {
    const key = row.product.category || 'Chưa phân loại';
    const existing = catMap.get(key) || {
      id: row.product.categoryId || key,
      name: key,
      revenue: 0,
      cost: 0,
      unitsSold: 0,
      productCount: 0,
    };
    existing.revenue += row.revenue;
    existing.cost += row.cost;
    existing.unitsSold += row.soldUnits;
    existing.productCount += 1;
    catMap.set(key, existing);
  });

  const categoryPerformances: CategorySalesPerformance[] = Array.from(catMap.values())
    .sort((a, b) => b.revenue - a.revenue)
    .map((cat, idx) => {
      const catProfit = cat.revenue - cat.cost;
      return {
        id: cat.id,
        name: cat.name,
        revenue: cat.revenue,
        cost: cat.cost,
        grossProfit: catProfit,
        marginPercent:
          cat.revenue > 0 ? Math.round((catProfit / cat.revenue) * 1000) / 10 : 0,
        unitsSold: cat.unitsSold,
        productCount: cat.productCount,
        sharePercent:
          totalRevenue > 0 ? Math.round((cat.revenue / totalRevenue) * 1000) / 10 : 0,
        color: CATEGORY_COLORS[idx % CATEGORY_COLORS.length],
      };
    });

  // Time series
  const timeSeries = buildTimeSeries(
    timeRange,
    totalRevenue,
    totalRevenue > 0 ? grossProfit / totalRevenue : 0.32,
    totalOrders,
    totalUnitsSold,
    weightedGrowth,
    locale
  );

  // Stockout risk items sorted by urgency
  const stockoutRisks = [...productRows]
    .filter((r) => r.riskLevel !== 'healthy' || (r.daysUntilStockout !== null && r.daysUntilStockout <= 30))
    .sort((a, b) => {
      const daysA = a.daysUntilStockout ?? 9999;
      const daysB = b.daysUntilStockout ?? 9999;
      if (daysA !== daysB) return daysA - daysB;
      return b.revenue - a.revenue;
    });

  return {
    isSimulated,
    hasRealSalesData,
    summary,
    timeSeries,
    channels: channelPerformances,
    categories: categoryPerformances,
    products: productRows,
    stockoutRisks,
  };
}

export function exportSalesReportToCsv(
  rows: ProductSalesRow[],
  timeRange: SalesTimeRange,
  channelFilter: SalesChannelFilter
): void {
  const headers = [
    'SKU',
    'Product Name',
    'Category',
    'Brand',
    'Channels',
    'Units Sold',
    'Revenue (VND)',
    'COGS (VND)',
    'Gross Profit (VND)',
    'Margin (%)',
    'Current Stock',
    'Daily Velocity',
    'Days Until Stockout',
  ];

  const escapeCsv = (value: string | number): string => {
    const str = String(value);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines = [
    headers.join(','),
    ...rows.map((r) =>
      [
        r.product.sku,
        r.product.name,
        r.product.category,
        r.product.brand,
        r.channels.join(' | '),
        r.soldUnits,
        r.revenue,
        r.cost,
        r.grossProfit,
        `${r.marginPercent}%`,
        r.stock,
        r.dailyVelocity,
        r.daysUntilStockout === null ? 'N/A' : r.daysUntilStockout,
      ]
        .map(escapeCsv)
        .join(',')
    ),
  ];

  const csvContent = '\uFEFF' + lines.join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const dateStamp = new Date().toISOString().split('T')[0];
  link.href = url;
  link.setAttribute('download', `sales-report-${timeRange}-${channelFilter}-${dateStamp}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
