'use client';

import React from 'react';
import { Plus } from 'lucide-react';
import { GroceryItem } from '@/types';
import ProductImage from '@/components/ProductImage';

interface QuickReorderProps {
  products: GroceryItem[];
  purchaseCounts: Record<string, number>;
  onAddToCart: (item: GroceryItem, qty: number, isSub: boolean) => boolean | void;
  onAddToast: (title: string, msg: string, type: 'success' | 'warning' | 'info') => void;
}

export default function QuickReorder({
  products,
  purchaseCounts,
  onAddToCart,
  onAddToast
}: QuickReorderProps) {
  const reorderItems = products
    .map(g => ({ ...g, count: purchaseCounts[g.id] || 0 }))
    .filter(g => g.count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, 4);

  if (reorderItems.length === 0) return null;

  return (
    <section className="mb-8 sm:mb-10 md:mb-12" aria-labelledby="recently-purchased-title">
      <div className="mb-4 md:mb-5 md:flex md:items-end md:justify-between md:gap-6">
        <div>
          <h3
            id="recently-purchased-title"
            className="font-display font-semibold text-lg sm:text-xl md:text-[1.35rem] text-[#0f172a] dark:text-[#e7eef5] tracking-[-0.02em]"
          >
            Recently purchased
          </h3>
          <p className="mt-1 text-xs sm:text-sm text-[#64748b] dark:text-[#8a9eb0]">
            From your past orders.
          </p>
        </div>
      </div>

      <div className="relative -mx-4 px-4 sm:mx-0 sm:px-0">
        <div className="flex gap-4 md:gap-5 overflow-x-auto pb-1 snap-x snap-mandatory no-scrollbar md:grid md:grid-cols-4 md:overflow-visible md:snap-none">
          {reorderItems.map((item) => (
            <article
              key={item.id}
              className="snap-start shrink-0 w-[132px] sm:w-[160px] md:w-auto md:shrink"
            >
              <div className="showroom-stage relative aspect-square mb-2.5 md:mb-3">
                <ProductImage
                  src={item.imageUrl}
                  alt={item.name}
                  className="w-full h-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => {
                    const added = onAddToCart(item, 1, false);
                    if (added === false) {
                      onAddToast('Out of stock', `${item.name} can’t be added right now.`, 'warning');
                      return;
                    }
                    onAddToast('Added', item.name, 'success');
                  }}
                  className="absolute bottom-2 right-2 inline-flex h-8 md:h-9 items-center gap-1 rounded-xl bg-[#0284c7] px-2.5 md:px-3 text-white text-[11px] md:text-xs font-semibold hover:bg-[#0369a1] transition-colors cursor-pointer"
                  title={`Add ${item.name}`}
                  aria-label={`Add ${item.name}`}
                >
                  <Plus className="w-3.5 h-3.5" strokeWidth={2.5} />
                  Add
                </button>
              </div>
              <h4 className="font-display font-medium text-xs sm:text-[13px] md:text-sm leading-snug text-[#0f172a] dark:text-[#e7eef5] line-clamp-2 tracking-[-0.015em]">
                {item.name}
              </h4>
              <p className="mt-1 text-[11px] sm:text-xs md:text-[13px] font-semibold tabular-nums text-[#0f172a] dark:text-[#e7eef5]">
                {item.price.toLocaleString()}
                <span className="ml-1 text-[10px] font-medium text-[#94a3b8]">MMK</span>
              </p>
            </article>
          ))}
          <div className="shrink-0 w-1 sm:hidden" aria-hidden />
        </div>
      </div>
    </section>
  );
}
