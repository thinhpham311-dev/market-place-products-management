'use client';

import { useCallback, useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  Product,
  ProductCategory,
  ProductStatus,
  ProductVariant,
  SpuProductAttributes,
  SpuSkuItem,
  SpuVariationGroup,
} from '@/types/product';
import {
  DEFAULT_SPU_VARIATION_IMAGE,
  EXAMPLE_CREATE_SPU_PAYLOAD,
  buildCreateSpuPayload,
} from '@/services/ProductService';
import { extractIdString, isRecord, safeExtractString } from '@/lib/utils/extract';
import { getApiErrorMessage } from '@/lib/http/handleAxiosError';

export type FormTab = 'basic' | 'media' | 'pricing' | 'variants' | 'inventory' | 'seo';
const VALID_FORM_TABS: FormTab[] = ['basic', 'media', 'pricing', 'variants', 'inventory', 'seo'];

function cleanCategoryListItems(rawList: unknown): string[] {
  if (!Array.isArray(rawList)) return [];
  return rawList
    .map((item) => extractIdString(item) || safeExtractString(item, ''))
    .filter((s): s is string => Boolean(s && s !== '[object Object]'));
}

function generateDefaultSku(): string {
  return `SPU-${Math.floor(1000 + Math.random() * 9000)}`;
}

function generateDefaultBarcode(): string {
  return `893${Math.floor(1000000000 + Math.random() * 9000000000)}`;
}

function getDefaultCategoryId(categories: ProductCategory[]): string {
  const firstActive = categories.find((c) => c.category_active === true) || categories[0];
  return safeExtractString(firstActive?.id, '');
}

function isRealImageUrl(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed || trimmed === 'product_thumb' || trimmed.includes('undefined')) {
    return false;
  }
  return (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('/') ||
    trimmed.startsWith('data:image/')
  );
}

