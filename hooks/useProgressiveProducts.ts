'use client';

import { useState, useMemo, useEffect, useCallback } from 'react';
import { sortProductsByAvailability } from '@/lib/appwrite/utils';

export interface UseProgressiveProductsOptions {
  pageSize?: number;
  resetKey?: string | number;
}

/**
 * Hook لإدارة العرض التدريجي للمنتجات (Load More) مع ترتيب المتوفر أولاً
 * وإعادة الضبط التلقائي عند تغيير التبويب أو التصنيف أو البحث أو الفرز.
 */
export function useProgressiveProducts<
  T extends { $id?: string; isOutOfStock?: boolean }
>(products: T[], options: UseProgressiveProductsOptions = {}) {
  const { pageSize = 12, resetKey } = options;
  const [visibleCount, setVisibleCount] = useState<number>(pageSize);

  // توقيع مستقر لقائمة المنتجات لتجنب إعادة الضبط عند إعادة التصيير العرضية للواجهة
  const productsSignature = useMemo(
    () => (Array.isArray(products) ? products.map((p) => p?.$id || '').join(',') : ''),
    [products]
  );

  // إعادة العداد إلى الدفعة الأولى (12 منتج) تلقائياً عند تغيير التبويب أو التصنيف أو البحث/الفرز
  useEffect(() => {
    setVisibleCount(pageSize);
  }, [pageSize, resetKey, productsSignature]);

  // ترتيب المنتجات المتوفرة أولاً ثم المنتجات التي نفدت كميتها في نهاية القائمة
  const sortedProducts = useMemo(
    () => sortProductsByAvailability(products),
    [products]
  );

  const visibleProducts = useMemo(
    () => sortedProducts.slice(0, visibleCount),
    [sortedProducts, visibleCount]
  );

  const totalCount = sortedProducts.length;
  const remainingCount = Math.max(0, totalCount - visibleProducts.length);
  const hasMore = remainingCount > 0;

  const loadMore = useCallback(() => {
    setVisibleCount((prev) => prev + pageSize);
  }, [pageSize]);

  const reset = useCallback(() => {
    setVisibleCount(pageSize);
  }, [pageSize]);

  return {
    sortedProducts,
    visibleProducts,
    visibleCount,
    totalCount,
    remainingCount,
    hasMore,
    loadMore,
    reset,
  };
}
