'use client';

import React from 'react';
import { ChevronDown } from 'lucide-react';
import { Product } from '@/types';
import ProductCard from './ProductCard';
import { useProgressiveProducts } from '@/hooks/useProgressiveProducts';

interface LoadMoreProductGridProps {
  products: Product[];
  pageSize?: number;
  resetKey?: string | number;
  gridClassName?: string;
}

export default function LoadMoreProductGrid({
  products,
  pageSize = 12,
  resetKey,
  gridClassName = 'grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4 lg:gap-6',
}: LoadMoreProductGridProps) {
  const { visibleProducts, totalCount, remainingCount, hasMore, loadMore } =
    useProgressiveProducts(products, { pageSize, resetKey });

  if (totalCount === 0) {
    return null;
  }

  return (
    <div className="space-y-6">
      <div className={gridClassName}>
        {visibleProducts.map((product) => (
          <ProductCard key={product.$id} product={product} />
        ))}
      </div>

      {hasMore && (
        <div className="flex flex-col items-center justify-center gap-2 pt-2">
          <button
            type="button"
            onClick={loadMore}
            className="group inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-2xl bg-white hover:bg-[var(--color-primary)] text-[var(--color-primary)] hover:text-white border-2 border-[var(--color-primary)]/25 hover:border-[var(--color-primary)] font-extrabold text-xs sm:text-sm shadow-sm hover:shadow-md transition-all duration-200 cursor-pointer active:scale-[0.98]"
          >
            <span>عرض المزيد (متبقي {remainingCount} منتج)</span>
            <ChevronDown className="w-4 h-4 transition-transform duration-200 group-hover:translate-y-0.5" />
          </button>
          <p className="text-[11px] font-medium text-gray-400">
            يتم عرض {visibleProducts.length} من أصل {totalCount} منتج
          </p>
        </div>
      )}
    </div>
  );
}