export function useProductForm({
  initialData,
  categories,
  onSave,
  isSubmitting = false,
}: {
  initialData?: Product | null;
  categories: ProductCategory[];
  onSave: (product: Partial<Product>) => void | Promise<void>;
  isSubmitting?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [internalSaving, setInternalSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const isBusy = isSubmitting || internalSaving;

  const tabParam = searchParams.get('tab') as FormTab | null;
  const activeTab: FormTab = tabParam && VALID_FORM_TABS.includes(tabParam) ? tabParam : 'basic';

  const setActiveTab = useCallback(
    (tab: FormTab) => {
      const params = new URLSearchParams(searchParams.toString());
      params.set('tab', tab);
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    },
    [pathname, router, searchParams]
  );

  const activeCategories = useMemo(
    () => categories.filter((c) => c.category_active === true),
    [categories]
  );

  const initialDefaultCatId = getDefaultCategoryId(categories);
  const exampleStockTotal = EXAMPLE_CREATE_SPU_PAYLOAD.sku_list.reduce(
    (sum, item) => sum + item.sku_stock,
    0
  );

  const [name, setName] = useState(
    () => initialData?.name || EXAMPLE_CREATE_SPU_PAYLOAD.product_name
  );
  const [sku, setSku] = useState(() => initialData?.sku || generateDefaultSku());
  const [barcode, setBarcode] = useState(
    () => initialData?.barcode || generateDefaultBarcode()
  );
  const [categoryId, setCategoryId] = useState(
    () => initialData?.categoryId || initialDefaultCatId
  );
  const [brand, setBrand] = useState(
    () =>
      initialData?.product_brand ||
      initialData?.brand ||
      EXAMPLE_CREATE_SPU_PAYLOAD.product_brand
  );
  const [shortDescription, setShortDescription] = useState(
    () =>
      initialData?.shortDescription ??
      (initialData ? '' : 'New Jeans Notification 2 - SPU Product')
  );
  const [description, setDescription] = useState(
    () =>
      initialData?.description ??
      (initialData ? '' : EXAMPLE_CREATE_SPU_PAYLOAD.product_description)
  );
  const [tags, setTags] = useState<string[]>(
    () => initialData?.tags ?? (initialData ? [] : ['Mới', 'SPU'])
  );

  const [thumbnail, setThumbnail] = useState(() =>
    initialData?.thumbnail && isRealImageUrl(initialData.thumbnail)
      ? initialData.thumbnail
      : ''
  );
  const [images, setImages] = useState<string[]>(() =>
    Array.isArray(initialData?.images) ? initialData.images.filter(isRealImageUrl) : []
  );

  const [price, setPrice] = useState<number>(
    () => initialData?.price ?? (initialData ? 0 : EXAMPLE_CREATE_SPU_PAYLOAD.product_price)
  );
  const [originalPrice, setOriginalPrice] = useState<number>(
    () => initialData?.originalPrice ?? (initialData ? 0 : 65)
  );
  const [costPrice, setCostPrice] = useState<number>(
    () => initialData?.costPrice ?? (initialData ? 0 : 35)
  );

  const [stock, setStock] = useState<number>(
    () => initialData?.stock ?? (initialData ? 0 : exampleStockTotal)
  );
  const [lowStockThreshold, setLowStockThreshold] = useState<number>(
    () => initialData?.lowStockThreshold ?? 10
  );
  const [warehouseLocation, setWarehouseLocation] = useState(
    () => initialData?.warehouseLocation ?? (initialData ? '' : 'KHO-HN-A01')
  );
  const [status, setStatus] = useState<ProductStatus>(() => initialData?.status ?? 'active');

  const [hasVariants, setHasVariants] = useState(() => initialData?.hasVariants ?? true);
  const [variantsList, setVariantsList] = useState<ProductVariant[]>(
    () => initialData?.variants ?? []
  );
  const [productCategoryList, setProductCategoryList] = useState<string[]>(() =>
    initialData
      ? cleanCategoryListItems(
          initialData.product_category || EXAMPLE_CREATE_SPU_PAYLOAD.product_category
        )
      : initialDefaultCatId
        ? [initialDefaultCatId]
        : []
  );
  const [productAttributes, setProductAttributes] = useState<SpuProductAttributes>(
    () =>
      initialData?.product_attributes ||
      (initialData
        ? { attribute_id: 200000, attribute_value: [], items: [] }
        : EXAMPLE_CREATE_SPU_PAYLOAD.product_attributes)
  );
  const [productVariations, setProductVariations] = useState<SpuVariationGroup[]>(
    () => initialData?.product_variations || EXAMPLE_CREATE_SPU_PAYLOAD.product_variations
  );
  const [skuList, setSkuList] = useState<SpuSkuItem[]>(
    () => initialData?.sku_list || EXAMPLE_CREATE_SPU_PAYLOAD.sku_list
  );
  const [showJsonPreview, setShowJsonPreview] = useState(false);

  const [channels, setChannels] = useState<('shopee' | 'tiktok' | 'lazada' | 'website')[]>(
    () =>
      initialData?.channels ??
      (initialData ? ['website'] : ['website', 'shopee', 'tiktok'])
  );
  const [seoTitle, setSeoTitle] = useState(() =>
    initialData
      ? initialData.seoTitle || initialData.name || ''
      : EXAMPLE_CREATE_SPU_PAYLOAD.product_name
  );
  const [seoDescription, setSeoDescription] = useState(() =>
    initialData
      ? initialData.seoDescription || initialData.shortDescription || ''
      : 'New Jeans Notification 2'
  );

  const effectiveCategoryId = useMemo(() => {
    if (initialData) return categoryId || categories[0]?.id || '';
    if (activeCategories.length > 0) {
      const existsInActive = activeCategories.some((c) => c.id === categoryId);
      if (!categoryId || !existsInActive) {
        return activeCategories[0].id;
      }
    }
    return categoryId;
  }, [initialData, activeCategories, categories, categoryId]);

  const applyExampleSpuData = useCallback(() => {
    setName(EXAMPLE_CREATE_SPU_PAYLOAD.product_name);
    setSku(generateDefaultSku());
    setBarcode(generateDefaultBarcode());
    const defaultCatId = getDefaultCategoryId(categories);
    setCategoryId(defaultCatId);
    setBrand(EXAMPLE_CREATE_SPU_PAYLOAD.product_brand);
    setShortDescription('New Jeans Notification 2 - SPU Product');
    setDescription(EXAMPLE_CREATE_SPU_PAYLOAD.product_description);
    setTags(['Mới', 'SPU']);
    setThumbnail(DEFAULT_SPU_VARIATION_IMAGE);
    setImages([DEFAULT_SPU_VARIATION_IMAGE]);
    setPrice(EXAMPLE_CREATE_SPU_PAYLOAD.product_price);
    setOriginalPrice(65);
    setCostPrice(35);
    setStock(exampleStockTotal);
    setLowStockThreshold(10);
    setWarehouseLocation('KHO-HN-A01');
    setStatus('active');
    setHasVariants(true);
    setProductCategoryList(defaultCatId ? [defaultCatId] : []);
    setProductAttributes(EXAMPLE_CREATE_SPU_PAYLOAD.product_attributes);
    setProductVariations(EXAMPLE_CREATE_SPU_PAYLOAD.product_variations);
    setSkuList(EXAMPLE_CREATE_SPU_PAYLOAD.sku_list);
    setChannels(['website', 'shopee', 'tiktok']);
    setSeoTitle(EXAMPLE_CREATE_SPU_PAYLOAD.product_name);
    setSeoDescription('New Jeans Notification 2');
  }, [categories, exampleStockTotal]);

  const handleProcessSave = async (targetStatus?: ProductStatus) => {
    if (isBusy) return;
    if (!name.trim()) {
      setFormError('Vui lòng nhập tên sản phẩm trước khi lưu!');
      setActiveTab('basic');
      return;
    }

    setFormError(null);
    const selectedCategory = categories.find((c) => c.id === effectiveCategoryId);
    const finalStatus = targetStatus || status;

    const resolvedName = safeExtractString(name, 'Sản phẩm mới').trim();
    const resolvedCategory = safeExtractString(selectedCategory?.name, 'Khác');
    const resolvedCategoryId = safeExtractString(effectiveCategoryId, 'cat-1');
    const resolvedBrand = safeExtractString(brand, 'NovaShop');

    const cleanCategoryList = cleanCategoryListItems(productCategoryList);
    const finalCategoryList =
      cleanCategoryList.length > 0
        ? cleanCategoryList
        : resolvedCategoryId && resolvedCategoryId !== 'cat-1'
          ? [resolvedCategoryId]
          : [];

    const validGalleryImages = Array.from(
      new Set(images.filter(isRealImageUrl).map((u) => u.trim()))
    );
    const nonPlaceholderGallery = validGalleryImages.filter(
      (u) => u !== DEFAULT_SPU_VARIATION_IMAGE
    );
    const cleanThumb = isRealImageUrl(thumbnail) ? thumbnail.trim() : '';
    const resolvedThumbnail =
      cleanThumb && cleanThumb !== DEFAULT_SPU_VARIATION_IMAGE
        ? cleanThumb
        : nonPlaceholderGallery[0] ||
          cleanThumb ||
          validGalleryImages[0] ||
          DEFAULT_SPU_VARIATION_IMAGE;
    const resolvedImages = Array.from(
      new Set(
        [
          resolvedThumbnail,
          ...(nonPlaceholderGallery.length > 0 ? nonPlaceholderGallery : validGalleryImages),
        ].filter(isRealImageUrl)
      )
    );

    const productPayload: Partial<Product> = {
      ...(initialData ? { id: initialData.id } : {}),
      name: resolvedName,
      sku: sku || `SKU-${Date.now()}`,
      barcode,
      category: resolvedCategory,
      categoryId: resolvedCategoryId,
      brand: resolvedBrand,
      shortDescription: safeExtractString(shortDescription, ''),
      description: safeExtractString(description, ''),
      tags,
      thumbnail: resolvedThumbnail,
      images: resolvedImages.length > 0 ? resolvedImages : [resolvedThumbnail],
      price: Number(price),
      originalPrice: Number(originalPrice) || undefined,
      costPrice: Number(costPrice) || 0,
      stock: Number(stock),
      lowStockThreshold: Number(lowStockThreshold),
      warehouseLocation,
      status: finalStatus,
      publishedAt:
        finalStatus === 'active'
          ? new Date().toISOString().slice(0, 16).replace('T', ' ')
          : initialData?.publishedAt,
      hasVariants,
      variants: hasVariants ? variantsList : undefined,
      variantAttributes: productVariations.map((g) => ({
        name: safeExtractString(g.label, 'Phân loại'),
        values: g.value.map((v) => safeExtractString(v.label || v.value, '')),
      })),
      product_brand: resolvedBrand,
      product_category: finalCategoryList,
      product_attributes: productAttributes,
      product_variations: productVariations,
      sku_list: skuList,
      channels,
      seoTitle: seoTitle || resolvedName,
      seoDescription: seoDescription || shortDescription,
      updatedAt: new Date().toISOString().split('T')[0],
      createdAt: initialData?.createdAt || new Date().toISOString().split('T')[0],
      soldCount: initialData?.soldCount || 0,
      rating: initialData?.rating || 5.0,
      reviewCount: initialData?.reviewCount || 0,
      revenue: initialData?.revenue || 0,
    };

    try {
      setInternalSaving(true);
      await onSave(productPayload);
    } catch (err: unknown) {
      let detailedMsg = getApiErrorMessage(
        err,
        'Không thể lưu sản phẩm qua API /v1/api/product/spu/create. Vui lòng thử lại.'
      );
      if (isRecord(err) && isRecord(err.errors)) {
        const rawMsg =
          typeof err.errors.rawMessage === 'string' ? err.errors.rawMessage.trim() : '';
        const upStatus =
          typeof err.errors.upstreamStatus === 'number'
            ? err.errors.upstreamStatus
            : undefined;
        if (rawMsg) {
          detailedMsg = upStatus ? `[HTTP ${upStatus}] ${rawMsg}` : rawMsg;
        }
      }
      setFormError(detailedMsg);
    } finally {
      setInternalSaving(false);
    }
  };

  const liveSpuPayload = useMemo(
    () =>
      buildCreateSpuPayload({
        name,
        thumbnail,
        images,
        description,
        shortDescription,
        price,
        brand,
        categoryId: effectiveCategoryId,
        product_brand: brand,
        product_category: productCategoryList.filter(
          (c) => Boolean(c && typeof c === 'string' && c !== '[object Object]')
        ),
        product_attributes: productAttributes,
        product_variations: productVariations,
        sku_list: skuList,
        stock,
      }),
    [
      name,
      thumbnail,
      images,
      description,
      shortDescription,
      price,
      brand,
      effectiveCategoryId,
      productCategoryList,
      productAttributes,
      productVariations,
      skuList,
      stock,
    ]
  );

  return {
    isBusy,
    formError,
    activeTab,
    setActiveTab,
    activeCategories,
    effectiveCategoryId,
    name,
    setName,
    sku,
    setSku,
    barcode,
    setBarcode,
    setCategoryId,
    brand,
    setBrand,
    shortDescription,
    setShortDescription,
    description,
    setDescription,
    tags,
    setTags,
    thumbnail,
    setThumbnail,
    images,
    setImages,
    price,
    setPrice,
    originalPrice,
    setOriginalPrice,
    costPrice,
    setCostPrice,
    stock,
    setStock,
    lowStockThreshold,
    setLowStockThreshold,
    warehouseLocation,
    setWarehouseLocation,
    status,
    setStatus,
    hasVariants,
    setHasVariants,
    variantsList,
    setVariantsList,
    productCategoryList,
    setProductCategoryList,
    productAttributes,
    setProductAttributes,
    productVariations,
    setProductVariations,
    skuList,
    setSkuList,
    showJsonPreview,
    setShowJsonPreview,
    channels,
    setChannels,
    seoTitle,
    setSeoTitle,
    seoDescription,
    setSeoDescription,
    applyExampleSpuData,
    handleProcessSave,
    liveSpuPayload,
  };
}
