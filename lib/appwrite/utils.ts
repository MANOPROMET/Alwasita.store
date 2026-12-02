// lib/appwrite/utils.ts
// دوال مساعدة آمنة للمتصفح والعميل (Client & Server safe)

export interface ImageUrlOptions {
  width?: number;
  height?: number;
  quality?: number;
}

export function getProductImageUrl(fileId?: string, options?: ImageUrlOptions): string {
  if (!fileId || typeof fileId !== 'string' || !fileId.trim()) return '/window.svg';
  if (
    fileId.startsWith('/') ||
    fileId.startsWith('http://') ||
    fileId.startsWith('https://')
  ) {
    return fileId;
  }
  const endpoint =
    process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT || 'https://cloud.appwrite.io/v1';
  const project =
    process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID || '6a79cc3c0029e33756c8';
  const bucketId =
    process.env.NEXT_PUBLIC_APPWRITE_BUCKET_ID || 'products';

  if (options && (options.width || options.height || options.quality)) {
    const params = new URLSearchParams({ project });
    if (options.width) params.append('width', options.width.toString());
    if (options.height) params.append('height', options.height.toString());
    if (options.quality) params.append('quality', options.quality.toString());
    params.append('output', 'webp');
    return `${endpoint}/storage/buckets/${bucketId}/files/${fileId}/preview?${params.toString()}`;
  }

  return `${endpoint}/storage/buckets/${bucketId}/files/${fileId}/view?project=${project}`;
}

/**
 * ترتيب المنتجات بحيث تظهر المنتجات المتوفرة أولاً
 * وتُرحّل المنتجات التي نفدت كميتها إلى نهاية القائمة مع الحفاظ على الترتيب النسبي
 */
export function sortProductsByAvailability<T extends { isOutOfStock?: boolean }>(
  products: T[]
): T[] {
  if (!Array.isArray(products) || products.length === 0) return [];
  const available: T[] = [];
  const outOfStock: T[] = [];

  for (const product of products) {
    if (product?.isOutOfStock) {
      outOfStock.push(product);
    } else {
      available.push(product);
    }
  }

  return [...available, ...outOfStock];
}

export function getCategoryFallbackImage(name: string, slug?: string): string {
  const n = `${name || ''} ${slug || ''}`.toLowerCase();

  if (
    n.includes('هاتف') ||
    n.includes('هواتف') ||
    n.includes('جوال') ||
    n.includes('جوالات') ||
    n.includes('smartphone') ||
    n.includes('mobile')
  ) {
    return '/phoneP.jpeg';
  }
  if (
    n.includes('ملحق') ||
    n.includes('ملحقات') ||
    n.includes('شواحن') ||
    n.includes('شاحن') ||
    n.includes('accessor')
  ) {
    return '/AccessoriesP.jpeg';
  }
  if (
    n.includes('لوحي') ||
    n.includes('تابلت') ||
    n.includes('ايباد') ||
    n.includes('tablet')
  ) {
    return '/TabletP.jpeg';
  }
  if (
    n.includes('شبك') ||
    n.includes('راوتر') ||
    n.includes('روتر') ||
    n.includes('مودم') ||
    n.includes('network')
  ) {
    return '/Network_devicesP.jpeg';
  }

  return '/phoneP.jpeg';
}

export function resolveCategoryImageUrl(category: {
  name: string;
  slug?: string;
  imageFileId?: string | null;
}): { src: string; isCustom: boolean } {
  const fileId = category.imageFileId?.trim();
  if (fileId) {
    return {
      src: getProductImageUrl(fileId),
      isCustom: true,
    };
  }
  return {
    src: getCategoryFallbackImage(category.name, category.slug),
    isCustom: false,
  };
}
